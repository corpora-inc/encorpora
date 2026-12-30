import advancedMath2e from "./source/advanced-math-2e.json";
import algebra13e from "./source/algebra-1-3e.json";
import algebra14e from "./source/algebra-1-4e.json";
import algebra23e from "./source/algebra-2-3e.json";
import algebra24e from "./source/algebra-2-4e.json";
import algebraHalf3e from "./source/algebra-half-3e.json";
import course1 from "./source/course-1.json";
import course2 from "./source/course-2.json";
import course3 from "./source/course-3.json";
import geometry1e from "./source/geometry-1e.json";
import intermediate3 from "./source/intermediate-3.json";
import intermediate4 from "./source/intermediate-4.json";
import intermediate5 from "./source/intermediate-5.json";
import math11e from "./source/math-1-1e.json";
import math21e from "./source/math-2-1e.json";
import math31e from "./source/math-3-1e.json";
import math543e from "./source/math-54-3e.json";
import math653e from "./source/math-65-3e.json";
import math764e from "./source/math-76-4e.json";
import math873e from "./source/math-87-3e.json";
import mathK1e from "./source/math-k-1e.json";
import advancedMath2eTargets from "./targets/advanced-math-2e.json";
import algebra13eTargets from "./targets/algebra-1-3e.json";
import algebra14eTargets from "./targets/algebra-1-4e.json";
import algebra23eTargets from "./targets/algebra-2-3e.json";
import algebra24eTargets from "./targets/algebra-2-4e.json";
import algebraHalf3eTargets from "./targets/algebra-half-3e.json";
import course1Targets from "./targets/course-1.json";
import course2Targets from "./targets/course-2.json";
import course3Targets from "./targets/course-3.json";
import geometry1eTargets from "./targets/geometry-1e.json";
import intermediate3Targets from "./targets/intermediate-3.json";
import intermediate4Targets from "./targets/intermediate-4.json";
import intermediate5Targets from "./targets/intermediate-5.json";
import math11eTargets from "./targets/math-1-1e.json";
import math21eTargets from "./targets/math-2-1e.json";
import math31eTargets from "./targets/math-3-1e.json";
import math543eTargets from "./targets/math-54-3e.json";
import math653eTargets from "./targets/math-65-3e.json";
import math764eTargets from "./targets/math-76-4e.json";
import math873eTargets from "./targets/math-87-3e.json";
import mathK1eTargets from "./targets/math-k-1e.json";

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
  /** Lesson numbers the book gives to an assessment with no topic. */
  assessments?: number[];
};
/** Keys are `l<number>` for a lesson and `i<number>` for an investigation.
 * A list holds targets: an AMP skill ID, then any problem types that narrow
 * it. `"range"` marks a title that does not settle a match. A missing key
 * is a gap, listed in README.md. */
export type Targets = Record<string, string[][] | string>;

/** In picker order: the homeschool books by grade, then the school books. */
export const books: Record<string, [Book, Targets]> = {
  "math-k-1e": [mathK1e, mathK1eTargets],
  "math-1-1e": [math11e, math11eTargets],
  "math-2-1e": [math21e, math21eTargets],
  "math-3-1e": [math31e, math31eTargets],
  "math-54-3e": [math543e, math543eTargets],
  "math-65-3e": [math653e, math653eTargets],
  "math-76-4e": [math764e, math764eTargets],
  "math-87-3e": [math873e, math873eTargets],
  "algebra-half-3e": [algebraHalf3e, algebraHalf3eTargets],
  "algebra-1-3e": [algebra13e, algebra13eTargets],
  "algebra-2-3e": [algebra23e, algebra23eTargets],
  "advanced-math-2e": [advancedMath2e, advancedMath2eTargets],
  "intermediate-3": [intermediate3, intermediate3Targets],
  "intermediate-4": [intermediate4, intermediate4Targets],
  "intermediate-5": [intermediate5, intermediate5Targets],
  "course-1": [course1, course1Targets],
  "course-2": [course2, course2Targets],
  "course-3": [course3, course3Targets],
  "algebra-1-4e": [algebra14e, algebra14eTargets],
  "geometry-1e": [geometry1e, geometry1eTargets],
  "algebra-2-4e": [algebra24e, algebra24eTargets],
};

/** The picker names each run of books, since the list is long. The first
 * book of each run is given; a run lasts until the next one starts. */
export const shelves: Record<string, string> = {
  "math-k-1e": "Homeschool · K to 3",
  "math-54-3e": "Homeschool · Math 5/4 to Algebra 1/2",
  "algebra-1-3e": "Homeschool · Algebra 1 and up",
  "intermediate-3": "School editions",
};
