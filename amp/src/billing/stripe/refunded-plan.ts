import { BillingError } from "./config.js";
import type { StripeGateway } from "./gateway.js";
import type { AnnualPayment, CheckoutBinding } from "./model.js";

/**
 * A full refund of the term still running ends the plan in Stripe at once.
 *
 * The refund has already revoked that term's access. Left alone, the
 * subscription would stay open to its period end: it would charge again at
 * renewal, and it would keep the learner from being bought for meanwhile
 * (one open subscription per learner). Stripe's `customer.subscription.deleted`
 * then closes the checkout binding (subscriptions.ts), so the learner can be
 * bought for again.
 *
 * No proration and no invoice: the refund is the whole settlement. A refund
 * of an earlier, finished term changes nothing here. Safe to repeat: an ended
 * subscription is left alone, and the inbox retries a failed attempt.
 */
export async function endRefundedPlan(
  gateway: StripeGateway,
  binding: CheckoutBinding,
  payment: AnnualPayment & { refunded: boolean },
  now = Date.now(),
): Promise<void> {
  if (!payment.refunded || payment.periodEnd * 1000 <= now) return;
  const subscription = await gateway.client.subscriptions.retrieve(
    payment.subscriptionId,
  );
  const customer =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer.id;
  if (
    subscription.id !== payment.subscriptionId ||
    subscription.livemode !== gateway.config.livemode ||
    customer !== binding.customerId ||
    subscription.metadata.amp_checkout_id !== binding.id
  )
    throw new BillingError("refunded_plan_binding_mismatch");
  if (
    subscription.status === "canceled" ||
    subscription.status === "incomplete_expired"
  )
    return;
  await gateway.client.subscriptions.cancel(
    payment.subscriptionId,
    { invoice_now: false, prorate: false },
    { idempotencyKey: `amp:refunded-plan:${binding.id}` },
  );
}
