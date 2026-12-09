import type { ProblemMethod } from "./problem-lessons";

const intervalProof: ProblemMethod = {
  goal: "Prove equal differences and equal factors over equal input intervals.",
  intuition:
    "Adding 2 to the input of a line with slope 3 adds 6 to its output. Multiplying by a base at each step instead gives a repeated factor. Algebra proves these patterns for every starting input.",
  method: [
    "Write the output at the starting input plus the interval length. Keep the starting input as a variable.",
    "For a linear rule, subtract the original output. Distribute multiplication and subtract both original terms.",
    "For an exponential rule, divide by the original nonzero output. Split the power of a sum into a product of powers.",
    "Cancel common terms or factors. Check that the final difference and factor contain no starting-input variable.",
  ],
  watch:
    "A few table rows are examples, not a proof for every input. Equal factors below 1 describe decay, not growth.",
};

export const partsGapMethods: Record<string, ProblemMethod> = {
  "general-interval-proof": intervalProof,
  "fixed-interval-proof": intervalProof,
  "unit-partition-choice": {
    goal: "Choose a number line divided into equal fractional parts.",
    intuition:
      "A fraction of a whole is measured by equal parts. Four equal spaces from 0 to 1 make fourths.",
    method: [
      "Locate 0 and 1. That interval is the whole.",
      "Count the spaces between marks and check that they have equal lengths.",
      "Locate the endpoint of the first space to find one fractional part.",
    ],
    watch: "Count spaces, not marks. Five boundary marks enclose four spaces.",
  },
  "repeated-length-choice": {
    goal: "Choose a construction made of repeated equal fractional lengths.",
    intuition:
      "A fraction counts equal lengths from 0. Five steps of one fourth reach five fourths, one fourth beyond 1.",
    method: [
      "Check the size of one whole from 0 to 1 and the length of each jump.",
      "Start at 0 and count every jump. Continue counting after crossing 1.",
      "Check that the marked endpoint is where the last jump lands.",
    ],
    watch:
      "The starting point is not a jump. Do not restart the count at 1 or use a shorter first jump.",
  },
  "fraction-rectangle-tiles": {
    goal: "Find a rectangle's area from square tiles and from its side lengths.",
    intuition:
      "Area measures the surface inside a shape. Count equal square tiles, then multiply by the area of one tile.",
    method: [
      "Count tiles across and rows down. Multiply these counts to count every tile once.",
      "Multiply a tile's side length by itself. This gives the area of one square tile.",
      "Multiply the tile count by one tile's area. Check by multiplying the rectangle's two side lengths.",
    ],
    watch:
      "A fractional tile is smaller than a square meter. Its area uses two side factors; its side length alone is not its area.",
  },
};
