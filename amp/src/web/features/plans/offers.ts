import { useQuery } from "@tanstack/react-query";
import type { SignedInMe } from "../../../account/contracts";
import type { AnnualOffer } from "../../../billing/stripe/purchase-contracts";
import { fundedPrograms } from "../../lib/funded-programs";
import { chosenProgram, isProgramChoice } from "../../lib/program-choice";
import { formatPrice } from "../billing/guarantee";
import { pricesOptions } from "../billing/prices";
import {
  fundingOffersOptions,
  fundingPrograms,
  type FundingOffer,
} from "../pay/api";

/*
 * What every ask and "Choose your plan" (features/pay) say about price and
 * program, from the offers the server sells (`/billing/prices`, `/funding/invoice-offers`) and the program the
 * account pays with (`/me` `fundedProgram`, account/program.ts). No price is
 * ever written in a screen.
 */

export type ProgramId = "ar-efa" | "az-esa" | "nh-efa";

/** The program the account pays with: what it recorded (a program, or its
 * own "none"), else, before the account has one, the program this tab
 * arrived with (lib/program-choice.ts). */
export function accountProgramId(me: SignedInMe): ProgramId | null {
  const kept = me.fundedProgram;
  if (kept) return kept.id;
  const arrived = chosenProgram();
  return isProgramChoice(arrived) ? arrived : null;
}

/** A program's short name ("Arizona ESA") and what its account is called
 * ("ESA"). */
export function programNames(id: string) {
  const entry = Object.values(fundedPrograms).find(
    (program) => program.id === id,
  );
  return entry ? { name: entry.name, fund: entry.fund } : null;
}

export type ProgramOnSale = {
  id: ProgramId;
  name: string;
  /** Annual first, as everywhere prices show. */
  offers: FundingOffer[];
  annual: FundingOffer;
};

/** The account's program when it is taking invoices now, else null;
 * `pending` while the programs load. */
export function useProgramOnSale(me: SignedInMe | null | undefined) {
  const id = me ? accountProgramId(me) : null;
  const offers = useQuery({ ...fundingOffersOptions, enabled: !!id });
  if (!id) return { program: null, pending: false, id: null };
  const selling = fundingPrograms(offers.data ?? []).find(
    (entry) => entry.id === id,
  );
  const names = programNames(id);
  const program: ProgramOnSale | null =
    selling && names
      ? {
          id,
          name: names.name,
          offers: selling.offers,
          annual:
            selling.offers.find((offer) => (offer.termMonths ?? 12) === 12) ??
            selling.offers[0]!,
        }
      : null;
  return { program, pending: offers.isPending, id };
}

/** The card plans on sale (yearly, monthly) and the additional child's. */
export function usePlanPrices() {
  const prices = useQuery(pricesOptions);
  const offers = prices.data?.available ? prices.data.offers : [];
  return {
    offers,
    extra: prices.data?.available ? (prices.data.extraOffers ?? []) : [],
    pending: prices.isPending,
    failed: !!prices.error,
  };
}

const per = (offer: AnnualOffer) =>
  `${formatPrice(offer.amountMinor)}\u00a0a\u00a0${offer.interval}`;

/** The plans in the one order every surface shows them: the year first,
 * then the month (an ask, a checkpoint, the grown-up view, the pause and
 * "Choose your plan" alike). */
export function inPlanOrder<T extends Pick<AnnualOffer, "interval">>(
  offers: readonly T[],
): T[] {
  const rank = (offer: T) => (offer.interval === "year" ? 0 : 1);
  return [...offers].sort((a, b) => rank(a) - rank(b));
}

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
export function programPriceLine(program: ProgramOnSale): string {
  const unit = program.annual.termMonths === 1 ? "month" : "year";
  return `${formatPrice(program.annual.totalMinor)}\u00a0a\u00a0${unit}, paid from your ${program.name} by invoice`;
}

/** The program's refund terms, as the invoice form states them at the
 * point of sale (features/funding/InvoiceForm.tsx): a program that allows
 * none says so; else its own summary, or that its rules apply. */
export function programRefundTerms(program: ProgramOnSale): string {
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
