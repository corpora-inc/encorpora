import { z } from "zod";
import { annualOfferSchema } from "../billing/stripe/enrollment-contracts.js";

/*
 * The plans on sale, for the free-start-finished note's price: the same
 * offers the asks and "Choose your plan" read (web features/plans/offers.ts),
 * from the same public routes of the AMP server (`/api/v1/billing/prices`,
 * `/api/v1/funding/invoice-offers`). The follow-up job holds no merchant
 * configuration of its own, so it asks the server, which holds the one.
 */

/** What the mail reads of an education-funds offer. */
const fundingTermsSchema = z.object({
  programId: z.string(),
  totalMinor: z.number().int().nonnegative(),
  termMonths: z.number().int().positive().optional(),
  refundPolicy: z
    .enum(["full-to-account", "purchase-to-account", "none"])
    .optional(),
  refundSummary: z.string().min(1).max(200).optional(),
});
export type FundingTerms = z.infer<typeof fundingTermsSchema>;

export interface PlanOffers {
  /** The card plans on sale, full price; empty when card billing is off. */
  card: z.infer<typeof annualOfferSchema>[];
  /** The education-funds offers on sale, every program's. */
  funding: FundingTerms[];
}
export type OffersReader = () => Promise<PlanOffers>;

/** The offers could not be read: the row waits and asks again. */
export class OffersUnavailable extends Error {
  constructor(readonly reason: string) {
    super(`Plan offers could not be read: ${reason}`);
    this.name = "OffersUnavailable";
  }
}

const pricesSchema = z.object({
  available: z.boolean(),
  offers: z.array(annualOfferSchema),
});
const fundingSchema = z.object({ offers: z.array(fundingTermsSchema) });

/** Reads the offers from the AMP server at `origin`, once per reader (one
 * per job run), with a 5-second limit on each request. */
export function serverOffers(
  origin: string,
  request: typeof fetch = fetch,
): OffersReader {
  let read: Promise<PlanOffers> | null = null;
  const get = async <T>(path: string, schema: z.ZodType<T>) => {
    let response: Response;
    try {
      response = await request(new URL(path, origin), {
        redirect: "error",
        signal: AbortSignal.timeout(5_000),
        headers: { Accept: "application/json" },
      });
    } catch (error) {
      throw new OffersUnavailable(
        error instanceof Error ? error.name : "network",
      );
    }
    if (!response.ok) throw new OffersUnavailable(`HTTP ${response.status}`);
    const parsed = schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new OffersUnavailable("unreadable");
    return parsed.data;
  };
  return () =>
    (read ??= Promise.all([
      get("/api/v1/billing/prices", pricesSchema),
      get("/api/v1/funding/invoice-offers", fundingSchema),
    ]).then(([prices, funding]) => ({
      card: prices.available
        ? prices.offers.filter((offer) => (offer.tier ?? "full") === "full")
        : [],
      funding: funding.offers,
    })));
}
