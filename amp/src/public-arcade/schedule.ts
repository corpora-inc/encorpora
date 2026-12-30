import type { BarAskId, Way } from "./asks";

/**
 * When a day's free play asks and when it stops, in one table
 * (docs/public-arcade.md, "The ladder"). To change the ladder, change
 * `SCHEDULE` to another row, or a row's numbers; nothing else names them.
 *
 * Seconds are of play, in one browser on one day, all games together. Only
 * play counts: the game's own clock stops while it loads, is paused or no one
 * touches it.
 */
export type Schedule = {
  /** The line to the grown-up in the bar above a game; play goes on under
   * it. `rotate`: a new one every so many seconds, these ways in turn.
   * `stay`: one line that never changes, the first of these that is true here
   * (asks.ts `AskLine.earns`). */
  readonly line:
    | { readonly kind: "rotate"; readonly everySeconds: number; readonly ways: readonly Way[] }
    | { readonly kind: "stay"; readonly lines: readonly BarAskId[] };
  /** When the one ask that pauses play is due. It waits for the round being
   * played to end. */
  readonly pauseAtSeconds: number;
  /** When play stops for the day, whatever is open: the last screen. */
  readonly stopAtSeconds: number;
  /** What an open round gets past the stop, to end and save. A child's arcade
   * gives the same (rewards/variables.ts `round.graceSeconds`). */
  readonly lastRoundSeconds: number;
};

export const SCHEDULES = {
  /** A new line each minute. */
  eachMinute: {
    line: { kind: "rotate", everySeconds: 60, ways: ["account", "plans", "funds", "study"] },
    pauseAtSeconds: 300,
    stopAtSeconds: 600,
    lastRoundSeconds: 20,
  },
  /** One standing line, on what an account changes about playing. */
  quiet: {
    line: { kind: "stay", lines: ["account-earns", "account-next"] },
    pauseAtSeconds: 300,
    stopAtSeconds: 600,
    lastRoundSeconds: 20,
  },
} as const satisfies Record<string, Schedule>;

/** The one in use. */
export const SCHEDULE: Schedule = SCHEDULES.eachMinute;
