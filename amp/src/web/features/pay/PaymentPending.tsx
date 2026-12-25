import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { invalidateAccount } from "../../lib/query";
import { buttonClass } from "../../ui/Button";
import { enrollmentOptions } from "../billing";
import { purchaseStatusOptions } from "./api";
import { checkoutKind, Panel } from "./CardPanel";
import { usePay, usePayAddress } from "./context";
import { usePlanHolder } from "./plan-holder";

/**
 * Whether a card payment that is this learner's, or may be, is being
 * confirmed: then there is nothing else to pay for them, by card or with
 * education funds. `whose`: "theirs", or "unknown" when nothing says who it
 * was for (plan-holder.ts). Null: none, or it is another learner's.
 */
export function usePendingPayment(): "theirs" | "unknown" | null {
  const { session, me, learner } = usePay();
  const enrolling = checkoutKind(me, learner) === "enrollment";
  const status = useQuery({
    ...purchaseStatusOptions(session, learner.id),
    enabled: !enrolling && !learner.simulation && !learner.hasAccess,
  });
  const enrollment = useQuery({
    ...enrollmentOptions(session),
    enabled: enrolling && !learner.hasAccess,
    // The one phase that settles by itself: the sheet follows it.
    refetchInterval: (query) =>
      query.state.data?.purchase?.phase === "processing" ? 5000 : false,
  });
  const purchase = enrollment.data?.purchase;
  const holder = usePlanHolder(me, purchase);
  const paid = purchase?.phase === "paid" || purchase?.phase === "assigned";
  // Confirmed while the sheet was open: `/me` has the plan now.
  useEffect(() => {
    if (enrolling && paid) void invalidateAccount(session.accountId);
  }, [enrolling, paid, session.accountId]);
  if (!enrolling)
    return status.data?.phase === "payment-processing" ||
      status.data?.phase === "awaiting-payment"
      ? "theirs"
      : null;
  if (purchase?.phase !== "processing" && !paid) return null;
  return !holder ? "unknown" : holder.id === learner.id ? "theirs" : null;
}

/** In place of every way to pay, while that payment is confirmed. */
export function PaymentPending({ whose }: { whose: "theirs" | "unknown" }) {
  const { base } = usePayAddress();
  return (
    <div data-pay-pending={whose}>
      <Panel
        text={
          whose === "theirs"
            ? "Your card payment is being confirmed. There’s nothing more to pay."
            : "A card payment is being confirmed. When it is, you choose who the plan is for."
        }
        action={
          <Link
            to={`${base}/done` as never}
            className={buttonClass("primary")}
          >
            See your payment
          </Link>
        }
      />
    </div>
  );
}
