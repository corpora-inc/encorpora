import type { ProblemMethod } from "./problem-lessons";

export const partsGapMethods: Record<string, ProblemMethod> = {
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
