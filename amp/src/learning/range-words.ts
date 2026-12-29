import { gradeName, type ShownRange } from "./level-check.js";

/* A level and its range in full words, for the screens and papers that say
   them: apart from level-check.ts, which the app's entry carries. */

/** A grade in a sentence or on its own: kindergarten by name. */
export const proseGrade = (level: number) =>
  Math.round(level) <= 0 ? "Kindergarten" : gradeName(level);
/** A likely range in full grade words: "Grade 5 to Geometry", "Grade 6 and
 * above" (an open top never names a grade the answers have not reached). */
export function rangeInWords(
  range: ShownRange,
  name: (level: number) => string = proseGrade,
) {
  const [from, to] = [name(range.from), name(range.to)];
  if (range.openLow && range.openHigh) return `anywhere from ${from} to ${to}`;
  if (range.openHigh) return `${from} and above`;
  return from === to ? from : `${from} to ${to}`;
}
