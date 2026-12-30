/**
 * Streak integrity: the streak is computed from actual study days, and any
 * missed day covered by grace is named in the output. A repair the learner
 * cannot see is a lie; this module cannot produce one.
 */
import type { MotivationPolicyConfig } from "./policy.js";

const DAY_MS = 86_400_000;

export interface StreakResult {
  /** Consecutive days ending today (or on the last study day when today
   * is covered by grace). */
  length: number;
  /** Every missed day the streak absorbed, ISO dates, oldest first. */
  graceUsed: string[];
  /** The missed day that ended the streak, when one did. */
  brokeOn?: string;
}

const toUtcMs = (isoDate: string): number => {
  // Full dates only: Date.parse would quietly read "2026-12" as Dec 1.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    throw new Error(`not an ISO date: "${isoDate}"`);
  }
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(ms)) throw new Error(`not an ISO date: "${isoDate}"`);
  return ms;
};

const toIso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Calendar month key, for the per-month grace allowance. */
const monthOf = (ms: number): string => toIso(ms).slice(0, 7);

/**
 * Walk back from `today`. A studied day extends the streak; a missed day
 * consumes one grace day from its calendar month's allowance and is named;
 * when the allowance is spent, the streak ends there.
 */
export function computeStreak(
  studyDays: readonly string[],
  policy: MotivationPolicyConfig,
  today: string,
): StreakResult {
  const studied = new Set(studyDays.map((d) => toUtcMs(d)));
  const graceLeft = new Map<string, number>();
  const graceUsed: string[] = [];
  let length = 0;
  let dayMs = toUtcMs(today);

  for (;;) {
    if (studied.has(dayMs)) {
      length += 1;
    } else if (length === 0 && dayMs === toUtcMs(today)) {
      // Today simply has not happened yet; look at yesterday without
      // charging grace for it.
    } else {
      const month = monthOf(dayMs);
      const left = graceLeft.get(month) ?? policy.graceDaysPerMonth;
      if (left <= 0) {
        return length > 0
          ? { length, graceUsed: graceUsed.reverse(), brokeOn: toIso(dayMs) }
          : { length: 0, graceUsed: [] };
      }
      graceLeft.set(month, left - 1);
      graceUsed.push(toIso(dayMs));
    }
    dayMs -= DAY_MS;
    if (studied.size === 0 || dayMs < Math.min(...studied)) {
      return { length, graceUsed: graceUsed.reverse() };
    }
  }
}
