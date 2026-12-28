import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { SignedInMe } from "../../../account/contracts";
import type { AuthSession } from "../../auth";
import { AppError } from "../../lib/AppError";
import { trackOnce } from "../../lib/analytics";
import { invalidateAccount } from "../../lib/query";
import { Button, buttonClass } from "../../ui/Button";
import { Loading } from "../../ui/Loading";
import { enrollmentOptions, useClaimEnrollment } from "../billing";
import { useMetaPurchaseContext } from "../privacy/useMetaPurchaseContext";
import { purchaseStatusOptions } from "./api";
import { checkoutKind, Panel } from "./CardPanel";
import { usePayAddress, usePayClose } from "./context";
import type { PayLearner } from "./context";
import { paymentOf, usePlanHolder } from "./plan-holder";
import { WhoIsItFor } from "./WhoIsItFor";
import {
  payState,
  usePayStore,
  useCheckoutReturn,
  type CheckoutKind,
} from "./store";
import styles from "./Pay.module.css";
import { useSession } from "../../lib/session";
import { useSettingsHref } from "../spaces/settings-hub";

type Learner = PayLearner;

/** What the confirmation shows: access, still confirming, whose plan it is
 * (`other`: another learner's; `ask`: nobody knows yet), or what's wrong. */
export type CardOutcome =
  | { state: "active" }
  | {
      state: "confirming";
      /** When this wait began (back from Stripe), if this tab knows. */
      since?: number;
      /** What the plan needs once the payment is confirmed: nothing (it
       * starts by itself), this screen again, or whose it is. */
      then: "starts" | "open-again" | "ask";
    }
  | { state: "other"; holder: Learner; href: string }
  | { state: "ask"; purchaseId: string }
  | { state: "open"; resume: boolean }
  | { state: "review"; text: string }
  | { state: "failed"; error: unknown };

/**
 * Back from Stripe. Returning never confirms payment: this follows the
 * server's verified state until the learner has access (`/me`), and for an
 * enrollment checkout, connects the paid plan to the learner it was bought
 * for first. That is never decided by whose screen this is (plan-holder.ts).
 */
export function useCardOutcome(
  session: AuthSession,
  me: SignedInMe,
  learner: Learner,
): { kind: CheckoutKind; outcome: CardOutcome; retry: () => void } {
  const returned = useCheckoutReturn(session.accountId, learner.id);
  // A paid plan nobody holds yet is an enrollment's, whatever the account's
  // consent (which that payment gave) now makes of a new checkout.
  const waiting = me.unassignedPurchase;
  const kind =
    returned?.kind ?? (waiting ? "enrollment" : checkoutKind(me, learner));
  const active = !!learner.hasAccess;
  const status = useQuery({
    ...purchaseStatusOptions(session, learner.id, !active),
    enabled: kind === "learner" && !learner.simulation,
  });
  const enrollment = useQuery({
    ...enrollmentOptions(session, !active),
    enabled: kind === "enrollment",
  });
  const claim = useClaimEnrollment(session);
  // The purchase a claim was sent for, and whether one is in flight: one
  // claim at a time, whoever asks (the effect on arrival, a press after).
  const claimed = useRef<string | null>(null);
  const claiming = useRef(false);
  const sendClaim = (purchaseId: string) => {
    if (claiming.current) return;
    claiming.current = true;
    claimed.current = purchaseId;
    claim.mutate(
      { purchaseId, learnerId: learner.id },
      {
        onError: (error) =>
          console.error("The paid plan wasn’t assigned", error),
        onSettled: () => {
          claiming.current = false;
        },
      },
    );
  };
  const purchase = enrollment.data?.purchase;
  const holder = usePlanHolder(me, purchase);
  const mine = holder?.id === learner.id;
  // `/me` alone says a plan waits for its learner: asked from the first frame.
  const unclaimed = usePlanHolder(me, waiting) ? undefined : waiting;
  const learnerPhase = status.data?.phase;
  // A verified result changes what `/me` says: refresh it once it lands.
  const settled =
    learnerPhase === "licensed" ||
    learnerPhase === "scheduled" ||
    purchase?.phase === "assigned" ||
    // Paid, and nobody's yet: `/me` says so before the parent is asked.
    (purchase?.phase === "paid" && !holder && !waiting);
  useEffect(() => {
    if (settled && !active) void invalidateAccount(session.accountId);
  }, [settled, active]);
  // The paid enrollment becomes this learner's, when it was bought for them:
  // once, for this purchase.
  useEffect(() => {
    if (kind !== "enrollment" || purchase?.phase !== "paid" || !mine) return;
    if (claimed.current === purchase.id) return;
    sendClaim(purchase.id);
  }, [kind, purchase?.phase, purchase?.id, mine]);
  useMetaPurchaseContext(
    session,
    purchase?.id,
    purchase?.phase,
    kind === "enrollment" ? me.family.metaPurchaseMeasurement : undefined,
    returned?.checkoutId ?? null,
    returned ? "processing" : null,
  );
  useEffect(() => {
    if (returned)
      trackOnce(
        `checkout_return.${returned.checkoutId}.processing`,
        "checkout_return",
        {
          outcome: "success",
        },
      );
  }, [returned?.checkoutId]);
  // "Check again": a claim that failed is sent again from the press itself
  // (the effect above runs once per purchase, so clearing what it remembers
  // would send nothing); a failed read is read again. The server's claim is
  // idempotent for its learner, and one is in flight at a time.
  const retry = () => {
    if (claiming.current) return;
    if (claim.isError && kind === "enrollment" && purchase?.phase === "paid")
      return sendClaim(purchase.id);
    claim.reset();
    void (kind === "learner" ? status : enrollment).refetch();
  };
  if (active) return { kind, outcome: { state: "active" }, retry };
  if (kind === "enrollment" && unclaimed && !holder)
    return { kind, outcome: { state: "ask", purchaseId: unclaimed.id }, retry };
  const confirmed =
    purchase?.phase === "processing" ||
    purchase?.phase === "paid" ||
    purchase?.phase === "assigned";
  if (kind === "enrollment" && confirmed && holder && !mine)
    return {
      kind,
      outcome: { state: "other", holder, href: paymentOf(me, holder.id) },
      retry,
    };
  const error =
    claim.error ?? (kind === "learner" ? status.error : enrollment.error);
  if (error) return { kind, outcome: { state: "failed", error }, retry };
  const phase = kind === "learner" ? learnerPhase : purchase?.phase;
  if (
    phase === "checkout-open" ||
    phase === "ready" ||
    phase === "checkout-expired" ||
    phase === "expired"
  )
    return {
      kind,
      outcome: { state: "open", resume: phase === "checkout-open" },
      retry,
    };
  if (
    phase === "needs-review" ||
    phase === "requires-review" ||
    phase === "consent-required"
  )
    return {
      kind,
      outcome: {
        state: "review",
        text: "This payment needs a billing review before access can start. You won’t be charged again. Write to support@corpora.inc and we’ll sort it out.",
      },
      retry,
    };
  if (phase === "payment-inactive")
    return {
      kind,
      outcome: {
        state: "review",
        text: "This payment is no longer active, for example after a refund. Billing has the details.",
      },
      retry,
    };
  return {
    kind,
    outcome: {
      state: "confirming",
      since: returned?.savedAt,
      // The server gives it to the learner its checkout named once it is paid.
      then:
        kind === "learner" || purchase?.intendedLearnerId === learner.id
          ? "starts"
          : mine
            ? "open-again"
            : "ask",
    },
    retry,
  };
}

/** A wait this long is said to be slow. */
const SLOW_MS = 30_000;

/** Waiting for the bank: what is happening, and, once it is slow, that
 * nothing is owed or lost and what to do. Both are drawn in one place, so the
 * change moves nothing; Close always works. */
function Confirming({
  learner,
  outcome,
}: {
  learner: Learner;
  outcome: Extract<CardOutcome, { state: "confirming" }>;
}) {
  const close = usePayClose();
  const [since] = useState(() => outcome.since ?? Date.now());
  const [slow, setSlow] = useState(() => Date.now() - since >= SLOW_MS);
  useEffect(() => {
    if (slow) return;
    const timer = setTimeout(
      () => setSlow(true),
      Math.max(0, since + SLOW_MS - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [slow, since]);
  const plan = learner.adult ? "your plan" : `${learner.name}’s plan`;
  return (
    <div className={styles.panel} data-pay-confirming={slow ? "slow" : ""}>
      <Loading>Confirming payment…</Loading>
      <div className={styles.either} aria-live="polite">
        <p className={styles.text} aria-hidden={slow || undefined}>
          Your bank is confirming the payment. This usually takes a few seconds.
        </p>
        <p className={styles.text} aria-hidden={!slow || undefined}>
          This is taking longer than usual. Don’t pay again. You can close this:{" "}
          {outcome.then === "starts"
            ? `${plan} starts by itself once the payment is confirmed.`
            : `once the payment is confirmed, open Plans to ${
                outcome.then === "ask"
                  ? "choose who the plan is for"
                  : `start ${plan}`
              }.`}{" "}
          If that doesn’t happen, write to support@corpora.inc.
        </p>
      </div>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={close}>
          Close
        </Button>
      </div>
    </div>
  );
}

/** The confirmation's body for each outcome. */
export function CardDone({
  learner,
  outcome,
  retry,
}: {
  learner: Learner;
  outcome: CardOutcome;
  retry: () => void;
}) {
  const session = useSession();
  const open = usePayStore((state) => state.open);
  const choose = usePayStore((state) => state.choose);
  const { origin, base } = usePayAddress();
  const close = usePayClose();
  const navigate = useNavigate();
  const billing = useSettingsHref("billing");
  if (outcome.state === "active")
    return (
      <div className={styles.panel}>
        <p className={styles.text}>
          Payment received. A receipt is in your email and in Billing.
        </p>
        <div className={styles.actions}>
          <Button
            variant="primary"
            // Back where paying started (the practice the pause was on,
            // recorded when "Continue with AMP" opened this overlay), else
            // the screen behind it. What remains is the optional name
            // (AfterPurchase), offered there.
            onClick={() => {
              const opener = payState(session.accountId).opener;
              const back =
                opener?.learnerId === learner.id ? opener.returnTo : origin;
              open(session.accountId, {
                learnerId: learner.id,
                returnTo: back,
                stage: "naming",
              });
              if (back === origin) close();
              else void navigate({ href: back, replace: true });
            }}
          >
            Done
          </Button>
        </div>
      </div>
    );
  if (outcome.state === "ask")
    return <WhoIsItFor purchaseId={outcome.purchaseId} />;
  if (outcome.state === "other")
    return (
      <Panel
        text={
          outcome.holder.adult
            ? "This payment is for your own practice."
            : `This payment is for ${outcome.holder.name}.`
        }
        action={
          <Link
            to={outcome.href as never}
            replace
            className={buttonClass("primary")}
          >
            {outcome.holder.adult
              ? "See your plan"
              : `See ${outcome.holder.name}’s plan`}
          </Link>
        }
      />
    );
  if (outcome.state === "open")
    return (
      <Panel
        text="Payment isn’t complete yet. Nothing was charged."
        action={
          <Link
            to={base as never}
            replace
            className={buttonClass("primary")}
            onClick={() =>
              choose(session.accountId, learner.id, { method: "card" })
            }
          >
            {outcome.resume ? "Return to checkout" : "Choose a plan"}
          </Link>
        }
      />
    );
  if (outcome.state === "review")
    return (
      <Panel
        text={outcome.text}
        action={
          <Link to={billing as never} className={buttonClass("primary")}>
            View billing
          </Link>
        }
      />
    );
  if (outcome.state === "failed")
    return (
      <div className={styles.panel}>
        <p className={styles.text} role="alert">
          {outcome.error instanceof AppError
            ? `${outcome.error.message} Your payment is safe; checking again won’t charge you.`
            : "We couldn’t check your payment. Your payment is safe; checking again won’t charge you."}
        </p>
        <div className={styles.actions}>
          <Button variant="primary" onClick={retry}>
            Check again
          </Button>
        </div>
      </div>
    );
  return <Confirming learner={learner} outcome={outcome} />;
}
