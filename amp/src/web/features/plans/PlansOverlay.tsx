import { useQuery } from "@tanstack/react-query";
import { useLocation, useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import type { AnnualOffer } from "../../../billing/stripe/purchase-contracts";
import type { SignedInMe } from "../../../account/contracts";
import { track } from "../../lib/analytics";
import { meOptions } from "../../lib/query";
import { useSession } from "../../lib/session";
import { Button } from "../../ui/Button";
import { SelectField } from "../../ui/SelectField";
import { Toast } from "../../ui/Toast";
import { AccountOverlay, overlayHub } from "../account/AccountOverlay";
import { accountPersona, buyableLearners } from "../ask/rule";
import { useAskStore } from "../ask/store";
import { annualSaving } from "../billing/payment-url";
import { additionalChildLine } from "../billing/PlanChoice";
import {
  formatPrice,
  GUARANTEE_FOOTNOTE,
  REFUND_POLICY_URL,
} from "../billing/guarantee";
import { Included } from "../continue/Recap";
import { learnerOrigin, payOver } from "../pay/address";
import { usePayStore, type PayMethod } from "../pay/store";
import { SUPPORT_EMAIL } from "../support/support-email";
import { useChooseProgram } from "./api";
import {
  accountProgramId,
  CARD_GUARANTEE,
  programRefundTerms,
  usePlanPrices,
  useProgramOnSale,
  type ProgramId,
  type ProgramOnSale,
} from "./offers";
import styles from "./Plans.module.css";

/*
 * Plans (`<screen>/plans`, an overlay over the screen it was opened from;
 * features/plans/href.ts): what a plan adds to the free trial, what it
 * costs, the guarantee, and how to pay, then the existing pay sheet, which
 * takes this overlay's place. Every price is the server's offer; the program
 * an account pays with is the server's too (account/program.ts), and is
 * changed here.
 */

type Learner = SignedInMe["family"]["learners"][number];

const PROGRAM_OPTIONS: { value: ProgramId | "none"; label: string }[] = [
  { value: "az-esa", label: "Arizona ESA" },
  { value: "ar-efa", label: "Arkansas EFA" },
  { value: "nh-efa", label: "New Hampshire EFA" },
  { value: "none", label: "None" },
];

export function PlansOverlay() {
  return (
    <AccountOverlay name="plans" title="Plans">
      <PlansBody />
    </AccountOverlay>
  );
}

/** One `plans_view` per opening, saying how it was opened. */
function usePlansViewed(program: ProgramId | null, ready: boolean) {
  const sent = useRef(false);
  const from = useAskStore((state) => state.plansFrom);
  const opening = useAskStore((state) => state.openingPlans);
  useEffect(() => {
    if (!ready || sent.current) return;
    sent.current = true;
    track("plans_view", { from, ...(program ? { program } : {}) });
    // The next opening says its own way in; a link that says none is the
    // menu's or a shared address.
    opening("menu");
  }, [ready, from, program, opening]);
}

function PlansBody() {
  const session = useSession();
  const me = useQuery(meOptions(session)).data;
  const account = me?.signedIn ? me : null;
  const prices = usePlanPrices();
  const funds = useProgramOnSale(account);
  const ready = !!account && !prices.pending && !funds.pending;
  usePlansViewed(account ? accountProgramId(account) : null, ready);
  if (!account || !ready)
    return (
      <div className={styles.plans} aria-busy="true">
        <div className={`${styles.reserve} amp-skeleton`} />
      </div>
    );
  return (
    <PlansContent
      me={account}
      offers={prices.offers}
      extra={prices.extra}
      program={funds.program}
    />
  );
}

function PlansContent({
  me,
  offers,
  extra,
  program,
}: {
  me: SignedInMe;
  offers: AnnualOffer[];
  extra: AnnualOffer[];
  program: ProgramOnSale | null;
}) {
  const persona = accountPersona(me);
  const family = persona !== "adult";
  const waiting = buyableLearners(me).filter((entry) => !entry.hasAccess);
  return (
    <div className={styles.plans} data-plans="" data-persona={persona}>
      {waiting.length > 0 && (
        <ul className={styles.learners} aria-label="The free trial">
          {waiting.map((learner) => (
            <li key={learner.id} data-plans-learner={learner.id}>
              <TrialLine learner={learner} />
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby="plans-adds" className={styles.section}>
        <h3 id="plans-adds">What a plan adds</h3>
        <Included forChild={family} />
      </section>
      <section aria-labelledby="plans-prices" className={styles.section}>
        <h3 id="plans-prices">Plans</h3>
        {program && <ProgramPrices program={program} />}
        <CardPrices
          offers={offers}
          extra={family ? extra : []}
          lead={persona === "adult" ? "month" : "year"}
          second={!!program}
        />
      </section>
      <Guarantee program={program} />
      <ProgramChoice me={me} />
      {persona === "tutor" && (
        <section aria-labelledby="plans-students" className={styles.section}>
          <h3 id="plans-students">Your students</h3>
          <p className={styles.text}>
            Each student’s parent continues AMP from their own page. Add access,
            beside a student in your group, copies the link to it.
          </p>
        </section>
      )}
      {!accountProgramId(me) && (
        <p className={styles.help} data-plans-scholarship="">
          Cost in the way? Write to us at{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
      )}
      {waiting.length > 0 && (
        <Actions me={me} learners={waiting} program={program} />
      )}
    </div>
  );
}

/** "Maya: 37 of 100 free problems, 2 of 5 workbooks". */
function TrialLine({ learner }: { learner: Learner }) {
  const allowance = learner.freeAllowance;
  const who = learner.adult ? "You" : learner.name;
  if (!allowance) return <>{who}</>;
  return (
    <>
      <strong>{who}</strong>
      <span>
        {allowance.problems.used} of {allowance.problems.total} free problems
      </span>
      <span>
        {allowance.workbooks.made} of {allowance.workbooks.total} workbooks
      </span>
    </>
  );
}

function PriceRows({
  offers,
  saving,
}: {
  offers: { interval: "year" | "month"; amountMinor: number }[];
  saving?: number;
}) {
  return (
    <dl className={styles.prices}>
      {offers.map((offer) => (
        <div key={offer.interval} data-plans-price={offer.interval}>
          <dt>{offer.interval === "year" ? "Yearly" : "Monthly"}</dt>
          <dd>
            <span className={styles.amount}>
              {formatPrice(offer.amountMinor)}
            </span>{" "}
            a {offer.interval}
            {offer.interval === "year" && saving ? (
              <span className={styles.saving}>
                {" "}
                · save {formatPrice(saving)}
              </span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The program's invoice: its price, one term, no renewal. */
function ProgramPrices({ program }: { program: ProgramOnSale }) {
  return (
    <div className={styles.method} data-plans-program={program.id}>
      <p className={styles.methodName}>Your {program.name}, by invoice</p>
      <PriceRows
        offers={program.offers.map((offer) => ({
          interval: offer.termMonths === 1 ? "month" : "year",
          amountMinor: offer.totalMinor,
        }))}
      />
      <p className={styles.terms}>
        One learner, one term, no automatic renewal. You submit the invoice
        to your program for payment.
      </p>
    </div>
  );
}

/** The card plans, the additional child's price, and renewal. */
function CardPrices({
  offers,
  extra,
  lead,
  second,
}: {
  offers: AnnualOffer[];
  extra: AnnualOffer[];
  lead: "year" | "month";
  second: boolean;
}) {
  if (!offers.length) return null;
  const sorted = [...offers].sort((a, b) =>
    a.interval === lead ? -1 : b.interval === lead ? 1 : 0,
  );
  const additional = additionalChildLine(extra, lead);
  return (
    <div className={styles.method} data-plans-card="">
      {second && <p className={styles.methodName}>By card</p>}
      <PriceRows offers={sorted} saving={annualSaving(offers)} />
      {additional && (
        <p className={styles.terms} data-additional-child="">
          {additional}
        </p>
      )}
      <p className={styles.terms}>
        Renews until you cancel. Tax is shown at checkout.
        {offers.some((offer) => offer.mode === "test") &&
          " Sandbox: no real payment."}
      </p>
    </div>
  );
}

/** The 30-day guarantee on the card plans, as the pitch gives it, and the
 * program's own refund terms when the account pays with one. */
function Guarantee({ program }: { program: ProgramOnSale | null }) {
  return (
    <section
      aria-labelledby="plans-guarantee"
      className={`${styles.section} ${styles.guarantee}`}
      data-plans-guarantee=""
    >
      <h3 id="plans-guarantee">Give it 30 days.</h3>
      <p className={styles.text}>
        {CARD_GUARANTEE} <a href={REFUND_POLICY_URL}>Refund policy</a>
      </p>
      {program && (
        <p className={styles.text} data-refund-terms="">
          {programRefundTerms(program)}
        </p>
      )}
      <p className={styles.terms}>{GUARANTEE_FOOTNOTE}</p>
    </section>
  );
}

/** "Education funds: Arizona ESA / … / None": kept for the account. */
function ProgramChoice({ me }: { me: SignedInMe }) {
  const session = useSession();
  const choose = useChooseProgram(session);
  const current = accountProgramId(me);
  return (
    <section aria-labelledby="plans-funds" className={styles.section}>
      <h3 id="plans-funds">Education funds</h3>
      <div className={styles.choice}>
        <SelectField
          label="I pay with"
          value={choose.isPending ? (choose.variables ?? "none") : (current ?? "none")}
          disabled={choose.isPending}
          onValueChange={(value) =>
            choose.mutate(value === "none" ? null : (value as ProgramId))
          }
          data-plans-funds=""
        >
          {PROGRAM_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
      </div>
      <Toast
        message={
          choose.error ? "That didn’t save. Check your connection and try again." : ""
        }
        onDismiss={() => choose.reset()}
      />
    </section>
  );
}

/** Into the pay sheet, which takes this overlay's place: the program's
 * invoice first when the account pays with one, else card. */
function Actions({
  me,
  learners,
  program,
}: {
  me: SignedInMe;
  learners: Learner[];
  program: ProgramOnSale | null;
}) {
  const session = useSession();
  const router = useRouter();
  const pathname = useLocation({ select: (location) => location.pathname });
  const choose = usePayStore((state) => state.choose);
  const origin = overlayHub(pathname);
  const childPage = (id: string) =>
    origin.endsWith(`/kids/${encodeURIComponent(id)}`);
  // The learner this screen is about (a child's page), else the first one
  // waiting for a plan.
  const learner = learners.find((entry) => childPage(entry.id)) ?? learners[0]!;
  const open = (method: PayMethod) => {
    choose(session.accountId, learner.id, {
      method,
      ...(method === "esa" && program ? { program: program.id } : {}),
    });
    // Over this screen, unless it is another child's page: then over the
    // learner's own place (a child's page holds only its own pay sheet).
    const over =
      /\/kids\/[^/]+$/.test(origin) && !childPage(learner.id)
        ? learnerOrigin(me, learner.id)
        : origin;
    void router.navigate({
      href: payOver(over, learner.id),
      replace: true,
      resetScroll: false,
    });
  };
  return (
    <div className={styles.actions}>
      {program ? (
        <>
          <Button
            variant="primary"
            data-plans-pay="esa"
            onClick={() => open("esa")}
          >
            Pay with your {program.name}
          </Button>
          <Button
            variant="secondary"
            data-plans-pay="card"
            onClick={() => open("card")}
          >
            Pay by card
          </Button>
        </>
      ) : (
        <Button
          variant="primary"
          data-plans-pay="card"
          onClick={() => open("card")}
        >
          Choose a plan
        </Button>
      )}
    </div>
  );
}
