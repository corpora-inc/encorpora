import { notFound } from "@tanstack/react-router";
import { queryClient, sessionOptions } from "../../lib/query";
import { ifNotFound } from "../../lib/report-error";
import { rewardsCatalogOptions, rewardsStateOptions } from "../market/api";
import { arcadeShelfOptions, shelvedGameOptions } from "./api";
import { loadGameScreen } from "./game-screen";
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

/** The arcade's one route: the shelf, or one game on it. Rewards on, and
 * what the screen paints first, before it paints: the shelf's cards, or
 * the game (its manifest, what the learner owns) with the game page's own
 * code (a chunk of its own, with the kit's host side). A game not on this
 * learner's shelf is not found. */
export async function arcadeRouteLoader({
  params,
}: {
  params: { learnerId: string; gameId?: string };
}) {
  const session = await rewardsOn(params.learnerId);
  if (params.gameId === undefined) {
    await queryClient.ensureQueryData(
      arcadeShelfOptions(session, params.learnerId),
    );
    return;
  }
  const [game] = await Promise.all([
    queryClient
      .fetchQuery(shelvedGameOptions(session, params.learnerId, params.gameId))
      .catch(ifNotFound(null)),
    loadGameScreen(),
  ]);
  if (!game) throw notFound();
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
