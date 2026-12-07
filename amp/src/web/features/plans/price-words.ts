import type { AnnualOffer } from "../../../billing/stripe/purchase-contracts";
import type { InvoiceOffer } from "../funding/invoice-offers";
import { formatPrice } from "../billing/guarantee";
import { inPlanOrder } from "./order";

/*
 * How a price and its terms are written, from the offers the server sells
 * (`/billing/prices`, `/funding/invoice-offers`). Pure, with type-only
 * imports past the guarantee and the plan order, so the asks (plans/offers.ts
 * re-exports these) and the automatic mail (src/parent-followup/mail.ts)
 * write the same words from the same offers. No price is ever written here.
 */

/** What the words read of an education-funds offer. */
export type ProgramOfferTerms = Pick<
  InvoiceOffer,
  "termMonths" | "totalMinor" | "refundPolicy" | "refundSummary"
>;
/** A program on sale, as the words read it: its short name ("Arizona ESA")
 * and its annual offer. */
export type ProgramTerms = { name: string; annual: ProgramOfferTerms };

/** A program's annual offer: the 12-month one, else its first. */
export function annualOf<T extends Pick<InvoiceOffer, "termMonths">>(
  offers: readonly T[],
): T | undefined {
  return offers.find((offer) => (offer.termMonths ?? 12) === 12) ?? offers[0];
}

const per = (offer: Pick<AnnualOffer, "amountMinor" | "interval">) =>
  `${formatPrice(offer.amountMinor)}\u00a0a\u00a0${offer.interval}`;

/** "$599 a year or $59 a month", in plan order (`inPlanOrder`), for every
 * reader. Null without a plan. */
export function priceLine(offers: readonly AnnualOffer[]): string | null {
  const shown = inPlanOrder(offers);
  if (!shown.length) return null;
  return shown.length > 1
    ? `${per(shown[0]!)} or ${per(shown[1]!)}`
    : per(shown[0]!);
}

/** A program's annual price, paid from its account by invoice: "$599 a year,
 * paid from your Arizona ESA by invoice". Never says the program approves. */
export function programPriceLine(program: ProgramTerms): string {
  const unit = program.annual.termMonths === 1 ? "month" : "year";
  return `${formatPrice(program.annual.totalMinor)}\u00a0a\u00a0${unit}, paid from your ${program.name} by invoice`;
}

/** The program's refund terms, as the invoice form states them at the
 * point of sale (features/funding/InvoiceForm.tsx): a program that allows
 * none says so; else its own summary, or that its rules apply. */
export function programRefundTerms(program: ProgramTerms): string {
  const offer = program.annual;
  if (offer.refundPolicy === "none")
    return `${program.name} doesn’t allow refunds or cancellations, so the money‑back guarantee can’t apply to this purchase.`;
  const refunds =
    offer.refundPolicy === "full-to-account" ||
    offer.refundPolicy === "purchase-to-account";
  return refunds && offer.refundSummary
    ? offer.refundSummary
    : `Paid through ${program.name}, so its refund rules apply.`;
}
