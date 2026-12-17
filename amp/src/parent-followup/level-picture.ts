import type { EmailLevels } from "../email/email.js";
import { areaEstimate, FEW_ANSWERS } from "../learning/area-levels.js";
import {
  fitScale,
  scaleAt,
  scaleGrades,
  shortGrade,
  shownLikely,
} from "../web/ui/level-range/scale.js";
import type { LearnerProgress, ProgressArea } from "./summary.js";

/** The most grade labels an axis shows: six short ones fit side by side at
 * 320 px, where a mail cannot measure them as the app's `LevelAxis` does. */
export const MAX_TICKS = 6;

/** Which of `count` whole grades are labelled: both ends, then every
 * `step`th back from the end, none crowding the start. */
export function labelledGrades(count: number) {
  const last = count - 1;
  if (count <= MAX_TICKS) return [...Array(count).keys()];
  const step = Math.ceil(last / (MAX_TICKS - 1));
  return [...Array(count).keys()].filter(
    (i) => i === 0 || ((last - i) % step === 0 && i >= step),
  );
}

/**
 * The level by area as the mail draws it, from the same numbers and rules as
 * the app's level by area (web features/learners/AreaRows.tsx): one scale
 * fitted to every area's likely range and the overall level (`fitScale`,
 * at least four grades), each range over the whole grades its words name
 * (`shownLikely`), the best guess at its level, and an area with fewer than
 * `FEW_ANSWERS` answers drawn as an estimate. A level that rose since the
 * first day also shows where it stood then. `words` is each row in words.
 */
export function levelPicture(
  progress: Pick<LearnerProgress, "levels" | "overall">,
  words: (area: ProgressArea) => string,
): EmailLevels {
  const scale = fitScale(
    [progress.overall, ...progress.levels.map(({ estimate }) => estimate)]
      .filter((level) => level !== null)
      .map(areaEstimate),
    {
      minSpan: 4,
      include: progress.levels.flatMap(({ then }) =>
        then === null ? [] : [then],
      ),
    },
  );
  const grades = scaleGrades(scale);
  return {
    rows: progress.levels.map((area) => {
      const [from, to] = shownLikely(areaEstimate(area.estimate));
      return {
        area: area.area,
        title: area.title,
        level: area.level,
        ...(area.from ? { note: `up from ${area.from}` } : {}),
        range: [scaleAt(scale, from), scaleAt(scale, to)] as const,
        at: scaleAt(scale, area.estimate.level),
        ...(area.then !== null ? { then: scaleAt(scale, area.then) } : {}),
        estimated: area.estimate.answered < FEW_ANSWERS,
        words: words(area),
      };
    }),
    ticks: labelledGrades(grades.length).map((i) => ({
      at: scaleAt(scale, grades[i]!),
      label: shortGrade(grades[i]!),
    })),
  };
}
