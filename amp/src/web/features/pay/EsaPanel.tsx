import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useRef } from "react";
import type { AnnualOffer } from "../../../billing/stripe/purchase-contracts";
import { AppError } from "../../lib/AppError";
import { fundedPrograms } from "../../lib/funded-entry";
import { recordPurchaseAction } from "../../lib/purchase-analytics";
import { stateNames } from "../../us-states";
import { Button, buttonClass } from "../../ui/Button";
import { PageSection } from "../../ui/PageSection";
import { TextField } from "../../ui/TextField";
import { TileChoice } from "../../ui/TileChoice";
import { Toast } from "../../ui/Toast";
import { FlowSteps } from "../../ui/FlowSteps";
import { PlanTerms } from "../billing/PlanChoice";
import { emailConsentOptions } from "../billing";
import { InvoicePractice } from "../funding/InvoicePractice";
import {
  usableInvoices,
  invoiceHistoryOptions,
} from "../funding/FundingInvoices";
import { VerifyEmailStep } from "../onboarding/VerifyEmailStep";
import {
  fundingOffersOptions,
  fundingPrograms,
  fundingRequestOptions,
  invoiceEmailOptions,
  invoiceFailure,
  money,
  offerInterval,
  startOwnPractice,
  useClaimInvoice,
  useCreateInvoice,
  useDownloadInvoice,
  useReportSubmitted,
  type FundingOffer,
} from "./api";
import { Panel, Retry } from "./CardPanel";
import { usePay, usePayAddress, type PayLearner } from "./context";
import { PlanPicker, useChosenInterval } from "./PlanPicker";
import { accountProgramId } from "../plans/offers";
import {
  draftKey,
  useInvoiceDraft,
  useLearnerChoice,
  usePayStore,
  type EsaStep,
} from "./store";
import styles from "./Pay.module.css";
import { Form } from "../../ui/Form";

/* ---------- the education-funds tab ---------- */

/** A funding offer in the card plan's shape, so both use one control. */
const asPlan = (offer: FundingOffer): AnnualOffer => ({
  id: offer.id,
  mode: "live",
  currency: "USD",
  amountMinor: offer.totalMinor,
  formattedAmount: money(offer.totalMinor),
  interval: offerInterval(offer),
  learnerCount: 1,
});

/** A program's short name ("Arizona ESA"), else its full one. */
const shortName = (program: { id: string; name: string }) =>
  Object.values(fundedPrograms).find((entry) => entry.id === program.id)
    ?.name ?? program.name;

/** The learner's name as the invoice's first guess: never a placeholder
 * ("Child 2") and never "Me". */
export const billingNameGuess = (learner: PayLearner) =>
  learner.adult || learner.defaultName || /^Child \d+$/.test(learner.name)
    ? ""
    : learner.name;

/**
 * The education-funds tab, a little wizard on one screen: the plan (the
 * same control and choice as card), the program, the student's name as the
 * program account has it, then Create invoice. Creating it gives the
 * learner access at once and emails the invoice; the invoice's own page
 * then shows how to submit it.
 */
export function EsaPanel() {
  const { session, me, learner } = usePay();
  const offers = useQuery(fundingOffersOptions);
  const choice = useLearnerChoice(session.accountId, learner.id);
  const interval = useChosenInterval();
  const choose = usePayStore((state) => state.choose);
  const key = draftKey(session.accountId, learner.id);
  const typed = useInvoiceDraft((state) => state.names[key]);
  const setName = useInvoiceDraft((state) => state.setName);
  const clearDraft = useInvoiceDraft((state) => state.clear);
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const { base } = usePayAddress();
  const toInvoice = (invoiceId: string) =>
    void navigate({
      to: `${base}/invoice/${encodeURIComponent(invoiceId)}` as never,
    });
  const create = useCreateInvoice(session, ({ invoiceId }) => {
    clearDraft(key);
    toInvoice(invoiceId);
  });
  const claim = useClaimInvoice(session, ({ invoiceId }) =>
    toInvoice(invoiceId),
  );
  // An invoice is made out to an email and found by it: the account's own
  // invoices (one made on the public form before the account existed) are
  // listed only once that address is confirmed.
  const confirmed = !me.account.confirmationRequired;
  const invoices = useQuery({
    ...invoiceHistoryOptions(session),
    enabled: confirmed,
  });
  // One key per exact request, so a retry never makes a second invoice.
  const attempt = useRef<{
    payload: string;
    key: string;
    invoiceId?: string;
  } | null>(null);
  // Creating or using an invoice binds it to the account's address, so the
  // address is confirmed here, in place, first (onboarding/guard.ts).
  if (!confirmed)
    return <VerifyEmailStep me={me} embedded continueTo={pathname} />;
  if (offers.error)
    return <Retry error={offers.error} onRetry={() => void offers.refetch()} />;
  // An account the server never lists invoices for (a provider-only
  // sign-in) has none to use: it makes one.
  const unlisted =
    invoices.error instanceof AppError &&
    invoices.error.code === "confirmed_parent_email_required";
  if (invoices.error && !unlisted)
    return (
      <Retry error={invoices.error} onRetry={() => void invoices.refetch()} />
    );
  if (!offers.data || (!invoices.data && !unlisted))
    return <RowsSkeleton rows={4} />;
  const programs = fundingPrograms(offers.data);
  if (!programs.length)
    return (
      <Panel text="No education-funds program is taking invoices right now. Card works today." />
    );
  // One program needs no choosing; the program the account pays with
  // (account/program.ts) is already chosen.
  const program =
    programs.find(
      (entry) => entry.id === (choice.program ?? accountProgramId(me)),
    ) ?? (programs.length === 1 ? programs[0] : undefined);
  const plans = (program ?? programs[0]!).offers;
  const offer =
    plans.find((entry) => offerInterval(entry) === interval) ?? plans[0]!;
  const email = me.account.email ?? "";
  const name = typed ?? billingNameGuess(learner);
  const own = learner.simulation ? null : learner.id;
  const ready = !!program && !!name.trim() && !!email;
  // The step shown: the one chosen, never past what is known (a plan needs
  // its program).
  const step: EsaStep = !program ? "program" : (choice.esaStep ?? "plan");
  const go = (next: EsaStep) =>
    choose(session.accountId, learner.id, { esaStep: next });
  // The account's prepared invoices for this program and this learner (not
  // one made out to another of the account's learners): used, never made
  // again. A new one is a step away.
  const prepared = usableInvoices(invoices.data?.invoices ?? [], {
    programId: program?.id,
    learnerId: learner.id,
    learners: [
      ...me.learners,
      ...(me.adultPractice?.learner ? [me.adultPractice.learner] : []),
    ],
  });
  if (prepared.length && !choice.esaStep)
    return (
      <div className={styles.wizard}>
        {prepared.map((invoice, index) => (
          <div key={invoice.id} className={styles.form}>
            <dl className={styles.summary}>
              <div>
                <dt>Program</dt>
                <dd>{invoice.offer.programName}</dd>
              </div>
              <div>
                <dt>Student</dt>
                <dd>{invoice.studentBillingName}</dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>
                  <strong>{money(invoice.offer.totalMinor)}</strong>
                </dd>
              </div>
            </dl>
            {learner.learningAllowed === false ? (
              <ConsentFirst />
            ) : (
              <div className={styles.actions}>
                <Button
                  variant="primary"
                  disabled={claim.isPending}
                  aria-busy={
                    (claim.isPending &&
                      claim.variables.invoiceId === invoice.id) ||
                    undefined
                  }
                  onClick={() =>
                    claim.mutate({
                      invoiceId: invoice.id,
                      learnerId: own,
                      prepare: () => startOwnPractice(session),
                    })
                  }
                >
                  Use this invoice
                </Button>
                {index === prepared.length - 1 && (
                  <Button
                    variant="quiet"
                    disabled={claim.isPending}
                    onClick={() => go(program ? "plan" : "program")}
                  >
                    New invoice
                  </Button>
                )}
                {/* Reserved: a failure appears here without moving anything. */}
                <p className={styles.error} role="alert">
                  {claim.error && claim.variables?.invoiceId === invoice.id
                    ? invoiceFailure(claim.error)
                    : ""}
                </p>
              </div>
            )}
          </div>
        ))}
      </div>
    );
  return (
    <div className={styles.wizard}>
      <FlowSteps
        label="Education funds"
        steps={STEPS}
        current={STEPS.findIndex((entry) => entry.id === step)}
        onStep={(id) => {
          if (!create.isPending) go(id as EsaStep);
        }}
      />
      {step === "program" && (
        <TileChoice
          label="Your program"
          className={styles.programs}
          columns={{ narrow: 1, wide: 1 }}
          value={program?.id ?? null}
          onChange={(id) => {
            if (id)
              choose(session.accountId, learner.id, {
                program: id,
                esaStep: "plan",
              });
          }}
          tiles={programs.map((entry) => ({
            value: entry.id,
            name: entry.name,
            label: (
              <span className={styles.program}>
                <span className={styles.programName}>{shortName(entry)}</span>
                <span className={styles.programMeta}>
                  {entry.statusLabel ??
                    stateNames[entry.jurisdiction] ??
                    entry.name}
                </span>
              </span>
            ),
          }))}
        />
      )}
      {step === "plan" && (
        <>
          <PlanPicker
            offers={plans.map(asPlan)}
            terms={<FundsTerms offer={offer} />}
          />
          <div className={styles.actions}>
            <Button variant="primary" onClick={() => go("name")}>
              Continue
            </Button>
          </div>
        </>
      )}
      {step === "name" && (
        <Form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            if (create.isPending || !program) return;
            const fields = {
              offer: offer.id,
              revision: offer.revision,
              name: name.trim(),
              email,
            };
            const payload = JSON.stringify(fields);
            if (attempt.current?.payload !== payload)
              attempt.current = { payload, key: crypto.randomUUID() };
            create.mutate({
              offer,
              studentBillingName: fields.name,
              parentEmail: email,
              learnerId: own,
              prepare: () => startOwnPractice(session),
              idempotencyKey: attempt.current.key,
              invoiceId: attempt.current.invoiceId,
              onInvoice: (invoiceId) => {
                if (attempt.current?.payload === payload)
                  attempt.current.invoiceId = invoiceId;
              },
            });
          }}
        >
          <dl className={styles.summary}>
            <div>
              <dt>Program</dt>
              <dd>{program ? shortName(program) : ""}</dd>
            </div>
            <div>
              <dt>Plan</dt>
              <dd>
                {offer.termMonths === 1 ? "Monthly" : "Annual"} ·{" "}
                <strong>{money(offer.totalMinor)}</strong>
              </dd>
            </div>
          </dl>
          <div className={styles.field}>
            <TextField
              label="Student’s name on the invoice"
              value={name}
              onChange={(event) => setName(key, event.target.value)}
              required
              maxLength={180}
              autoComplete="off"
              disabled={create.isPending}
            />
            <p className={styles.hint}>
              As it appears in your {program ? shortName(program) : "program"}{" "}
              account.
            </p>
          </div>
          {learner.learningAllowed === false ? (
            <ConsentFirst />
          ) : (
            <div className={styles.actions}>
              <Button
                type="submit"
                variant="primary"
                disabled={create.isPending || !ready}
                aria-busy={create.isPending || undefined}
              >
                Create invoice
              </Button>
              <p className={styles.fine}>
                {learner.adult ? "You get" : `${learner.name} gets`} full access
                as soon as it’s created. We email the invoice to {email}.
              </p>
              {/* Reserved: a failure appears here without moving anything. */}
              <p className={styles.error} role="alert">
                {create.error ? invoiceFailure(create.error) : ""}
              </p>
            </div>
          )}
        </Form>
      )}
    </div>
  );
}

/** The education-funds steps (ui/FlowSteps): state in the pay store, never
 * an address; a done step is a tap back to it. */
const STEPS: { id: EsaStep; label: string }[] = [
  { id: "program", label: "Program" },
  { id: "plan", label: "Plan" },
  { id: "name", label: "Name" },
];

/**
 * A named child under 13 learns on the parent's verified consent, so an
 * invoice can't start their access until it is given: 16 CFR 312.5(a)(1)
 * (consent before collecting a child's personal information), checked by
 * the server's claim (`purchaseConsentSatisfied`, docs/funded-purchases.md).
 * A program's payment is not a parent's own card, so it can't verify consent
 * the way card checkout does (312.5(b)(2)(ii)). This is shown only where
 * `/me` says the learner can't learn now (`learningAllowed`), in place of an
 * action that would fail, with the step that works.
 */
function ConsentFirst() {
  const { session, learner } = usePay();
  const email = useQuery(emailConsentOptions(session));
  return (
    <div className={styles.actions}>
      <p className={styles.text}>
        Before {learner.name} can learn, confirm you’re their parent.
        {email.data?.available
          ? " It takes one email. Then create the invoice here."
          : " Card checkout confirms it as you pay."}
      </p>
      {email.data?.available && (
        <Link
          to="/$"
          params={{ _splat: "consent" }}
          className={buttonClass("primary")}
        >
          Confirm by email
        </Link>
      )}
    </div>
  );
}

/** What an invoice buys: one learner, one term, no renewal; when its term
 * starts; and the program's refund terms (docs/funded-purchases.md). */
function FundsTerms({ offer }: { offer: FundingOffer }) {
  const unit = offer.termMonths === 1 ? "month" : "year";
  return (
    <PlanTerms>
      One learner, one {unit}, no automatic renewal.
      {offer.termPolicy?.endsWith("-from-invoice") &&
        ` The ${unit} starts the day you create the invoice.`}
      {offer.refundSummary && ` ${offer.refundSummary}`}
      {offer.refundPolicy === "none" &&
        ` ${offer.programName} doesn’t allow refunds or cancellations.`}
    </PlanTerms>
  );
}

/* ---------- 5. done ---------- */

/** "ClassWallet" for its address, else the program's name. */
export function providerName(url: string, program: string) {
  try {
    return new URL(url).hostname === "app.classwallet.com"
      ? "ClassWallet"
      : program;
  } catch (failure) {
    console.warn("A program's payment address isn't a URL", failure);
    return program;
  }
}

/** The program's own submission instructions (the offer's `instructions`,
 * docs/funded-purchases.md), one sentence to a step. Nothing is added. */
export function instructionSteps(instructions: string) {
  return (instructions.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) ?? [])
    .map((step) => step.trim())
    .filter(Boolean);
}

const day = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

/** Whether the invoice's learner has access: the grant, or its pending
 * bridge (docs/funded-purchases.md). */
export function invoiceGivesAccess(
  invoice:
    | { accessStatus?: string; fundedPending?: { status: string } | null }
    | undefined,
  learner: PayLearner,
) {
  return (
    !!learner.hasAccess ||
    invoice?.accessStatus === "active" ||
    invoice?.fundedPending?.status === "funded-pending"
  );
}

export function InvoiceDone({ invoiceId }: { invoiceId: string }) {
  const { session, me, learner } = usePay();
  const invoice = useQuery(fundingRequestOptions(session, invoiceId));
  const email = useQuery(invoiceEmailOptions(session, invoiceId));
  const download = useDownloadInvoice(session);
  const submitted = useReportSubmitted(session);
  if (invoice.error)
    return (
      <Retry error={invoice.error} onRetry={() => void invoice.refetch()} />
    );
  if (!invoice.data) return <RowsSkeleton rows={4} />;
  const record = invoice.data;
  const provider = providerName(
    record.offer.destinationUrl,
    record.offer.programName,
  );
  const paid = record.paymentStatus === "settled";
  const reported = record.status === "parent-reported-submitted";
  const deadline = record.fundedPending?.endsAt;
  const address = me.account.email;
  return (
    <>
      <div className={styles.lead}>
        <p className={styles.text} role="status">
          {email.data === "sent"
            ? `We emailed the invoice to ${address}.`
            : email.data === "failed"
              ? `The email to ${address} didn’t go through. Download the invoice here instead.`
              : `We’re emailing the invoice to ${address}.`}
        </p>
        <div className={styles.actions}>
          <InvoicePractice learnerId={learner.id} adult={!!learner.adult} />
          <Button
            variant="secondary"
            aria-busy={download.isPending || undefined}
            disabled={download.isPending}
            onClick={() => {
              recordPurchaseAction("document_download");
              download.mutate({
                id: record.id,
                documentPolicy: record.offer.documentPolicy,
              });
            }}
          >
            Download invoice
          </Button>
        </div>
      </div>
      <Toast
        message={download.error?.message ?? ""}
        onDismiss={() => download.reset()}
      />
      <Toast
        message={
          submitted.error ? "Your submission wasn’t recorded. Try again." : ""
        }
        onDismiss={() => submitted.reset()}
      />
      <PageSection
        title={
          paid
            ? "Payment received"
            : reported
              ? `Submitted to ${provider}`
              : `Submit it on ${provider}`
        }
      >
        {paid ? (
          <p className={styles.text}>
            {record.offer.programName} paid this invoice. Its receipt is in
            Billing.
          </p>
        ) : reported ? (
          <p className={styles.text}>
            {record.offer.programName} reviews and pays it.
            {deadline &&
              ` Access continues through ${day(deadline)} while it does.`}{" "}
            Billing shows when it’s paid.
          </p>
        ) : (
          <>
            <ol className={styles.steps}>
              {instructionSteps(record.offer.instructions).map(
                (step, index) => (
                  <li key={index}>{step}</li>
                ),
              )}
            </ol>
            {deadline && (
              <p className={styles.text}>
                Submit it by <strong>{day(deadline)}</strong> to keep access
                while your program reviews it.
              </p>
            )}
            <div className={styles.actions}>
              <a
                href={record.offer.destinationUrl}
                className={buttonClass("secondary")}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => recordPurchaseAction("funding_provider_open")}
              >
                Open {provider}
              </a>
              <Button
                variant="secondary"
                aria-busy={submitted.isPending || undefined}
                disabled={submitted.isPending}
                onClick={() => submitted.mutate(record.id)}
              >
                I’ve submitted it
              </Button>
            </div>
          </>
        )}
      </PageSection>
    </>
  );
}

/** Rows' place while they load, the size of what replaces them. */
export function RowsSkeleton({ rows }: { rows: number }) {
  return (
    <div className={styles.skeleton} aria-busy="true">
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} className="amp-skeleton" data-part="row" />
      ))}
    </div>
  );
}
