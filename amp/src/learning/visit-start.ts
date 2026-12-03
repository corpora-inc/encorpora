import { FIRST_RESULT_ANSWERS } from "./first-result";

/**
 * Answering before an account (docs/parent-signup.md, "Answering before an
 * account"): a visitor chooses where practice starts, answers the first
 * session a new learner answers, and sees the same first result. To keep it
 * they make a free account, and their learner starts with those answers.
 *
 * Pure data, no imports beyond the first result's count: the web app and the
 * server share it.
 */

/** "Where should practice start?": the chips, in order. */
export const visitStarts = [
  "k-2",
  "3-5",
  "6-8",
  "algebra-1",
  "geometry",
  "algebra-2",
  "precalculus",
  "not-sure",
] as const;
export type VisitStart = (typeof visitStarts)[number];
export const isVisitStart = (value: unknown): value is VisitStart =>
  visitStarts.includes(value as VisitStart);

/** How widely the level may lie around a start nobody chose ("Not sure"):
 * the width an adult's own start has (`ADULT_START_SD` in
 * learning/frontier.ts), nearly flat over the curriculum. */
const NOT_SURE_SD = 12;

/**
 * Where a visit's estimate starts, on the grade axis (K = 0, Algebra 1 = 9,
 * Precalculus = 12, as `startingLevels`): the middle of the band chosen. A
 * chosen start is a guess, never a grade (`startFromGrade`), and keeps the
 * policy's width; "Not sure" starts at grade 3 with the wide one.
 *
 * The learner made from a visit keeps this start (`amp_learners.visit_start`,
 * migration 0164) ahead of a birth year, so their level after signing up is
 * the one the visit showed.
 */
export function visitPrior(start: VisitStart): {
  start: number;
  startSd?: number;
  gradeStart: false;
} {
  const levels: Record<VisitStart, number> = {
    "k-2": 1,
    "3-5": 4,
    "6-8": 7,
    "algebra-1": 9,
    geometry: 10,
    "algebra-2": 11,
    precalculus: 12,
    "not-sure": 3,
  };
  return {
    start: levels[start],
    ...(start === "not-sure" ? { startSd: NOT_SURE_SD } : {}),
    gradeStart: false,
  };
}

/** Answers a visit holds at most: its first result. More practice needs an
 * account. */
export const VISIT_ANSWERS = FIRST_RESULT_ANSWERS;
/** Days a visit's answers stay in the browser, from its first problem. */
export const VISIT_DAYS = 14;
