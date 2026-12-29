import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";
import type { AnnualOffer } from "../../../billing/stripe/purchase-contracts";
import { AppError } from "../../lib/AppError";
import { track } from "../../lib/analytics";
import { isProgramChoice } from "../../lib/program-choice";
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
  invoiceStartsPractice,
} from "../funding/FundingInvoices";
import {
  createInvoiceNote,
  howFundsWork,
  programShortName,
  planStepNote,
  waitForProgram,
} from "./funds-words";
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
import { useChooseProgram } from "./program";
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

const shortName = programShortName;

/** The learner's name as the invoice's first guess: never a placeholder
 * ("Child 2") and never "Me". */
export const billingNameGuess = (learner: PayLearner) =>
  learner.adult || learner.defaultName || /^Child \d+$/.test(learner.name)
    ? ""
    : learner.name;

/**
 * The education-funds tab, a little wizard on one screen: the program, the
 * plan (the same control and choice as card), the student's name as the
 * program account has it, then Create invoice. Creating it emails the
 * invoice and gives the learner access at once, unless the account is at the
 * limit of unpaid access for that program; then practice starts when the
 * program pays (`invoiceStartsPractice`). The invoice's own page then shows
 * how to submit it.
 *
 * The program is the account's (features/pay/program.ts), one owner: the
 * Program step saves the choice there, and the wizard opens past it on
 * Plan whenever the account has one. It is never guessed: a program the
 * person didn't choose (or arrive through) is never shown as chosen.
 * `active`: the tab is the one shown (the other is drawn, hidden).
 */
export function EsaPanel({ active = true }: { active?: boolean }) {
  const { session, me, learner } = usePay();
  const save = useChooseProgram(session);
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
  // The program the account pays with (account/program.ts), when it is
  // taking invoices; else the Program step asks.
  const chosen = accountProgramId(me);
  const program = programs.find((entry) => entry.id === chosen);
  const plans = (program ?? programs[0]!).offers;
  const offer =
    plans.find((entry) => offerInterval(entry) === interval) ?? plans[0]!;
  const email = me.account.email ?? "";
  const name = typed ?? billingNameGuess(learner);
  const own = learner.simulation ? null : learner.id;
  const ready = !!program && !!name.trim() && !!email;
  // Known with the invoices, before anything below is shown: what creating
  // the invoice gives never changes on screen.
  const startsNow = invoiceStartsPractice(
    invoices.data,
    program?.id,
    learner.id,
  );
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
      {/* How it goes, once: where the program is chosen. */}
      {step === "program" && <Instant startsNow={startsNow} />}
      <StepShown step={step} active={active} />
      {step === "program" && (
        <div className={styles.form}>
          <TileChoice
            label="Your program"
            className={styles.programs}
            columns={{ narrow: 1, wide: 1 }}
            // The tile tapped shows chosen while the account saves it.
            value={
              save.isPending ? save.variables.program : (program?.id ?? null)
            }
            disabled={save.isPending}
            onChange={(id) => {
              if (!isProgramChoice(id)) return;
              // The account's program again: on, nothing to save.
              if (id === program?.id) return go("plan");
              // On to Plan once the account has it: the step never shows a
              // program the account doesn't.
              save.mutate({ program: id, shown: () => go("plan") });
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
          {/* Reserved: a failure appears here without moving anything. */}
          <p className={styles.error} role="alert">
            {save.error
              ? "That didn’t save. Check your connection, then choose again."
              : ""}
          </p>
        </div>
      )}
      {step === "plan" && (
        <>
          {/* The program this invoice is for, the Program step's choice. */}
          <Chosen
            program={program?.id}
            disabled={create.isPending}
            onChange={go}
            rows={[
              {
                step: "program",
                term: "Program",
                value: program ? shortName(program) : "",
              },
            ]}
          />
          <PlanPicker
            offers={plans.map(asPlan)}
            terms={<FundsTerms offer={offer} />}
          />
          <div className={styles.actions}>
            <Button variant="primary" onClick={() => go("name")}>
              Continue
            </Button>
            {/* An account whose program is known starts here, past the strip:
                the same promise, in a line. */}
            <p className={styles.fine} data-pay-plan-starts="">
              {planStepNote(
                program ? shortName(program) : "Your program",
                startsNow,
              )}
            </p>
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
          <Chosen
            program={program?.id}
            disabled={create.isPending}
            onChange={go}
            rows={[
              {
                step: "program",
                term: "Program",
                value: program ? shortName(program) : "",
              },
              {
                step: "plan",
                term: "Plan",
                value: (
                  <>
                    {offer.termMonths === 1 ? "Monthly" : "Annual"} ·{" "}
                    <strong>{money(offer.totalMinor)}</strong>
                  </>
                ),
              },
            ]}
          />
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
              <p className={styles.fine} data-pay-starts={startsNow}>
                {createInvoiceNote({
                  who: learner.adult ? null : learner.name,
                  email,
                  program: program ? shortName(program) : "Your program",
                  startsNow,
                })}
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

/** The education-funds choices made so far, a row each, and Change at
 * each row's end: back to that step, as its done step in the stepper is
 * (the later choices stay; there is no Back). */
function Chosen({
  rows,
  program,
  disabled,
  onChange,
}: {
  rows: { step: EsaStep; term: string; value: ReactNode }[];
  program?: string;
  disabled: boolean;
  onChange: (step: EsaStep) => void;
}) {
  return (
    <dl className={styles.summary} data-pay-program={program}>
      {rows.map((row) => (
        <div key={row.step} className={styles.chosen}>
          <dt>{row.term}</dt>
          <dd>{row.value}</dd>
          <dd className={styles.changeCell}>
            <Button
              type="button"
              variant="quiet"
              className={styles.change}
              aria-label={`Change ${row.term.toLowerCase()}`}
              data-pay-change={row.step}
              disabled={disabled}
              onClick={() => onChange(row.step)}
            >
              Change
            </Button>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** One `pay_step` each time a step of the education-funds wizard shows on
 * the tab in view. */
function StepShown({ step, active }: { step: EsaStep; active: boolean }) {
  const sent = useRef<EsaStep | null>(null);
  useEffect(() => {
    if (!active || sent.current === step) return;
    sent.current = step;
    track("pay_step", { step });
  }, [active, step]);
  return null;
}

/** How paying with education funds goes, under its steps: the invoice is
 * made here, then access starts with it and the program pays it later, or,
 * once the account has had that, the program pays and practice starts. */
// Each in two lines on a phone, so the three read as one shape.
function Instant({ startsNow }: { startsNow: boolean }) {
  return (
    <ol
      className={styles.instant}
      aria-label="How it works"
      data-pay-instant=""
    >
      {howFundsWork(startsNow).map((part) => (
        <li key={part.id} data-part={part.id}>
          <InstantIcon part={part.id} />
          <span>
            <span className={styles.line}>{part.lines[0]}</span>{" "}
            <span className={styles.line}>{part.lines[1]}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function InstantIcon({
  part,
}: {
  part: ReturnType<typeof howFundsWork>[number]["id"];
}) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {part === "create" ? (
        <>
          <path d="M7 3.5h7l4 4v13H7z" />
          <path d="M14 3.5v4h4M10 12.5h5M10 16h5" />
        </>
      ) : part === "start" ? (
        <path d="M13 3 5.5 13.5H12L11 21l7.5-10.5H12z" />
      ) : (
        <path d="m5 12.5 4.5 4.5L19 7.5" />
      )}
    </svg>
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
  // Practice now (this invoice's access, or the learner's own), or once the
  // program pays: the account had its one access while that program pays.
  const access = invoiceGivesAccess(record, learner);
  const deadline = access ? record.fundedPending?.endsAt : undefined;
  const program = shortName({
    id: record.offer.programId ?? "",
    name: record.offer.programName,
  });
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
          {access && (
            <InvoicePractice learnerId={learner.id} adult={!!learner.adult} />
          )}
          <Button
            variant={access ? "secondary" : "primary"}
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
              ` Access continues through ${day(deadline)} while it does.`}
            {!access && " Full access starts when it does."} Billing shows when
            it’s paid.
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
            {!access && (
              <p className={styles.text}>{waitForProgram(program)}</p>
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
