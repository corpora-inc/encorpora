import { notFound } from "@tanstack/react-router";
import { queryClient, sessionOptions } from "../../lib/query";
import { ifNotFound } from "../../lib/report-error";
import {
  clockOptions,
  rewardsCatalogOptions,
  rewardsStateOptions,
} from "./api";
import { shelfGame } from "./model";
import { isStudioSlot } from "../avatar/model";

/** The arcade's screens: the router names only this module, so their
 * chunks are listed here and never in the app's entry
 * (scripts/check-bundle-budget.ts). They load beside the reads, once this
 * module is here. */
export const arcadeScreens = () => import("./ArcadeRoute");
/** The avatar studio's screen (features/avatar), loaded the same way. */
export const studioScreens = () => import("../avatar/StudioScreen");
/** A visit's hub (features/market), loaded the same way. */
export const marketScreens = () => import("../market/MarketScreen");

/**
 * What the arcade and a game in play paint first, fetched with the route.
 * With rewards off for this learner (the class's flag, or a policy without a
 * market), there is no arcade: the address is not found, as it is for
 * anyone else's learner.
 */
async function rewardsOn(learnerId: string) {
  const session = await queryClient.ensureQueryData(sessionOptions);
  if (!session) throw notFound();
  const state = await queryClient
    .fetchQuery(rewardsStateOptions(session, learnerId))
    .catch(ifNotFound(null));
  if (!state?.enabled || state.market.reason === "market-off") throw notFound();
  return session;
}

export async function arcadeLoader({
  params,
}: {
  params: { learnerId: string };
}) {
  const session = await rewardsOn(params.learnerId);
  await Promise.all([
    queryClient.fetchQuery(clockOptions(session, params.learnerId)),
    queryClient.ensureQueryData(
      rewardsCatalogOptions(session, params.learnerId),
    ),
  ]);
}

export async function gameLoader({
  params,
}: {
  params: { learnerId: string; gameId: string };
}) {
  if (!shelfGame(params.gameId)) throw notFound();
  const session = await rewardsOn(params.learnerId);
  await queryClient.fetchQuery(clockOptions(session, params.learnerId));
}

/** The arcade's one route: the arcade, or a game in play. */
export const arcadeRouteLoader = ({
  params,
}: {
  params: { learnerId: string; gameId?: string };
}) =>
  params.gameId
    ? gameLoader({
        params: { learnerId: params.learnerId, gameId: params.gameId },
      })
    : arcadeLoader({ params });

/** The avatar studio (`/learners/<learner>/studio/<slot>`): rewards on, the
 * visit's clock and the catalog's prices, all before the first paint. */
export async function studioLoader({
  params,
}: {
  params: { learnerId: string; slot?: string };
}) {
  if (params.slot !== undefined && !isStudioSlot(params.slot)) throw notFound();
  await arcadeLoader({ params });
}

/** A visit's hub (`/learners/<learner>/market`): rewards on, the state and
 * the visit's clock, before the first paint. */
export async function marketLoader({
  params,
}: {
  params: { learnerId: string };
}) {
  const session = await rewardsOn(params.learnerId);
  await queryClient.fetchQuery(clockOptions(session, params.learnerId));
}
