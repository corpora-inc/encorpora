/**
 * Practice time, defined once.
 *
 * Practice time is the time a learner is actively working math:
 *
 * - A problem is on screen, or the help that belongs to it: its hint, its
 *   worked example, its lesson, its video (`PRACTICE_SURFACES`).
 * - The page is in front: visible and focused.
 * - The learner is there. A touch, a key or a scroll counts the minute after
 *   it (`TOUCH_COUNTS_MS`). A learner who thinks longer with a problem on
 *   screen and then goes on with the work, within `THINKING_MS` of the touch
 *   before, was working the whole time: the quiet stretch between the two
 *   touches counts too.
 *
 * Nothing else is practice time:
 *
 * - Not the arcade's games, the market, the avatar studio, Pathways,
 *   workbooks' lists, settings, reports or any other screen.
 * - Not a hidden tab, a window behind another, or a sleeping device.
 * - Not a learner who walked away: with no touch after it, time stops a
 *   minute after the last one, and a quiet stretch longer than
 *   `THINKING_MS` counts for that one minute only.
 * - Not the same minute twice: a learner's sign-ins share one clock, and no
 *   heartbeat is credited more than the wall time since the last
 *   (`schools/evidence.ts`).
 *
 * The page labels each stretch of active time with what was on screen
 * (`web/lib/student-activity.ts`) and the server stores every label by day
 * (`amp_active_days`). Time on the other screens is kept, as time in the app
 * (the research export gives each surface its own column); it is never shown
 * or paid as practice. Everything that shows, mails, grades, pays or rolls
 * up practice time reads it through `practiceSurfaceSql`, and the weekly
 * rollup's trigger holds the same list (migration 0202;
 * `tests/practice-time.integration.ts` checks the two agree).
 */

/** Every label the page gives a stretch of active time. */
export const ACTIVITY_SURFACES = [
  "practice",
  "lesson",
  "feedback",
  "map",
  "other",
  // Help showing over the route: its time is its own (migration 0111).
  "hint",
  "video",
  "example",
] as const;
export type ActivitySurface = (typeof ACTIVITY_SURFACES)[number];

/** The labels that are practice: a problem, what follows its answer, and its
 * help. `map` (Pathways) and `other` (games, the market, the studio and every
 * other screen) are not. */
export const PRACTICE_SURFACES = [
  "practice",
  "feedback",
  "hint",
  "example",
  "lesson",
  "video",
] as const satisfies readonly ActivitySurface[];

export const isPracticeSurface = (surface: string): boolean =>
  (PRACTICE_SURFACES as readonly string[]).includes(surface);

/** SQL: whether a row of `amp_active_days` is practice time. `column` is the
 * row's `surface`, for example `a.surface`. */
export const practiceSurfaceSql = (column: string): string =>
  `${column} IN (${PRACTICE_SURFACES.map((surface) => `'${surface}'`).join(",")})`;

/** A touch counts the time after it for this long. */
export const TOUCH_COUNTS_MS = 60_000;
/** Two touches at most this far apart, with a problem on screen and the page
 * in front between them, were one stretch of work: a hard problem takes
 * minutes of thought before the next key. */
export const THINKING_MS = 5 * 60_000;
