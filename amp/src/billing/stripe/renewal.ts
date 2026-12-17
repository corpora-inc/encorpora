import type Stripe from "stripe";

/**
 * Whether a subscription stops at the end of the period now paid for.
 *
 * Subscriptions here use flexible billing mode (gateway.ts), where the billing
 * portal's cancellation sets `cancel_at` to the period's end and leaves
 * `cancel_at_period_end` false; the older form sets the flag. Either one means
 * it will not renew. Read only the flag and a cancelled plan still renews.
 */
export function endsWithPeriod(
  subscription: Pick<Stripe.Subscription, "cancel_at_period_end" | "cancel_at">,
  periodEnd: number,
): boolean {
  return (
    subscription.cancel_at_period_end ||
    (typeof subscription.cancel_at === "number" &&
      subscription.cancel_at <= periodEnd)
  );
}

/** SQL: whether checkout `alias`'s subscription renews, by the latest state
 * Stripe reported. A paid one with no report yet renews: nobody cancelled it. */
export const renewsSql = (alias: string) =>
  `NOT COALESCE((SELECT e.cancel_at_period_end OR e.status IN ('canceled','incomplete_expired')
     FROM amp_stripe_subscription_events e WHERE e.checkout_id=${alias}.id
     ORDER BY e.observed_at DESC LIMIT 1),false)`;
