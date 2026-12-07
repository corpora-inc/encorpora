/**
 * The arcade's clocks, read from the server (docs/rewards.md, "Games").
 *
 * The server owns every clock: a visit and a game each end at a time it set.
 * It answers with whole seconds left (rounded up), and the screen counts down
 * from the moment that answer arrived. That count can only run late, never
 * early: the answer is already a little old when it lands, and the server
 * rounds up. So when the count reaches zero the server's clock has too, and
 * the screen can stop the game at once. Each screen still asks again every
 * few seconds and on focus, and the newest answer always wins.
 *
 * Nothing here decides a balance, a price or how long anything lasts.
 */

/** When a server clock reading runs out, on this device's clock (ms). */
export function deadlineOf(remainingSeconds: number, readAt: number): number {
  return readAt + Math.max(0, remainingSeconds) * 1000;
}

/** Whole seconds left before `deadline`, never below zero. */
export function secondsLeft(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

/** `9:05`, `0:42`, `1:00:00`: a countdown that keeps its width per unit. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}`
    : `${minutes}:${rest}`;
}

/** The same time in words, for a screen reader: said by the minute, then
 * by the second in the last minute. */
export function spokenClock(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  if (whole === 0) return "No time left";
  if (whole < 60)
    return `${whole} ${whole === 1 ? "second" : "seconds"} left`;
  const minutes = Math.ceil(whole / 60);
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"} left`;
}

/** Seconds kept back when choosing minutes, for the time a purchase takes to
 * reach the server: a choice that fits now still fits when it lands. */
export const PURCHASE_MARGIN_SECONDS = 5;

/** What stops a learner buying more minutes, if anything. */
export type PlayLimit = "points" | "visit" | "today";

/**
 * How many whole minutes of a game the learner can buy right now, and which
 * limit binds when it is none: the points they have, the time left in the
 * visit, and the day's cap. The server checks each again; this only keeps
 * the screen from offering a choice the server would refuse.
 */
export function playableMinutes(input: {
  balance: number;
  pointsPerMinute: number;
  visitSeconds: number;
  minutesToday: number;
  capMinutes: number;
}): { max: number; limit: PlayLimit | null } {
  const byPoints =
    input.pointsPerMinute > 0
      ? Math.floor(Math.max(0, input.balance) / input.pointsPerMinute)
      : Number.POSITIVE_INFINITY;
  const byVisit = Math.floor(
    Math.max(0, input.visitSeconds - PURCHASE_MARGIN_SECONDS) / 60,
  );
  const byToday = Math.max(0, input.capMinutes - input.minutesToday);
  const max = Math.max(0, Math.min(byPoints, byVisit, byToday, 240));
  if (max >= 1) return { max, limit: null };
  // The limit a learner can do something about comes first: today's cap
  // and the visit end on their own; points come from practice.
  const limit: PlayLimit =
    byToday < 1 ? "today" : byVisit < 1 ? "visit" : "points";
  return { max: 0, limit };
}

/** Where a game in play stands: still running (with its deadline), or over. */
export type GameClock =
  | { state: "running"; deadline: number }
  | { state: "over" };

/**
 * A game's clock from the server's latest reading: running while the server
 * says this game runs with time left, and over otherwise (its time ran out,
 * it was ended, or another game is the one running).
 */
export function gameClock(
  reading: {
    game: { gameId: string; remainingSeconds: number } | null;
    readAt: number;
  },
  gameId: string,
  now: number,
): GameClock {
  const game = reading.game;
  if (!game || game.gameId !== gameId) return { state: "over" };
  const deadline = deadlineOf(game.remainingSeconds, reading.readAt);
  return secondsLeft(deadline, now) > 0
    ? { state: "running", deadline }
    : { state: "over" };
}
