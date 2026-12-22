import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";
import { track } from "../../lib/analytics";
import { licenseChannel, licenseSummary, planTerm } from "../../family-access";
import { useSettingsHref } from "../spaces/settings-hub";
import { Button, buttonClass } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";
import { Sheet } from "../../ui/Sheet";
import { payAddress } from "./address";
import {
  fundingOffersOptions,
  fundingPrograms,
  fundingRequestOptions,
} from "./api";
import { CardDone, useCardOutcome } from "./CardDone";
import { CardPanel, checkoutKind, Panel } from "./CardPanel";
import {
  usePay,
  usePayClose,
  usePayState,
  type PayContext,
  type PayLearner,
} from "./context";
import {
  EsaPanel,
  InvoiceDone,
  invoiceGivesAccess,
  RowsSkeleton,
} from "./EsaPanel";
import { takePayFrom } from "./opened-from";
import { forWhom, whoName } from "./paths";
import { freeLeft, Pitch } from "./Pitch";
import { MethodTabs, useMethod } from "./PlanPicker";
import type { AccountProgramId } from "../../../account/contracts";
import { accountProgramId } from "../plans/offers";
import { PaymentPending, usePendingPayment } from "./PaymentPending";
import { planHolder, paymentOf, usePlanHolder } from "./plan-holder";
import { WHO_IS_IT_FOR, WhoIsItFor } from "./WhoIsItFor";
import { payState } from "./store";
import styles from "./Pay.module.css";

/*
 * Paying is an overlay over the screen it was opened from (address.ts): the
 * shared Sheet, beside that screen on a wide screen, over it on a phone.
 * There is no Back: the cross, Escape or the scrim close it, to exactly the
 * screen behind. Its title says what is happening and who it is for; only
 * the body changes. The method tab and the education-funds step are state
 * in the pay store, never an address or a history entry.
 *
 * "Choose your plan" is the one place a plan is chosen: every way in (the
 * menu's Plans, an ask card, Settings, the pause, a learner's own link)
 * opens it (paths.ts `planSheetHref`, link.tsx).
 */

/** A plan is paid and nothing says whose it is: the sheet asks, and is for
 * nobody until the parent answers. */
const askWho = (me: PayContext["me"]) =>
  !!me.unassignedPurchase && !planHolder(me, me.unassignedPurchase);
/** The subtitle's line, kept while it has nothing to say. */
const NOBODY = "\u00a0";

const hasFull = (learner: PayLearner) =>
  `${whoName(learner)} ${learner.adult ? "have" : "has"} full access`;

/** The overlay: its title, then its body once the account and learner are
 * known (the sheet is its full height from the start, so nothing moves). */
function PayOverlay({
  title,
  description = (learner, { me }) =>
    !learner.hasAccess && askWho(me) ? NOBODY : forWhom(learner),
  screen,
  children,
}: {
  title: (context: PayContext) => string;
  /** Who it is for, and anything else the subtitle says about them. */
  description?: (learner: PayLearner, context: PayContext) => string;
  screen: string;
  children: () => ReactNode;
}) {
  const close = usePayClose();
  const { me, account, learner, ready } = usePayState();
  // Billing at the account's own settings hub, never `/account` for a family.
  const billing = useSettingsHref("billing");
  return (
    <Sheet
      open
      // Choosing a plan fills the sheet from the start, so nothing moves as
      // its panels arrive; a learner who already has access has only their
      // plan to show, and the sheet is its content's size.
      tall={!learner?.hasAccess}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title={ready ? title(ready) : " "}
      description={ready ? description(ready.learner, ready) : NOBODY}
    >
      <div className={styles.overlay} data-pay={screen}>
        {ready ? (
          children()
        ) : me.error && !account ? (
          <EmptyState
            title="This didn’t load"
            action={
              <Button variant="primary" onClick={() => void me.refetch()}>
                Try again
              </Button>
            }
          >
            Check your connection, then try again.
          </EmptyState>
        ) : account && !learner ? (
          <EmptyState
            title="This learner isn’t in your account"
            action={
              <Link to={billing as never} className={buttonClass("primary")}>
                Open billing
              </Link>
            }
          >
            Billing lists each of your learners and their plans.
          </EmptyState>
        ) : (
          <RowsSkeleton rows={3} />
        )}
      </div>
    </Sheet>
  );
}

/** One `pay_open` per opening of the sheet, once its tab is settled (the
 * programs have loaded): the tab it shows first, how it was opened, and
 * the account's program, if any. */
function usePayOpened(
  method: "card" | "esa" | null,
  program: AccountProgramId | null,
) {
  const sent = useRef(false);
  useEffect(() => {
    if (!method || sent.current) return;
    sent.current = true;
    const from = takePayFrom();
    track("pay_open", {
      method,
      ...(from ? { from } : {}),
      ...(program ? { program } : {}),
    });
  }, [method, program]);
}

/* ---------- …/pay: choose ---------- */

export function PayScreen() {
  return (
    <PayOverlay
      title={({ me, learner }) =>
        learner.hasAccess
          ? "Current plan"
          : askWho(me)
            ? WHO_IS_IT_FOR
            : "Choose your plan"
      }
      // "For Pip · 63 free problems left": one line, before any choice.
      description={(learner, { me }) => {
        if (!learner.hasAccess && askWho(me)) return NOBODY;
        const left = learner.hasAccess ? null : freeLeft(learner);
        return left ? `${forWhom(learner)} · ${left}` : forWhom(learner);
      }}
      screen="choose"
    >
      {() => <Choose />}
    </PayOverlay>
  );
}

function Choose() {
  const { me, learner } = usePay();
  if (learner.hasAccess) return <HasAccess />;
  if (me.unassignedPurchase)
    return <PaidPlan purchase={me.unassignedPurchase} />;
  return <WaysToPay />;
}

/** The ways to pay, or, while a card payment for this learner is confirmed,
 * that payment alone. */
function WaysToPay() {
  const whose = usePendingPayment();
  if (whose) return <PaymentPending whose={whose} />;
  return <Methods />;
}

/** A paid plan no learner holds yet: whose it is, when that is known, else
 * the question. */
function PaidPlan({ purchase }: { purchase: { id: string } }) {
  const { me } = usePay();
  const holder = usePlanHolder(me, purchase);
  if (!holder) return <WhoIsItFor purchaseId={purchase.id} />;
  return (
    <Panel
      text={
        holder.adult
          ? "Your plan is paid. One more step starts it."
          : `${holder.name}’s plan is paid. One more step starts it.`
      }
      action={
        <Link
          to={paymentOf(me, holder.id) as never}
          className={buttonClass("primary")}
        >
          {holder.adult ? "Start your plan" : `Start ${holder.name}’s plan`}
        </Link>
      }
    />
  );
}

/**
 * What a plan adds, then the two ways to pay as tabs of this one overlay.
 * Both panels are drawn in the same place, the one not chosen hidden, so
 * the area is always the taller one's height and switching moves nothing;
 * nothing of the other way to pay shows.
 */
function Methods() {
  const { me } = usePay();
  const offers = useQuery(fundingOffersOptions);
  const funds = fundingPrograms(offers.data ?? []).length > 0;
  // Tabs while the programs load too, so their row never appears late.
  const tabs = funds || offers.isPending;
  const method = useMethod(tabs);
  usePayOpened(offers.isPending ? null : method, accountProgramId(me));
  return (
    <div className={styles.choose}>
      <Pitch />
      {tabs && <MethodTabs />}
      <div className={styles.panels}>
        <section
          className={styles.panelArea}
          aria-label="Card"
          data-method="card"
          data-active={method === "card"}
          inert={method !== "card"}
          aria-hidden={method !== "card"}
        >
          <CardPanel />
        </section>
        {tabs && (
          <section
            className={styles.panelArea}
            aria-label="Education funds"
            data-method="esa"
            data-active={method === "esa"}
            inert={method !== "esa"}
            aria-hidden={method !== "esa"}
          >
            <EsaPanel active={method === "esa"} />
          </section>
        )}
      </div>
    </div>
  );
}

/** What the plan's date is: a card plan renews or, once cancelled, ends. */
const TERM = {
  renews: "Renews",
  ends: "Ends, won’t renew",
  through: "Access through",
};

/** A learner who already has access: their plan as it is (what it is and
 * its dates), and Billing, where its receipts and changes are. */
function HasAccess() {
  const { learner } = usePay();
  const close = usePayClose();
  const billing = useSettingsHref("billing");
  const access = licenseSummary(learner.access);
  const license = access.license;
  return (
    <div className={styles.panel} data-pay-current="">
      {license ? (
        <dl className={styles.summary}>
          <div>
            <dt>Plan</dt>
            <dd>{licenseChannel(license.channel, license)}</dd>
          </div>
          {/* Study access has no term to show. */}
          {!license.study && (
            <div>
              <dt>
                {access.kind === "scheduled"
                  ? "Starts"
                  : TERM[planTerm(learner, license)]}
              </dt>
              <dd>
                {longDate(
                  access.kind === "scheduled"
                    ? license.startsAt
                    : license.endsAt,
                )}
              </dd>
            </div>
          )}
        </dl>
      ) : (
        <p className={styles.text}>{hasFull(learner)}.</p>
      )}
      <div className={styles.actions}>
        {/* Billing takes this overlay's place over the same settings. */}
        <Link
          to="/$"
          params={{ _splat: billing.slice(1) }}
          replace
          className={buttonClass("primary")}
          data-pay-billing=""
        >
          Manage in Billing
        </Link>
        <Button variant="quiet" onClick={close}>
          Done
        </Button>
      </div>
    </div>
  );
}

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

/* ---------- …/pay/done: back from Stripe ---------- */

export function PayCardDoneScreen() {
  return (
    <PayOverlay
      title={({ me, learner }) =>
        learner.hasAccess
          ? hasFull(learner)
          : askWho(me)
            ? WHO_IS_IT_FOR
            : "Confirming your payment"
      }
      // For this learner only when that is known: a first purchase opened
      // elsewhere may be another's.
      description={(learner, { session, me }) =>
        learner.hasAccess ||
        checkoutKind(me, learner) === "learner" ||
        payState(session.accountId).returned?.learnerId === learner.id
          ? forWhom(learner)
          : NOBODY
      }
      screen="card-done"
    >
      {() => <CardDoneBody />}
    </PayOverlay>
  );
}
function CardDoneBody() {
  const { session, me, learner } = usePay();
  const { outcome, retry } = useCardOutcome(session, me, learner);
  return <CardDone learner={learner} outcome={outcome} retry={retry} />;
}

/* ---------- …/pay/invoice/<invoice> ---------- */

export function PayInvoiceScreen() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const address = payAddress(pathname);
  const invoiceId =
    address?.view.kind === "invoice" ? address.view.invoiceId : "";
  // The title follows the same cached record the body reads.
  const { session } = usePayState();
  const record = useQuery({
    ...fundingRequestOptions(
      session ?? { accountId: "", token: "" },
      invoiceId,
    ),
    enabled: !!session && !!invoiceId,
  }).data;
  return (
    <PayOverlay
      title={({ learner }) =>
        invoiceGivesAccess(record, learner)
          ? `${hasFull(learner)} now`
          : "Your invoice is ready"
      }
      description={forWhom}
      screen="invoice"
    >
      {() => <InvoiceDone invoiceId={invoiceId} />}
    </PayOverlay>
  );
}
