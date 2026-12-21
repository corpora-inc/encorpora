import type { GradeBand } from "./types";

/** Shared coordinate system, not an equivalence between school courses.
 * Production code reads it here; the experimental calibration re-exports it. */
export const gradeNumber: Record<GradeBand, number> = {
  K: 0,
  "1": 1,
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "algebra-1": 9,
  geometry: 10,
  "algebra-2": 11,
  precalculus: 12,
};
