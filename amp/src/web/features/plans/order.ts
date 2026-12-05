import type { AnnualOffer } from "../../../billing/stripe/purchase-contracts";

/** The plans in the one order every surface shows them: the year first,
 * then the month (an ask, a checkpoint, the grown-up view, the pause and
 * "Choose your plan" alike). A leaf, so the pitch's plan choice
 * (features/billing/PlanChoice.tsx) orders them without the app's queries. */
export function inPlanOrder<T extends Pick<AnnualOffer, "interval">>(
  offers: readonly T[],
): T[] {
  const rank = (offer: T) => (offer.interval === "year" ? 0 : 1);
  return [...offers].sort((a, b) => rank(a) - rank(b));
}
