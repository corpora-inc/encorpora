import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Authenticator } from "../server/auth.js";
import { ApiError, type Repository } from "../server/repository.js";
import type { RewardStore } from "./store.js";

/**
 * A learner's rewards (docs/rewards.md), for whoever may practice as them:
 * their own session, or the adult whose learner it is (`parent` in app.ts,
 * with its consent check). Every request runs in the learner's locked
 * transaction. No route accepts an amount: points come only from answers,
 * and a price only from the server's catalog and policy.
 */
export function registerRewardRoutes(
  app: FastifyInstance,
  options: { repository: Repository; parent: Authenticator },
) {
  const params = z.strictObject({ learnerId: z.uuid() });
  const empty = z.strictObject({});
  const base = "/api/v1/learners/:learnerId/rewards";
  async function withRewards<T>(
    request: Parameters<Authenticator>[0],
    run: (rewards: RewardStore) => Promise<T>,
  ): Promise<T> {
    const account = await options.parent(request);
    const { learnerId } = params.parse(request.params);
    return options.repository.transaction(account, learnerId, (tx) => {
      if (!tx.rewards) throw new ApiError(404, "Learner not found");
      return run(tx.rewards());
    });
  }
  /** Balance, earned since the last visit, threshold, visit and game,
   * inventory, equipped set and the policy summary. */
  app.get(base, (request) => withRewards(request, (r) => r.state()));
  app.get(`${base}/catalog`, (request) =>
    withRewards(request, (r) => r.catalog()),
  );
  /** Seconds left on the visit and any game, by the server's clock. */
  app.get(`${base}/visit`, (request) =>
    withRewards(request, (r) => r.visitState()),
  );
  app.post(`${base}/visit`, (request) => {
    empty.parse(request.body ?? {});
    return withRewards(request, (r) => r.startVisit());
  });
  app.post(`${base}/visit/end`, (request) => {
    empty.parse(request.body ?? {});
    return withRewards(request, (r) => r.endVisit());
  });
  const purchase = z.strictObject({
    requestId: z.uuid(),
    itemId: z.string().min(1).max(100),
  });
  app.post(`${base}/purchases`, (request) => {
    const { requestId, itemId } = purchase.parse(request.body);
    return withRewards(request, (r) => r.purchase(requestId, itemId));
  });
  const equip = z.strictObject({
    slot: z.string().min(1).max(40),
    itemId: z.string().min(1).max(100).nullable(),
  });
  app.post(`${base}/equipped`, (request) => {
    const { slot, itemId } = equip.parse(request.body);
    return withRewards(request, (r) => r.equip(slot, itemId));
  });
  const game = z.strictObject({
    requestId: z.uuid(),
    gameId: z.string().min(1).max(100),
    minutes: z.number().int().min(1).max(240),
  });
  app.post(`${base}/games`, (request) => {
    const { requestId, gameId, minutes } = game.parse(request.body);
    return withRewards(request, (r) => r.startGame(requestId, gameId, minutes));
  });
  app.post(`${base}/games/end`, (request) => {
    empty.parse(request.body ?? {});
    return withRewards(request, (r) => r.endGame());
  });
}
