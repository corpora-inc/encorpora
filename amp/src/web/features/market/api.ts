import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { z } from "zod";
import type { AuthSession } from "../../auth";
import { request } from "../../lib/api";
import { keepaliveFetch } from "../../lib/keepalive";
import type { RequestOptions } from "../../lib/request-transport";
import { qk } from "../../lib/keys";
import { backToPracticeWords } from "../../../rewards/copy";

/**
 * A learner's time bank as every screen of the market reads it
 * (docs/rewards.md, "Endpoints"). The server decides every number: the
 * bank, the gate, each price and what a session has spent. The page only
 * checks in, saying where the learner is and whether they are there.
 */

/** What a refused rewards request means, and what to do next: the
 * server's codes. Never a verdict on the learner. They load with the
 * market, never with every screen (lib/api.ts). */
const messages: Readonly<Record<string, string>> = {
  "not-enough-time": "There isn’t enough time in your bank for that yet.",
  "session-needed": "The market closed. Open it again from practice.",
  "market-locked": "The market opens after a little more practice.",
  "market-closed": "The market is closed right now.",
  "daily-limit": "Today’s market time is used up. It opens again tomorrow.",
  "rewards-off": "Rewards are off right now. Practice is ready.",
  "game-not-found": "That game isn’t in the arcade.",
  "game-not-running": "That game closed. Open it again from the arcade.",
  "already-owned": "That one is already yours. Choose it to wear it.",
  "not-owned": "That one isn’t yours yet. Its tile shows how to get it.",
  "item-not-found": "That item has left the market. Choose another.",
  "slot-not-found": "That item has left the market. Choose another.",
};

/** `request`, with the market's own words for the market's codes. */
export async function rewardsRequest<T>(
  path: string,
  schema: z.ZodType<T>,
  options: RequestOptions,
): Promise<T> {
  // The words go with the request, so the failure is logged with them
  // too, never with a generic line about some other change.
  return request(path, schema, { ...options, messages });
}

export const rewardsPath = (learnerId: string) =>
  `/learners/${encodeURIComponent(learnerId)}/rewards`;

const endReason = z.enum([
  "saved",
  "lapsed",
  "bank",
  "daily-limit",
  "midnight",
  "rewards-off",
  "terms",
]);
export type EndReason = z.infer<typeof endReason>;

const sessionSchema = z.object({
  id: z.string(),
  activity: z.string(),
  active: z.boolean(),
  standing: z.enum(["running", "grace", "paused", "over"]),
  /** Bank seconds spent per second here. */
  rate: z.number().min(0),
  limitLeftSeconds: z.number().int().min(0).nullable(),
  ranOut: z.enum(["bank", "daily-limit"]).nullable(),
  graceSeconds: z.number().int().min(0).nullable(),
  checkInSeconds: z.number().int().positive(),
  /** A problem open over the game: the seconds from the server's answer it
   * still holds the meter stopped. Null: none open. */
  problemHoldSeconds: z.number().int().min(0).nullable(),
  /** When the tab that holds the session took it, by the server's clock
   * (ms). Each check-in carries the latest this page has seen. Absent or
   * null from a server that does not keep it. */
  heldSince: z.number().nullable().optional(),
});
export type MarketSession = z.infer<typeof sessionSchema>;

const displaySchema = z.object({
  unit: z.enum(["points", "minutes", "coins"]),
  pointsPerSecond: z.number().positive(),
});
export type Display = z.infer<typeof displaySchema>;

/** The words the page shows, as the learner's values choose them. */
const copySchema = z.object({ backToPractice: z.enum(backToPracticeWords) });
export type Copy = z.infer<typeof copySchema>;

const gateReason = z.enum(["market-closed", "daily-limit", "market-locked"]);
export type GateReason = z.infer<typeof gateReason>;
/** Whether a visit could start now, and if not, why (rewards/settings.ts,
 * `marketGateOf`). Open while a visit is open. */
const gateSchema = z.object({
  open: z.boolean(),
  reason: gateReason.nullable(),
});
/** A refusal that is the gate's answer, not a failure: the market is not
 * open now, for this reason. */
export const isGateReason = (code: unknown): code is GateReason =>
  gateReason.safeParse(code).success;

const rewardsStateSchema = z.discriminatedUnion("enabled", [
  z.object({ enabled: z.literal(false) }),
  z.object({
    enabled: z.literal(true),
    policy: z.string(),
    /** Whole seconds in the bank, less what an open session has spent. */
    balance: z.number().int().min(0),
    display: displaySchema,
    copy: copySchema,
    earn: z.object({
      basis: z.enum(["right-answers", "active-time"]),
      secondsPerRightAnswer: z.number(),
      secondsPerActiveMinute: z.number(),
    }),
    entrySeconds: z.number().int().min(0),
    market: gateSchema,
    session: sessionSchema.nullable(),
    ended: endReason.nullable(),
    today: z.object({
      spentSeconds: z.number().int().min(0),
      limitSeconds: z.number().int().nullable(),
    }),
    inventory: z.array(z.string()),
    equipped: z.record(z.string(), z.string()),
  }),
]);
export type RewardsState = z.infer<typeof rewardsStateSchema>;
export type RewardsOn = Extract<RewardsState, { enabled: true }>;

/** What a session request answers: the session (null once it closed), how
 * it ended if it just did, and the bank. */
export const sessionReply = z.object({
  session: sessionSchema.nullable(),
  ended: endReason.nullable(),
  balance: z.number().int().min(0),
  /** The gate after this answer. Absent from a server before it said so. */
  market: gateSchema.optional(),
});
export type SessionReply = z.infer<typeof sessionReply>;
/** A check-in's answer: `counted: false` when the word changed nothing. */
const checkInReply = sessionReply.extend({
  counted: z.boolean().optional(),
});

const catalogSchema = z.object({
  /** Each item's price in seconds under this learner's values. How an item
   * looks is the shared catalog's (src/rewards/catalog.ts), read by id. */
  items: z.array(
    z.object({
      id: z.string(),
      slot: z.string(),
      price: z.number().int().min(0),
      starter: z.boolean(),
    }),
  ),
  // The games the server meters come too; the arcade reads its own shelf
  // (features/games/api.ts).
});
export type RewardsCatalog = z.infer<typeof catalogSchema>;

export const rewardsKey = (session: AuthSession, learnerId: string) =>
  qk.account(session.accountId, "rewards", learnerId);

export const rewardsStateOptions = (session: AuthSession, learnerId: string) =>
  queryOptions({
    queryKey: rewardsKey(session, learnerId),
    queryFn: ({ signal }) =>
      rewardsRequest(rewardsPath(learnerId), rewardsStateSchema, {
        token: session.token,
        signal,
      }),
    staleTime: 0,
  });

export const rewardsCatalogOptions = (
  session: AuthSession,
  learnerId: string,
) =>
  queryOptions({
    queryKey: qk.account(session.accountId, "rewards", learnerId, "catalog"),
    queryFn: ({ signal }) =>
      rewardsRequest(`${rewardsPath(learnerId)}/catalog`, catalogSchema, {
        token: session.token,
        signal,
      }),
    staleTime: 60_000,
  });

/** Everything a rewards change shows: the state and the catalog. */
export const invalidateRewards = (
  client: QueryClient,
  session: AuthSession,
  learnerId: string,
) => client.invalidateQueries({ queryKey: rewardsKey(session, learnerId) });

/** A session's answer, written into the state every screen reads: one
 * cache, no copies. Rewards turned off under it: the state is read again,
 * and every screen says so. */
export function putSession(
  client: QueryClient,
  session: AuthSession,
  learnerId: string,
  reply: SessionReply,
) {
  if (reply.ended === "rewards-off") {
    void invalidateRewards(client, session, learnerId);
    return;
  }
  client.setQueryData(
    rewardsStateOptions(session, learnerId).queryKey,
    (before: RewardsState | undefined) =>
      before?.enabled ? { ...before, ...reply } : before,
  );
  // An older server's answer has no gate: a visit that closed leaves the
  // cached one stale (open, from when the visit began), so it is read
  // again.
  if (!reply.market && !reply.session)
    void invalidateRewards(client, session, learnerId);
}

/** The market refused to open (`market-locked`, `market-closed`,
 * `daily-limit`): the cached gate was stale. The server's answer goes in
 * the cache at once, so the badge says how things stand, then the state is
 * read again. It is no failure: nothing to show over practice. */
export function putGate(
  client: QueryClient,
  session: AuthSession,
  learnerId: string,
  reason: GateReason,
) {
  client.setQueryData(
    rewardsStateOptions(session, learnerId).queryKey,
    (before: RewardsState | undefined) =>
      before?.enabled ? { ...before, market: { open: false, reason } } : before,
  );
  void invalidateRewards(client, session, learnerId);
}

/** This tab, as the server tells tabs apart: an id for the page's life,
 * and a count that rises with each word, so an older word on its way
 * never counts after a newer one. */
const tab = crypto.randomUUID();
let said = 0;
/** This tab and the next place in its order: what the server needs to
 * tell a word from this page from an older one, or another tab's. */
export const tabWord = () => ({ tab, seq: ++said });
const word = tabWord;

/** A check-in's word (docs/rewards.md, "Check-ins"): where the learner is
 * and whether they are there, this tab's place in its order, and the
 * latest time this page saw the session taken by a tab (`since`, the
 * view's `heldSince`). A word from another page older than the last
 * takeover is a late request from a page that has gone on: the server
 * counts none. */
export type CheckInWord = {
  activity: string;
  active: boolean;
  tab: string;
  seq: number;
  since?: number;
};
/** A word, made now: its place in the tab's order is when it was said, not
 * when its request starts. */
export function checkInWord(
  input: { activity: string; active: boolean },
  since: number | null | undefined,
): CheckInWord {
  return { ...input, ...word(), ...(since == null ? {} : { since }) };
}
/** The latest time this page saw the session taken (the cached state's
 * `heldSince`), read as a word is made. */
export function heldSince(
  client: QueryClient,
  session: AuthSession,
  learnerId: string,
): number | null {
  const state = client.getQueryData(
    rewardsStateOptions(session, learnerId).queryKey,
  );
  return (state?.enabled && state.session?.heldSince) || null;
}

const post = <T>(
  session: AuthSession,
  learnerId: string,
  path: string,
  schema: z.ZodType<T>,
  body: unknown,
) =>
  rewardsRequest(`${rewardsPath(learnerId)}${path}`, schema, {
    token: session.token,
    method: "POST",
    body,
  });

/** Opens the market, or goes on with the session already open (another
 * tab, a refresh, a return within the resume window). */
export const startSession = (
  session: AuthSession,
  learnerId: string,
  activity: string,
) =>
  post(session, learnerId, "/session", sessionReply, {
    activity,
    ...word(),
  });

/** Where the learner is now, and whether they are there. A word that took
 * no effect because another page took the session after this page last
 * heard (`counted: false`, with a newer `heldSince`) is said again at once
 * with what the answer told, if the learner is here and this page has said
 * nothing since: coming back to an older tab takes the session back
 * without waiting for the next check-in. */
export async function checkIn(
  session: AuthSession,
  learnerId: string,
  spoken: CheckInWord,
): Promise<SessionReply> {
  const { counted, ...reply } = await post(
    session,
    learnerId,
    "/session/check-in",
    checkInReply,
    spoken,
  );
  const taken = reply.session?.heldSince;
  if (
    counted === false &&
    spoken.active &&
    spoken.tab === tab &&
    spoken.seq === said &&
    spoken.since !== undefined &&
    taken != null &&
    taken > spoken.since
  )
    return checkIn(
      session,
      learnerId,
      checkInWord({ activity: spoken.activity, active: true }, taken),
    );
  return reply;
}

/** The learner is not here (the page hidden, or a screen of the market
 * left): said with `keepalive`, so it is sent even as the page goes. Its
 * answer is not waited for; the next check-in, or the next screen's, says
 * how things stand. */
export function checkOut(
  session: AuthSession,
  learnerId: string,
  activity: string,
  since: number | null,
) {
  void keepaliveFetch(`/api/v1${rewardsPath(learnerId)}/session/check-in`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.token}`,
    },
    body: JSON.stringify(checkInWord({ activity, active: false }, since)),
  }).then(
    (response) => {
      if (!response.ok)
        console.error("A market check-out was refused", response.status);
    },
    (error: unknown) => console.error("A market check-out was not sent", error),
  );
}

/** The way back to practice ("Earn more"): the session ends now; nothing
 * more is spent. */
export const endSession = (session: AuthSession, learnerId: string) =>
  post(session, learnerId, "/session/end", sessionReply, {});

/** Buys an item. The server checks the session, the price and the bank; a
 * retry with the same request id is the same purchase. */
export const buyItem = (
  session: AuthSession,
  learnerId: string,
  input: { requestId: string; itemId: string },
) =>
  post(
    session,
    learnerId,
    "/purchases",
    z.object({
      itemId: z.string(),
      price: z.number().int(),
      balance: z.number().int(),
    }),
    input,
  );

/** Puts an item on in its slot, or (null) takes the slot's item off. */
export const equipItem = (
  session: AuthSession,
  learnerId: string,
  input: { slot: string; itemId: string | null },
) =>
  post(
    session,
    learnerId,
    "/equipped",
    z.object({ equipped: z.record(z.string(), z.string()) }),
    input,
  );
