import algebraHalf from "./source/algebra-half-3e.json";
import course1 from "./source/course-1.json";
import course2 from "./source/course-2.json";
import course3 from "./source/course-3.json";
import math76 from "./source/math-76-4e.json";
import math87 from "./source/math-87-3e.json";
import algebraHalfTargets from "./targets/algebra-half-3e.json";
import course1Targets from "./targets/course-1.json";
import course2Targets from "./targets/course-2.json";
import course3Targets from "./targets/course-3.json";
import math76Targets from "./targets/math-76-4e.json";
import math87Targets from "./targets/math-87-3e.json";

/** One book's public inventory. `lessonCount` and `investigationCount` are
 * the counts the source states. A number without a title here was not found
 * in a public list. */
export type Book = {
  label: string;
  gradeBands: string[];
  editionCheck: string;
  /** The public page the numbers and titles were read from. */
  source: string;
  crossCheck?: string;
  lessonCount: number;
  investigationCount: number;
  lessons: Record<string, string>;
  investigations?: Record<string, string>;
};
/** Keys are `l<number>` for a lesson and `i<number>` for an investigation.
 * A list holds targets: an AMP skill ID, then any problem types that narrow
 * it. `"range"` marks a title that does not settle a match. A missing key
 * is a gap, listed in README.md. */
export type Targets = Record<string, string[][] | string>;

/** In picker order: the homeschool books by grade, then the school books. */
export const books: Record<string, [Book, Targets]> = {
  "math-76-4e": [math76, math76Targets],
  "math-87-3e": [math87, math87Targets],
  "algebra-half-3e": [algebraHalf, algebraHalfTargets],
  "course-1": [course1, course1Targets],
  "course-2": [course2, course2Targets],
  "course-3": [course3, course3Targets],
};
