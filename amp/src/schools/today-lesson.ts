import { hasProblemLesson } from "../content/problem-lessons.js";
import { templates } from "../math/engine.js";

/** One miss that counts toward "keeps missing": whose, and the problem type. */
export type MissedType = { studentId: string; templateId: string };
/** The lesson an item on Today opens. `missed`: it is the problem type they
 * miss, not only a lesson on the same skill. */
export type TodayLesson = {
  templateId: string;
  title: string;
  missed: boolean;
};
type Candidate = { id: string; title: string; gradeBand: string };

/** How many grades a problem type's band ("6–8") is from a grade. */
function gradesAway(band: string, grade: number | null): number {
  if (grade === null) return 0;
  const [low = 0, high = low] = band
    .split("–")
    .map((part) => (part === "K" ? 0 : Number(part)));
  return Math.max(0, low - grade, grade - high);
}

/**
 * The lesson for what a group keeps missing, from its skill's problem types
 * that have one: the type the most students miss, so one student's two tries
 * at an unusual story never choose the group's lesson; then the nearest to
 * their grade; then the most misses. With no type known, the lesson on the
 * skill nearest their grade. Pure.
 */
export function pickLesson(
  candidates: readonly Candidate[],
  misses: readonly MissedType[],
  grade: number | null,
): TodayLesson | null {
  const ranked = candidates
    .map((type, order) => {
      const mine = misses.filter((miss) => miss.templateId === type.id);
      return {
        type,
        order,
        students: new Set(mine.map((miss) => miss.studentId)).size,
        misses: mine.length,
        away: gradesAway(type.gradeBand, grade),
      };
    })
    .sort(
      (a, b) =>
        b.students - a.students ||
        a.away - b.away ||
        b.misses - a.misses ||
        a.order - b.order,
    );
  const best = ranked[0];
  return best
    ? {
        templateId: best.type.id,
        title: best.type.title,
        missed: best.students > 0,
      }
    : null;
}

export const lessonFor = (
  skillId: string,
  misses: readonly MissedType[],
  grade: number | null,
) =>
  pickLesson(
    templates.filter(
      (type) => type.skillId === skillId && hasProblemLesson(type.id),
    ),
    misses,
    grade,
  );
