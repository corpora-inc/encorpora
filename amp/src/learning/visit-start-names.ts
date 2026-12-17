import type { VisitStart } from "./visit-start";

/** "Where should practice start?": each choice's words, for the try screen
 * and the placement page (library/search-page.tsx). Its own module, so the
 * shared visit facts (visit-start.ts) stay light for the pitch's bundle. */
export const visitStartNames: Record<VisitStart, string> = {
  "k-2": "K to 2nd grade",
  "3-5": "3rd to 5th grade",
  "6-8": "6th to 8th grade",
  "algebra-1": "Algebra 1",
  geometry: "Geometry",
  "algebra-2": "Algebra 2",
  precalculus: "Precalculus",
  "not-sure": "Not sure",
};
