import { logAhead } from "../../lib/ahead";
import { meOptions, queryClient, sessionOptions } from "../../lib/query";
import { pricesOptions } from "../billing/prices";
import { fundingOffersOptions } from "../pay/api";

/** What Plans shows, read before it opens (app/plans-routes.tsx), so it
 * paints whole: the plans, the programs taking invoices, the account. A
 * failure is the overlay's own to show. */
export async function preloadPlans() {
  const session = queryClient.getQueryData(sessionOptions.queryKey);
  await Promise.all([
    queryClient.ensureQueryData(pricesOptions),
    queryClient.ensureQueryData(fundingOffersOptions),
    session ? queryClient.ensureQueryData(meOptions(session)) : null,
  ]).catch((error: unknown) => logAhead("Plans didn’t load ahead", error));
}
