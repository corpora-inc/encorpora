import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { z } from "zod";
import type { AuthSession } from "../../auth";
import { request } from "../../lib/api";
import { qk } from "../../lib/keys";

/**
 * A learner's rewards as the arcade reads them (docs/rewards.md,
 * "Endpoints"). The server decides every number here: the balance, the
 * gate, prices and every clock. Times arrive as seconds left by the server's
 * clock; the screen counts down from when the answer arrived
 * (`src/games/clock.ts`) and asks again rather than trusting its own count.
 */

/** What a refused rewards request means, and what to do next: the server's
 * codes (docs/rewards.md, "Endpoints"). Never a verdict on the learner.
 * They load with the arcade, not with every screen (lib/api.ts). */
export const rewardsMessages: Readonly<Record<string, string>> = {
  "not-enough-points":
    "There aren’t enough points for that. Choose fewer minutes.",
  "visit-too-short":
    "There isn’t that much time left in this visit. Choose fewer minutes.",
  "daily-cap": "That’s more than today’s play time. Choose fewer minutes.",
  "visit-needed": "This market visit has ended. Practice opens the next one.",
  "game-running": "A game is already running. Return to it, or end it first.",
  "market-locked": "The market opens after a little more practice.",
  "market-closed": "The market is closed right now.",
};

const rewardsPath = (learnerId: string) =>
  `/learners/${encodeURIComponent(learnerId)}/rewards`;

const visitSchema = z.object({
  id: z.string(),
  startedAt: z.string(),
  endsAt: z.string(),
  remainingSeconds: z.number().int().min(0),
});
const gameSchema = z.object({
  id: z.string(),
  gameId: z.string(),
  minutes: z.number().int(),
  startedAt: z.string(),
  endsAt: z.string(),
  remainingSeconds: z.number().int().min(0),
});
export type Visit = z.infer<typeof visitSchema>;
export type GameSession = z.infer<typeof gameSchema>;

const gateReason = z.enum(["market-off", "market-closed", "market-locked"]);
export type GateReason = z.infer<typeof gateReason>;

const rewardsStateSchema = z.discriminatedUnion("enabled", [
  z.object({ enabled: z.literal(false) }),
  z.object({
    enabled: z.literal(true),
    balance: z.number().int(),
    earnedSinceVisit: z.number().int(),
    entryThreshold: z.number().int(),
    market: z.object({ open: z.boolean(), reason: gateReason.nullable() }),
    visit: visitSchema.nullable(),
    game: gameSchema.nullable(),
    play: z.object({
      minutesToday: z.number().int(),
      capMinutes: z.number().int(),
    }),
  }),
]);
export type RewardsState = z.infer<typeof rewardsStateSchema>;
export type RewardsOn = Extract<RewardsState, { enabled: true }>;

const catalogSchema = z.object({
  games: z.array(
    z.object({ id: z.string(), pointsPerMinute: z.number().int().min(0) }),
  ),
});
export type RewardsCatalog = z.infer<typeof catalogSchema>;

const clockSchema = z.object({
  visit: visitSchema.nullable(),
  game: gameSchema.nullable(),
});
export type Clock = z.infer<typeof clockSchema>;

export const rewardsKey = (session: AuthSession, learnerId: string) =>
  qk.account(session.accountId, "rewards", learnerId);

export const rewardsStateOptions = (session: AuthSession, learnerId: string) =>
  queryOptions({
    queryKey: rewardsKey(session, learnerId),
    queryFn: ({ signal }) =>
      request(rewardsPath(learnerId), rewardsStateSchema, {
        token: session.token,
        messages: rewardsMessages,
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
      request(`${rewardsPath(learnerId)}/catalog`, catalogSchema, {
        token: session.token,
        messages: rewardsMessages,
        signal,
      }),
    staleTime: 60_000,
  });

/** How often an open screen asks the server's clock again. */
export const CLOCK_RESYNC_MS = 15_000;

/** The visit and the game, with seconds left by the server's clock. */
export const clockOptions = (session: AuthSession, learnerId: string) =>
  queryOptions({
    queryKey: qk.account(session.accountId, "rewards", learnerId, "visit"),
    queryFn: ({ signal }) =>
      request(`${rewardsPath(learnerId)}/visit`, clockSchema, {
        token: session.token,
        messages: rewardsMessages,
        signal,
      }),
    staleTime: 0,
    refetchInterval: CLOCK_RESYNC_MS,
    refetchOnWindowFocus: "always",
  });

/** Everything a rewards change shows: the state, the clock, the catalog. */
export const invalidateRewards = (
  client: QueryClient,
  session: AuthSession,
  learnerId: string,
) => client.invalidateQueries({ queryKey: rewardsKey(session, learnerId) });

export function startVisit(session: AuthSession, learnerId: string) {
  return request(
    `${rewardsPath(learnerId)}/visit`,
    z.object({ visit: visitSchema }),
    {
      token: session.token,
      method: "POST",
      body: {},
      messages: rewardsMessages,
    },
  );
}

export function startGame(
  session: AuthSession,
  learnerId: string,
  input: { requestId: string; gameId: string; minutes: number },
) {
  return request(
    `${rewardsPath(learnerId)}/games`,
    z.object({ game: gameSchema, balance: z.number().int() }),
    {
      token: session.token,
      method: "POST",
      body: input,
      messages: rewardsMessages,
    },
  );
}

export function endGame(session: AuthSession, learnerId: string) {
  return request(
    `${rewardsPath(learnerId)}/games/end`,
    z.object({ game: z.null() }),
    {
      token: session.token,
      method: "POST",
      body: {},
      messages: rewardsMessages,
    },
  );
}
