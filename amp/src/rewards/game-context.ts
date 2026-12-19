import { z } from "zod";

/** A game's id, as the games list writes it (rewards/games.ts). */
const GAME_ID = /^[a-z][a-z0-9-]{0,63}$/;

/**
 * Where a problem was answered when it was answered over a paused game
 * (docs/rewards.md, "A problem inside a game"): the game, and the game's own
 * session. An answer names it; the server keeps it only when the problem was
 * offered there (rewards/game-problems.ts).
 */
export const gameContextSchema = z.strictObject({
  kind: z.literal("game"),
  gameId: z.string().regex(GAME_ID),
  sessionId: z.uuid(),
});
