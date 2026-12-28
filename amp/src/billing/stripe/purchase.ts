import { accessGrantsFor, grantReserved } from "../../account/adult-access.js";
import { purchaseConsentSatisfied } from "../../server/account-access.js";
import { createHash } from "node:crypto";
import {
  BillingError,
  extraPlanAvailable,
  planConfig,
  type BillingInterval,
  type PriceTier,
  type StripeBillingConfig,
} from "./config.js";
import { enrollmentTables } from "./enrollment.js";
import type { StripeBilling } from "./service.js";
import type { AnnualOffer, PurchaseStatus } from "./purchase-contracts.js";

export function annualOffer(
  configuration: StripeBillingConfig,
  interval: BillingInterval = "year",
  tier: PriceTier = "full",
): AnnualOffer {
  const config = planConfig(configuration, interval, tier);
  if (config.currency !== "usd")
    throw new BillingError("offer_currency_unsupported", 503);
  return {
    id: createHash("sha256")
      .update(
        JSON.stringify([
          config.priceId,
          config.amountMinor,
          config.currency,
          config.livemode,
          config.sku,
          interval,
          // The full price keeps the fingerprint it had before tiers existed.
          ...(tier === "extra" ? [tier] : []),
        ]),
      )
      .digest("hex"),
    mode: config.livemode ? "live" : "test",
    currency: "USD",
    amountMinor: config.amountMinor,
    formattedAmount: new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(config.amountMinor / 100),
    interval,
    learnerCount: 1,
    tier,
  };
}

/** The full-price offers this environment sells: annual, and monthly if set. */
export function fullOffers(config: StripeBillingConfig): AnnualOffer[] {
  return config.monthlyPriceId
    ? [annualOffer(config), annualOffer(config, "month")]
    : [annualOffer(config)];
}

/** The additional-child offers, empty until the environment names them. */
export function extraOffers(config: StripeBillingConfig): AnnualOffer[] {
  return (["year", "month"] as const)
    .filter((interval) => extraPlanAvailable(config, interval))
    .map((interval) => annualOffer(config, interval, "extra"));
}

/**
 * Whether a card payment for this learner went through at Stripe and is only
 * waiting for its verified invoice, or is verified and waiting for its
 * learner: another way to pay for them now would pay twice. A first purchase
 * counts for the learner it was bought for; where none was named, only when
 * the account has no other it could be for.
 */
export async function cardPaymentConfirming(
  billing: StripeBilling,
  accountId: string,
  learnerId: string,
): Promise<boolean> {
  return (await cardPaymentState(billing, accountId, learnerId)) !== null;
}
/** `cardPaymentConfirming`, and which: paid at Stripe with its invoice on the
 * way, or verified and waiting for its learner. */
export async function cardPaymentState(
  billing: StripeBilling,
  accountId: string,
  learnerId: string,
): Promise<"confirming" | "paid" | null> {
  const { repository } = billing;
  if (!(await enrollmentTables(repository.pool))) return null;
  const found = (
    await repository.pool.query<{ session_id: string; paid: boolean }>(
      `SELECT c.session_id,EXISTS(SELECT 1 FROM amp_account_entitlements e
           WHERE e.checkout_id=c.id AND e.namespace=c.namespace AND e.status='active' AND e.ends_at>now()) AS paid
       FROM amp_stripe_checkouts c
       WHERE c.namespace=$1 AND c.account_id=$2 AND NOT c.closed AND c.session_id IS NOT NULL
         AND (c.learner_id=$3 AND c.subscription_id IS NULL
           OR c.learner_id IS NULL AND c.assigned_learner_id IS NULL AND (
             c.intended_learner_id=$3 OR c.intended_learner_id IS NULL AND NOT EXISTS(
               SELECT 1 FROM amp_learners l WHERE l.account_id=$2 AND l.id<>$3
                 AND l.deleted_at IS NULL AND NOT l.simulation AND NOT l.adult)))`,
      [repository.namespace, accountId, learnerId],
    )
  ).rows;
  for (const checkout of found) {
    if (checkout.paid) return "paid";
    const session = await billing.gateway.checkoutStatus(checkout.session_id);
    if (session.status === "complete") return "confirming";
  }
  return null;
}

/** Reads ownership before contacting Stripe. Payment access comes exclusively from the grant ledger. */
export async function purchaseStatus(
  billing: StripeBilling,
  accountId: string,
  learnerId: string,
): Promise<PurchaseStatus> {
  let tier: PriceTier = "full";
  const status = await learnerPurchaseStatus(
    billing,
    accountId,
    learnerId,
    (found) => (tier = found),
  );
  return { ...status, tier };
}
async function learnerPurchaseStatus(
  billing: StripeBilling,
  accountId: string,
  learnerId: string,
  priced: (tier: PriceTier) => void,
): Promise<PurchaseStatus> {
  const repository = billing.repository;
  async function snapshot() {
    return repository.transaction(accountId, async (client) => {
      const learner = await client.query(
        // A practice profile is never a purchase's learner (docs/families.md).
        "SELECT deleted_at FROM amp_learners l WHERE id=$1 AND account_id=$2 AND NOT COALESCE((to_jsonb(l)->>'simulation')::boolean,false)",
        [learnerId, accountId],
      );
      if (!learner.rowCount) throw new BillingError("learner_not_found", 404);
      const access = await accessGrantsFor(client, [learnerId]);
      const grant = access.grants.find((g) => grantReserved(g, access.now));
      const checkout = await client.query(
        "SELECT id,session_id,subscription_id,created_at,billing_interval,price_tier FROM amp_stripe_checkouts WHERE namespace=$1 AND (learner_id=$2 OR to_jsonb(amp_stripe_checkouts)->>'assigned_learner_id'=$2) AND account_id=$3 AND NOT closed LIMIT 1",
        [repository.namespace, learnerId, accountId],
      );

      // The price this learner's checkout sells: its own while one is open,
      // else the one a new checkout would sell (the same for both plans).
      const tier: PriceTier =
        checkout.rows[0]?.price_tier ??
        (await repository.priceTier(
          client,
          accountId,
          learnerId,
          "year",
          "own",
        ));
      return {
        deleted: !!learner.rows[0].deleted_at,
        grant,
        checkout: checkout.rows[0],
        tier,
        // A learner is bought for on the basis they already learn on.
        consent: await purchaseConsentSatisfied(client, accountId, learnerId),
      };
    });
  }
  let local = await snapshot();
  priced(local.tier);
  const grantStatus = (): PurchaseStatus | undefined =>
    local.grant
      ? {
          learnerId,
          interval: local.checkout?.billing_interval,
          phase:
            local.grant.starts_at.getTime() <= Date.now()
              ? "licensed"
              : "scheduled",
          startsAt: local.grant.starts_at.toISOString(),
          endsAt: local.grant.ends_at.toISOString(),
        }
      : undefined;
  if (local.deleted) return { learnerId, phase: "deleted" };
  if (grantStatus()) return grantStatus()!;
  if (!local.consent) return { learnerId, phase: "consent-required" };
  if (!local.checkout) return { learnerId, phase: "ready" };
  if (!local.checkout.session_id)
    return {
      learnerId,
      interval: local.checkout.billing_interval,
      phase:
        Date.now() - local.checkout.created_at.getTime() < 23 * 3600_000
          ? "checkout-open"
          : "needs-review",
    };
  const session = await billing.gateway.checkoutStatus(
    local.checkout.session_id,
  );
  const checkoutId = local.checkout.id;
  local = await snapshot(); // A webhook, withdrawal or deletion may have committed while Stripe replied.
  priced(local.tier);
  if (local.deleted) return { learnerId, phase: "deleted" };
  if (grantStatus()) return grantStatus()!;
  if (!local.consent) return { learnerId, phase: "consent-required" };
  if (local.checkout?.id !== checkoutId)
    return { learnerId, phase: "needs-review" };
  return {
    learnerId,
    interval: local.checkout.billing_interval,
    phase:
      session.status === "open"
        ? "checkout-open"
        : session.status === "expired"
          ? "checkout-expired"
          : session.status === "complete"
            ? local.checkout.subscription_id
              ? "awaiting-payment"
              : "payment-processing"
            : "needs-review",
  };
}
