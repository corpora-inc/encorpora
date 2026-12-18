import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Authenticator } from "../server/auth.js";
import { ApiError, type Repository } from "../server/repository.js";
import { ID_MAX } from "./catalog.js";
import type { RewardStore } from "./store.js";

/**
 * A learner's rewards (docs/rewards.md), for whoever may practice as them:
 * their own session, or the adult whose learner it is (`parent` in app.ts,
 * with its consent check). Every request runs in the learner's locked
 * transaction. No route accepts an amount: time comes only from answers,
 * a price only from the server's catalog and values, and what a session
 * spends only from the server's clock.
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
  /** The bank in seconds, how to show it, the gate and why, the open
   * session with its rate by the server's clock, the day's spending, the
   * inventory and what is worn. */
  app.get(base, (request) => withRewards(request, (r) => r.state()));
  /** Items priced in seconds, and the games the server meters. */
  app.get(`${base}/catalog`, (request) =>
    withRewards(request, (r) => r.catalog()),
  );
  const activity = z.string().min(1).max(ID_MAX);
  /** Which tab says so, and its count of check-ins (rising). */
  const tab = {
    tab: z.string().min(1).max(ID_MAX),
    seq: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  };
  /** Opens the market, or goes on with the open session. */
  app.post(`${base}/session`, (request) => {
    const body = z
      .strictObject({ activity: activity.optional(), ...tab })
      .parse(request.body ?? {});
    return withRewards(request, (r) =>
      r.startSession({
        activity: body.activity ?? "hub",
        tab: body.tab,
        seq: body.seq,
      }),
    );
  });
  /** What the page is doing now, and whether the learner is there. */
  app.post(`${base}/session/check-in`, (request) => {
    const body = z
      .strictObject({ activity, active: z.boolean(), ...tab })
      .parse(request.body);
    return withRewards(request, (r) => r.checkIn(body));
  });
  /** "Save time": the session ends now. */
  app.post(`${base}/session/end`, (request) => {
    empty.parse(request.body ?? {});
    return withRewards(request, (r) => r.endSession());
  });
  const purchase = z.strictObject({
    requestId: z.uuid(),
    itemId: z.string().min(1).max(ID_MAX),
  });
  app.post(`${base}/purchases`, (request) => {
    const { requestId, itemId } = purchase.parse(request.body);
    return withRewards(request, (r) => r.purchase(requestId, itemId));
  });
  const equip = z.strictObject({
    slot: z.string().min(1).max(ID_MAX),
    itemId: z.string().min(1).max(ID_MAX).nullable(),
  });
  app.post(`${base}/equipped`, (request) => {
    const { slot, itemId } = equip.parse(request.body);
    return withRewards(request, (r) => r.equip(slot, itemId));
  });
}
