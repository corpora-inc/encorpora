/**
 * How long anyone may play the web's games before a free account
 * (docs/public-arcade.md, "The free amount"): seconds of play in one
 * browser on one day, all games together. Only play counts: the game's own
 * clock stops while it loads, is paused or no one touches it.
 *
 * Ten minutes: longer than the longest game's own round (eight minutes, an
 * idle builder's visit), so a visitor finishes at least one round of
 * anything before being asked, and room for several rounds of the rest
 * (45 seconds to four minutes). tests/public-arcade.test.ts holds it above
 * every public game's `roundSeconds`.
 */
export const FREE_PLAY_SECONDS = 600;

/** What this browser has played today. */
export type FreePlay = { readonly day: string; readonly used: number };

/** A day as the browser's own calendar has it: `2026-12-21`. */
export const localDay = (at: Date): string =>
  [
    at.getFullYear(),
    String(at.getMonth() + 1).padStart(2, "0"),
    String(at.getDate()).padStart(2, "0"),
  ].join("-");

/** What was kept, read for `day`: another day's, or anything that is not a
 * record, is a day not played yet. */
export function freePlayOn(day: string, kept: unknown): FreePlay {
  const { day: on, used } = (kept ?? {}) as Partial<FreePlay>;
  return on === day &&
    typeof used === "number" &&
    Number.isFinite(used) &&
    used > 0
    ? { day, used: Math.min(used, FREE_PLAY_SECONDS) }
    : { day, used: 0 };
}

export const freeSecondsLeft = (play: FreePlay): number =>
  Math.max(0, FREE_PLAY_SECONDS - play.used);

/** "10 minutes": the free amount, in words the pages use. */
export const freePlayWords = `${Math.round(FREE_PLAY_SECONDS / 60)} minutes`;
