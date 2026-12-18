import { notFound } from "@tanstack/react-router";
import { queryClient, sessionOptions } from "../../lib/query";
import { ifNotFound } from "../../lib/report-error";
import { rewardsCatalogOptions, rewardsStateOptions } from "../market/api";
import { isStudioSlot } from "../avatar/model";

/** The market's screens: the router names only this module, so their
 * chunks are listed here and never in the app's entry
 * (scripts/check-bundle-budget.ts). They load beside the reads, once this
 * module is here. */
export const arcadeScreens = () => import("./ArcadeRoute");
/** The avatar studio's screen (features/avatar), loaded the same way. */
export const studioScreens = () => import("../avatar/StudioScreen");
/** The market's hub (features/market), loaded the same way. */
export const marketScreens = () => import("../market/MarketScreen");

/**
 * What a market screen paints first, fetched with the route. With rewards
 * off for this learner (the class's switch, a student left off, the none
 * policy), there is no market: the address is not found, as it is for
 * anyone else's learner. Rewards turned off while a screen is open show
 * the way back to practice instead (market/session.tsx).
 */
async function rewardsOn(learnerId: string) {
  const session = await queryClient.ensureQueryData(sessionOptions);
  if (!session) throw notFound();
  const state = await queryClient
    .fetchQuery(rewardsStateOptions(session, learnerId))
    .catch(ifNotFound(null));
  if (!state?.enabled) throw notFound();
  return session;
}

/** The arcade's one route. The shelf is empty until the game kit brings
 * its games, so a game's address is not found; the arcade needs only the
 * state, which says rewards are on. */
export async function arcadeRouteLoader({
  params,
}: {
  params: { learnerId: string; gameId?: string };
}) {
  await rewardsOn(params.learnerId);
  if (params.gameId !== undefined) throw notFound();
}

/** The avatar studio (`/learners/<learner>/studio/<slot>`): rewards on, the
 * state and the catalog's prices, all before the first paint. */
export async function studioLoader({
  params,
}: {
  params: { learnerId: string; slot?: string };
}) {
  if (params.slot !== undefined && !isStudioSlot(params.slot)) throw notFound();
  const session = await rewardsOn(params.learnerId);
  await queryClient.ensureQueryData(
    rewardsCatalogOptions(session, params.learnerId),
  );
}

/** The market's hub (`/learners/<learner>/market`): rewards on and the
 * state, before the first paint. */
export async function marketLoader({
  params,
}: {
  params: { learnerId: string };
}) {
  await rewardsOn(params.learnerId);
}
