import { gameRate, meteredGame } from "./games.js";
import { MS_PER_SECOND, type RewardValues } from "./variables.js";

/**
 * The market's meter (docs/rewards.md, "The meter"), as pure functions the
 * store applies under the learner's lock. No clock and no database here:
 * every time is the server's, passed in as milliseconds.
 *
 * The page checks in every `session.checkInSeconds` with what it is doing
 * and whether the learner is there. The time since the last check-in is
 * charged at the rate of what the page said then: the hub's, the studio's or
 * the game's. The server cannot see the screen, so it bounds what a word
 * can buy instead of trusting it:
 *
 * - A gap between check-ins is charged in full at the last word, up to
 *   `session.resumeSeconds`, where the session is over. Past
 *   `session.lapseSeconds` the session is "paused" (the bar's count stops),
 *   but the gap is charged all the same when the page returns or the
 *   session closes.
 * - "Away" in the hub or the studio is free. Away in a game is free only
 *   for `games.awaySecondsPerDay` in the learner's day; past it, an open
 *   game's away time is charged at the game's rate (and counted as time in
 *   the game). It never keeps the session alive: a session is over once
 *   `session.resumeSeconds` pass with no word that the learner is there
 *   (`lastActiveAt`).
 * - A problem a game asked for holds the meter stopped for at most
 *   `games.problemMaxSeconds`, and for at most
 *   `games.problemHoldSecondsPerDay` across the day. Its time is the
 *   learner's, not the game's.
 *
 * The charge never passes the bank or the day's limit, and keeps its
 * fraction; what is shown and written is rounded down, in the child's
 * favor.
 */

/** Where a learner is in the market, as the page says. */
export type Activity =
  | "hub"
  | "studio"
  | `game:${string}`
  /** Reserved: a film has no rate yet and is refused. */
  | `film:${string}`;
const ACTIVITY = /^(hub|studio|(game|film):[a-z][a-z0-9-]{0,63})$/;
export const isActivity = (value: string): value is Activity =>
  ACTIVITY.test(value);

/** The rate an activity spends banked seconds at, per second; undefined
 * where the server meters no such place (an unlisted game, a film). */
export function rateOf(
  activity: string,
  values: RewardValues,
): number | undefined {
  if (activity === "hub") return values["burn.hub"];
  if (activity === "studio") return values["burn.studio"];
  if (activity.startsWith("game:")) {
    const game = meteredGame(activity.slice("game:".length));
    if (game) return gameRate(game, values);
  }
  return undefined;
}
export const isGame = (activity: string) => activity.startsWith("game:");

export type MeterSession = {
  activity: string;
  active: boolean;
  /** Seconds charged, with the fraction. */
  charged: number;
  activeSeconds: number;
  gameSeconds: number;
  lastSeenAt: number;
  /** The last moment the learner was there: a word that said so, or the
   * end of the time charged at their place's rate. */
  lastActiveAt: number;
  ranOutAt: number | null;
  ranOut: "bank" | "daily-limit" | null;
  /** A game asked for a problem and the learner is working it: the meter
   * stops from here (`holdEndsAt`). Opening and closing one charge the
   * session to that moment first, so this is never later than
   * `lastSeenAt`. Absent or null: no problem open. */
  problemOpenedAt?: number | null;
  /** Seconds a problem held the meter stopped in this session. */
  heldSeconds?: number;
  /** Seconds away in a game this session that cost nothing. */
  awaySeconds?: number;
};

/** What the learner's other sessions of the day used: the seconds they
 * charged, the seconds problems held their meter, and their free away
 * time in games. */
export type DayUse = {
  spentToday: number;
  heldToday?: number;
  awayToday?: number;
};

/** Seconds of the day's held allowance left for this session. */
const holdLeft = (
  session: MeterSession,
  values: RewardValues,
  heldToday: number,
) =>
  Math.max(
    0,
    values["games.problemHoldSecondsPerDay"] -
      heldToday -
      (session.heldSeconds ?? 0),
  );

/** When the open problem stops holding the meter: `games.problemMaxSeconds`
 * after it opened, or sooner when the day's held allowance runs out. Null
 * with no problem open, or out of a game. */
export function holdEndsAt(
  session: MeterSession,
  values: RewardValues,
  heldToday = 0,
): number | null {
  if (session.problemOpenedAt == null || !isGame(session.activity)) return null;
  return Math.min(
    session.problemOpenedAt + values["games.problemMaxSeconds"] * MS_PER_SECOND,
    session.lastSeenAt + holdLeft(session, values, heldToday) * MS_PER_SECOND,
  );
}

/** Seconds of [`lastSeenAt`, `until`] a problem open in a game holds the
 * meter stopped (`holdEndsAt`). */
export function problemSeconds(
  session: MeterSession,
  until: number,
  values: RewardValues,
  heldToday = 0,
): number {
  const ends = holdEndsAt(session, values, heldToday);
  if (ends === null) return 0;
  return (
    Math.max(0, Math.min(until, ends) - session.lastSeenAt) / MS_PER_SECOND
  );
}

/** How a session stands at `now`, before anything is charged. */
export type Standing =
  /** Checked in within the lapse window: charging. */
  | "running"
  /** Gone past the lapse window but within resuming: nothing charged for
   * the gap, and a check-in goes on with it. */
  | "paused"
  /** Out of time in a game, within the round's grace. */
  | "grace"
  /** Over: gone past resuming, with no word or with no word that the
   * learner is there, or out of time (and grace). */
  | "over";
export function standingOf(
  session: MeterSession,
  now: number,
  values: RewardValues,
): Standing {
  const gap = (now - session.lastSeenAt) / MS_PER_SECOND;
  if (session.ranOutAt !== null) {
    const grace = isGame(session.activity) ? values["round.graceSeconds"] : 0;
    return now < session.ranOutAt + grace * MS_PER_SECOND ? "grace" : "over";
  }
  if (gap > values["session.resumeSeconds"]) return "over";
  const away = (now - session.lastActiveAt) / MS_PER_SECOND;
  if (away > values["session.resumeSeconds"]) return "over";
  if (gap > values["session.lapseSeconds"]) return "paused";
  return "running";
}

/** When a session that is over ended: the last moment the learner was
 * there when it lapsed, when time ran out (after the round's grace, in a
 * game). */
export function endOf(session: MeterSession, values: RewardValues): number {
  if (session.ranOutAt === null) return session.lastActiveAt;
  const grace = isGame(session.activity) ? values["round.graceSeconds"] : 0;
  return session.ranOutAt + grace * MS_PER_SECOND;
}

/**
 * Charges a session from its last check-in to `until`, at the rate of its
 * activity then, within the bank (`ledger`: the ledger's sum, which already
 * counts what was bought during the session) and the day's limit
 * (`spentToday`: what the learner's other sessions of the day charged).
 * In order through the span: a problem's hold (free, within the day's
 * allowance), then, away in a game, the day's free away time, then the rest
 * at the activity's rate. Marks when and why time ran out, if it did.
 * Returns the session after.
 */
export function charge(
  session: MeterSession,
  until: number,
  input: DayUse & {
    values: RewardValues;
    ledger: number;
  },
): MeterSession {
  const { values } = input;
  const elapsed = Math.max(0, (until - session.lastSeenAt) / MS_PER_SECOND);
  const game = isGame(session.activity);
  // A problem's time comes first in the span and costs nothing; it is the
  // learner's, not the game's.
  const held = Math.min(
    elapsed,
    problemSeconds(session, until, values, input.heldToday ?? 0),
  );
  const rest = elapsed - held;
  const awayLeft = Math.max(
    0,
    values["games.awaySecondsPerDay"] -
      (input.awayToday ?? 0) -
      (session.awaySeconds ?? 0),
  );
  const awayFree = !session.active && game ? Math.min(rest, awayLeft) : 0;
  // What is charged: play while the learner is here; away in a game past
  // the day's free away time; nothing away anywhere else.
  const played = session.active ? rest : game ? rest - awayFree : 0;
  const rate = rateOf(session.activity, values) ?? 0;
  const limit = values["limit.dailySeconds"];
  const bankRoom = Math.max(0, input.ledger - session.charged);
  const limitRoom =
    limit === null
      ? Number.POSITIVE_INFINITY
      : Math.max(0, limit - input.spentToday - session.charged);
  const room = Math.min(bankRoom, limitRoom);
  const wanted = played * rate;
  const next: MeterSession = {
    ...session,
    lastSeenAt: Math.max(session.lastSeenAt, until),
    lastActiveAt: session.active
      ? Math.max(session.lastActiveAt, until)
      : session.lastActiveAt,
    activeSeconds: session.activeSeconds + (session.active ? elapsed : 0),
    gameSeconds: session.gameSeconds + (game ? played : 0),
    heldSeconds: (session.heldSeconds ?? 0) + held,
    awaySeconds: (session.awaySeconds ?? 0) + awayFree,
  };
  if (session.ranOutAt !== null || wanted <= 0) return next;
  if (wanted < room) return { ...next, charged: session.charged + wanted };
  // Out of time: charged to the edge, at the moment it was reached.
  return {
    ...next,
    charged: session.charged + room,
    ranOutAt:
      session.lastSeenAt + (held + awayFree + room / rate) * MS_PER_SECOND,
    ranOut: bankRoom <= limitRoom ? "bank" : "daily-limit",
  };
}

/** Whole seconds charged: what the ledger is written and the bank shows,
 * rounded down, in the child's favor. */
export const chargedSeconds = (session: Pick<MeterSession, "charged">) =>
  Math.floor(session.charged);
