import type { ProblemMethod } from "./problem-lessons";

const location: ProblemMethod = {
  goal: "Choose the point at a given fraction or decimal location.",
  intuition: "A unit is the distance between consecutive whole numbers. Equal spaces divide that distance into equal fractional steps.",
  method: [
    "Find two consecutive whole-number labels. Count the spaces between them to find the value of one space.",
    "Count from a labeled value. Values increase to the right or upward; negative values lie left of or below zero.",
    "For a pair, read the horizontal coordinate first and the vertical coordinate second. Check both on the same graph.",
  ],
  watch: "Count spaces, not marks. A small tick need not represent one whole unit.",
};
export const standardPartsMethods: Record<string, ProblemMethod> = {
  "rational-horizontal": location,
  "rational-vertical": location,
  "rational-pair": location,
};
