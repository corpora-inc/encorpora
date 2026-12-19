import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Authenticator } from "../server/auth.js";
import { ApiError, type Repository } from "../server/repository.js";
import { ID_MAX } from "./catalog.js";
import { GAME_ID } from "./shelf.js";
import { SAVE_MAX_BYTES } from "../arcade-kit/contract.ts";
import { BYTES_PER_KILOBYTE } from "./variables.js";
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
  options: {
    repository: Repository;
    parent: Authenticator;
    /** Rewards are offered somewhere (server/main.ts): the arcade's routes
     * exist, its shelf empty without one. Otherwise they are not registered
     * at all, so each answers as an unknown route does. */
    arcade?: boolean;
  },
) {
  // The learner, from any route here; a game's routes name the game too
  // (`game`, below).
  const params = z.object({ learnerId: z.uuid() });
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
  /** What the page is doing now, and whether the learner is there; and the
   * latest time its page has seen the session taken by a tab (`since`, the
   * view's `heldSince`), so a late word from an older page changes nothing. */
  app.post(`${base}/session/check-in`, (request) => {
    const body = z
      .strictObject({
        activity,
        active: z.boolean(),
        ...tab,
        since: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
      })
      .parse(request.body);
    return withRewards(request, (r) => r.checkIn(body));
  });
  /** The way back to practice ("Earn more"): the session ends now. */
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
  if (!options.arcade) return;

  // ─── The arcade (docs/rewards.md, "Games") ───────────────────────────────
  const games = `${base}/games`;
  const game = z.strictObject({
    learnerId: z.uuid(),
    gameId: z.string().max(ID_MAX).regex(GAME_ID),
  });
  const gameOf = (request: { params: unknown }) =>
    game.parse(request.params).gameId;
  /** The shelf this learner sees: each game's name, picture and rate. */
  app.get(games, (request) => withRewards(request, (r) => r.arcade()));
  /** One game as its page starts it. */
  app.get(`${games}/:gameId`, (request) =>
    withRewards(request, (r) => r.game(gameOf(request))),
  );
  const name = z.string().min(1).max(ID_MAX);
  /** A declared sku, bought with banked time at the manifest's price. */
  app.post(`${games}/:gameId/spend`, (request) => {
    const body = z
      .strictObject({ requestId: z.uuid(), sku: name })
      .parse(request.body);
    return withRewards(request, (r) =>
      r.spendInGame({ gameId: gameOf(request), ...body }),
    );
  });
  /** A declared award, paid under its repeat rule and the day's cap. */
  app.post(`${games}/:gameId/award`, (request) => {
    const { award } = z.strictObject({ award: name }).parse(request.body);
    return withRewards(request, (r) =>
      r.creditGameAward({ gameId: gameOf(request), award }),
    );
  });
  /** The learner's save for the game. */
  app.get(`${games}/:gameId/save`, (request) =>
    withRewards(request, (r) => r.gameSave(gameOf(request))),
  );
  /** Store over a revision; a stale one is refused with the newer save. */
  app.put(
    `${games}/:gameId/save`,
    { bodyLimit: SAVE_MAX_BYTES + BYTES_PER_KILOBYTE },
    (request) => {
      const body = z
        .strictObject({
          data: z.unknown(),
          base: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
        })
        .parse(request.body);
      return withRewards(request, (r) =>
        r.storeGameSave({ gameId: gameOf(request), ...body }),
      );
    },
  );
  /** The game asked for a problem: the meter stops while it is open. The
   * page names its tab and its place in the tab's order: the hold is that
   * page's (docs/rewards.md, "Problems inside a game"). A page from before
   * sends nothing. */
  app.post(`${games}/:gameId/problem`, (request) => {
    const body = z
      .strictObject({ tab: tab.tab.optional(), seq: tab.seq.optional() })
      .parse(request.body ?? {});
    const word =
      body.tab !== undefined && body.seq !== undefined
        ? { tab: body.tab, seq: body.seq }
        : undefined;
    return withRewards(request, (r) =>
      r.openGameProblem(gameOf(request), word),
    );
  });
  /** The problem is done: the meter runs again. */
  app.post(`${games}/:gameId/problem/end`, (request) => {
    empty.parse(request.body ?? {});
    return withRewards(request, (r) => r.closeGameProblem(gameOf(request)));
  });
}
