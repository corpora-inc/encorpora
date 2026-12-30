import { practiceMinutes } from "../../lib/practice-minutes";

/*
 * A learner's week in words, the same on every screen that shows one (a
 * family's Today, a child's page, a class's roster). Plain functions: no
 * space, no data fetching.
 */

const DAY = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const WEEKDAY = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: "UTC",
});
const DAY_MS = 86_400_000;
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** "Today", "Yesterday", or the day: when they last practiced. */
export function lastPracticed(day: string, today: string) {
  const ago = Math.round((at(today) - at(day)) / DAY_MS);
  if (ago <= 0) return "Today";
  if (ago === 1) return "Yesterday";
  return DAY.format(new Date(`${day}T12:00:00Z`));
}

/** The same, inside a sentence: "today", "yesterday", "Nov 3". */
export const lastPracticedOn = (day: string, today: string) =>
  lastPracticed(day, today).replace(/^(Today|Yesterday)$/, (word) =>
    word.toLowerCase(),
  );

/** A practiced learner's week with nothing in it yet: one quiet line, never
 * "None" (the same words on a family's Today and a child's page). */
export const QUIET_WEEK = "No practice yet this week";

/** The Monday of a plain calendar day, as the server counts a week
 * (schools/today.ts `weekStart`). */
const weekStart = (day: string) =>
  new Date(at(day) - ((new Date(at(day)).getUTCDay() + 6) % 7) * DAY_MS)
    .toISOString()
    .slice(0, 10);

/**
 * A week with nothing in it yet, in a sentence, with the day they last
 * practiced when that was before this week. A day inside it is left unsaid:
 * practice that was only opened (no answer, not a tenth of a minute) dates
 * the day and adds nothing to the week, and the line read "No practice yet
 * this week. Last practiced today."
 */
export function quietWeekWords(last: string, today: string) {
  return last >= weekStart(today)
    ? `${QUIET_WEEK}.`
    : `${QUIET_WEEK}. Last practiced ${lastPracticedOn(last, today)}.`;
}

/** A week's figure for a learner who has practiced before: minutes over
 * problems, or null for a week with nothing in it yet (QUIET_WEEK). */
export function weekFigure(minutes: number, problems: number) {
  const value = practiceMinutes(minutes, problems);
  if (!value) return null;
  return {
    value,
    label:
      minutes > 0 || problems > 0
        ? `${count(problems, "problem")} this week`
        : "this week",
  };
}

/** One interval of practice (a day, a week) as a chart draws it. */
export type Interval = { date: string; minutes: number; problems?: number };

/** A day's or a week's practice in words, the one way every family screen
 * says it (lib/practice-minutes.ts): "4 min · 9 problems", "<1 min · 14
 * problems", "1 min"; null when nothing was done. */
export function practiceTime(entry: Interval): string | null {
  const minutes = practiceMinutes(entry.minutes, entry.problems ?? 0);
  if (!minutes) return null;
  return entry.problems === undefined
    ? minutes
    : `${minutes} · ${entry.problems} ${entry.problems === 1 ? "problem" : "problems"}`;
}

/**
 * What a chart column offers about its interval, the one rule for every
 * practice-time chart (a child's page, a week): its detail on hover, on a
 * finger's press or slide along the chart, and on the arrow keys (TipZone
 * reads `data-tip`; the chart's row carries `tipRow`, and is the one focus
 * stop and the one target: a day's column is 13 px wide on a narrow phone).
 * An interval still ahead (a day after today) has happened to no one yet:
 * it keeps its place in the row but has no detail and no tip.
 */
export function intervalDetail(text: string, ahead = false) {
  return ahead
    ? ({ "aria-hidden": true, "data-ahead": "" } as const)
    : ({
        // An image with a name: a bare box may not carry one (WCAG 4.1.2).
        role: "img",
        "aria-label": text,
        "data-tip": text,
      } as const);
}

/** Right answers as a whole percent of the problems answered; null before
 * any. */
export function percentRight(correct: number, problems: number) {
  if (problems <= 0) return null;
  return Math.round((100 * Math.min(correct, problems)) / problems);
}

/** One day of a week as a strip draws it. */
export type WeekDay = {
  day: string;
  minutes: number;
  problems: number;
  /** After today: it keeps its place, with nothing to say yet. */
  ahead: boolean;
  today: boolean;
};

const shift = (day: string, offset: number) =>
  new Date(at(day) + offset * DAY_MS).toISOString().slice(0, 10);

/** The seven days of the week that starts `from` (a Monday), each with its
 * figures from `daily` (days missing from it are quiet). */
export function weekDays(
  from: string,
  today: string,
  daily: readonly { day: string; minutes: number; problems: number }[],
): WeekDay[] {
  const byDay = new Map(daily.map((entry) => [entry.day, entry]));
  return Array.from({ length: 7 }, (_, index) => {
    const day = shift(from, index);
    const entry = byDay.get(day);
    return {
      day,
      minutes: entry?.minutes ?? 0,
      problems: entry?.problems ?? 0,
      ahead: day > today,
      today: day === today,
    };
  });
}

/** Whether a day or a week had any practice: any time at all, or any answer
 * (a few quick ones round to 0 minutes). */
export const practiced = (day: { minutes: number; problems?: number }) =>
  day.minutes > 0 || (day.problems ?? 0) > 0;

/** "Mon", "Tue"… for a day. */
export const weekdayName = (day: string) =>
  WEEKDAY.format(new Date(`${day}T12:00:00Z`));

/** The days practiced, in words for a screen reader: "Practiced 3 days this
 * week: Mon, Tue, Fri". */
export function daysInWords(days: readonly WeekDay[]) {
  const on = days.filter(practiced);
  if (!on.length) return QUIET_WEEK;
  return `Practiced ${count(on.length, "day")} this week: ${on
    .map((day) => weekdayName(day.day))
    .join(", ")}`;
}
