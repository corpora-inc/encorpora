import { useQuery } from "@tanstack/react-query";
import type { SignedInMe } from "../../../account/contracts";
import { fundedPrograms } from "../../lib/funded-programs";
import { chosenProgram, isProgramChoice } from "../../lib/program-choice";
import { pricesOptions } from "../billing/prices";
import { inPlanOrder } from "./order";
import { annualOf } from "./price-words";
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
          annual: annualOf(selling.offers)!,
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

export { inPlanOrder };
export { priceLine, programPriceLine, programRefundTerms } from "./price-words";
