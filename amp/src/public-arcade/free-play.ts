import { SCHEDULE } from "./schedule";

/** How long anyone may play the web's games in a day with no account
 * (schedule.ts). */
export const FREE_PLAY_SECONDS = SCHEDULE.stopAtSeconds;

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
