import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import type { Json } from "../../../arcade-kit/contract";
import type { AuthSession } from "../../auth";
import { keepaliveFetch } from "../../lib/keepalive";
import { qk } from "../../lib/keys";
import { requestFetch } from "../../lib/request-transport";
import {
  rewardsPath,
  rewardsRequest,
  sessionReply,
  tabWord,
} from "../market/api";

/**
 * The arcade's games as AMP's server hands them over (docs/rewards.md,
 * "Games"): the shelf, one game with what the learner owns in it, and the
 * calls a game's session makes. The server prices, pays and records every
 * one of them from the game's manifest; the page only passes them on.
 */

const gamesPath = (learnerId: string) => `${rewardsPath(learnerId)}/games`;
const gamePath = (learnerId: string, gameId: string) =>
  `${gamesPath(learnerId)}/${encodeURIComponent(gameId)}`;

const orientation = z.enum(["any", "landscape", "portrait"]);
export type Orientation = z.infer<typeof orientation>;

const shelfSchema = z.object({
  games: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      pitch: z.string(),
      /** The card's picture, from the game's own files. */
      image: z.string(),
      orientation,
      kind: z.enum(["math", "fun"]),
      rate: z.number().min(0),
    }),
  ),
});
export type ShelfCard = z.infer<typeof shelfSchema>["games"][number];

const problemsSchema = z.object({
  enabled: z.boolean(),
  /** Problems the game may still ask for in this visit. */
  cap: z.number().int().min(0),
  open: z.boolean(),
});

const gameSchema = z.object({
  id: z.string(),
  /** The manifest as the server validated it at start: the kit's session
   * reads it as `GameManifest` (features/games/host.ts). */
  manifest: z
    .object({ id: z.string(), title: z.string(), orientation })
    .passthrough(),
  /** The game's `index.html`, served by AMP under the game's policy. */
  entry: z.string(),
  rate: z.number().min(0),
  graceSeconds: z.number().int().min(0),
  /** Seconds with no input before the page asks "Still playing?"; the
   * game's manifest may ask for longer. Absent from an older server: the
   * page never asks. */
  idleSeconds: z.number().int().min(1).optional(),
  owned: z.array(z.string()),
  problems: problemsSchema,
});
export type ShelvedGame = z.infer<typeof gameSchema>;

export const arcadeShelfOptions = (session: AuthSession, learnerId: string) =>
  queryOptions({
    queryKey: qk.account(session.accountId, "rewards", learnerId, "arcade"),
    queryFn: ({ signal }) =>
      rewardsRequest(gamesPath(learnerId), shelfSchema, {
        token: session.token,
        signal,
      }),
    staleTime: 60_000,
  });

export const shelvedGameOptions = (
  session: AuthSession,
  learnerId: string,
  gameId: string,
) =>
  queryOptions({
    queryKey: qk.account(
      session.accountId,
      "rewards",
      learnerId,
      "arcade",
      gameId,
    ),
    queryFn: ({ signal }) =>
      rewardsRequest(gamePath(learnerId, gameId), gameSchema, {
        token: session.token,
        signal,
      }),
    // A game's page reads it fresh: what is owned may have changed on
    // another device.
    staleTime: 0,
  });

const call = <T>(
  session: AuthSession,
  learnerId: string,
  gameId: string,
  path: string,
  schema: z.ZodType<T>,
  method: "GET" | "POST" | "PUT",
  body?: unknown,
) =>
  rewardsRequest(`${gamePath(learnerId, gameId)}${path}`, schema, {
    token: session.token,
    method,
    ...(body === undefined ? {} : { body }),
  });

const spendReply = z.union([
  z.object({
    ok: z.literal(true),
    balance: z.number().int().min(0),
    owned: z.array(z.string()),
  }),
  z.object({
    ok: z.literal(false),
    code: z.enum(["insufficient", "unavailable"]),
  }),
]);
const awardReply = z.union([
  z.object({
    ok: z.literal(true),
    seconds: z.number().int().min(0),
    balance: z.number().int().min(0),
  }),
  z.object({ ok: z.literal(false), code: z.enum(["repeat", "capped"]) }),
]);
// A save's data arrived as JSON, so it is JSON; it only has to be there.
// (zod's own JSON schema would put its code in the shared chunk every page
// loads first.)
const save = z.object({
  data: z.custom<Json>((value) => value !== undefined),
  revision: z.number().int().min(1),
});
const loadReply = z.object({ save: save.nullable() });
const storeReply = z.union([
  z.object({ ok: z.literal(true), revision: z.number().int().min(1) }),
  z.object({ ok: z.literal(false), code: z.literal("stale"), save }),
  z.object({ ok: z.literal(false), code: z.literal("too-large") }),
]);
const openReply = z.union([
  z.object({
    ok: z.literal(true),
    sessionId: z.uuid(),
    problems: problemsSchema,
    view: sessionReply,
  }),
  z.object({ ok: z.literal(false), code: z.literal("unavailable") }),
]);
const closeReply = z.object({
  secondsAdded: z.number().int().min(0),
  balance: z.number().int().min(0),
  problems: problemsSchema,
  view: sessionReply,
});

/** The server's side of one game's session, for features/games/host.ts. */
export const gameCalls = (
  session: AuthSession,
  learnerId: string,
  gameId: string,
) => ({
  /** Buys a declared sku; a retry with the same request id is the same
   * purchase. */
  spend: (input: { requestId: string; sku: string }) =>
    call(session, learnerId, gameId, "/spend", spendReply, "POST", input),
  /** Pays a declared award, under its repeat rule and the day's cap. */
  award: (award: string) =>
    call(session, learnerId, gameId, "/award", awardReply, "POST", { award }),
  loadSave: () => call(session, learnerId, gameId, "/save", loadReply, "GET"),
  storeSave: (input: { data: unknown; base: number }) =>
    call(session, learnerId, gameId, "/save", storeReply, "PUT", input),
  /** The same store, sent so that it reaches the server as the page goes
   * (`keepalive`): the save a page sends as it hides, pauses or closes. A
   * browser that refuses it sends an ordinary request. */
  storeSaveAtLeave: async (input: { data: unknown; base: number }) => {
    const init = {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify(input),
    };
    const url = `/api/v1${gamePath(learnerId, gameId)}/save`;
    const response = await keepaliveFetch(url, init).catch((error: unknown) => {
      console.warn("A save sent to outlive the page was refused", error);
      return requestFetch(url, init);
    });
    if (!response.ok)
      throw new Error(`The server refused a save: ${response.status}`);
    return storeReply.parse(await response.json());
  },
  /** The game asked for a problem: the meter stops while it is open. */
  // The problem is this tab's: the server holds the meter only for the
  // page that asked, and the word's place in its order passes any check-in
  // made before the ask.
  openProblem: () =>
    call(session, learnerId, gameId, "/problem", openReply, "POST", tabWord()),
  closeProblem: () =>
    call(session, learnerId, gameId, "/problem/end", closeReply, "POST", {}),
});
export type GameCalls = ReturnType<typeof gameCalls>;
