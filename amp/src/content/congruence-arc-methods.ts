import type { ProblemMethod } from "./problem-lessons";

export const congruenceArcMethods: Record<string, ProblemMethod> = {
  "consistent-length-set": {
    goal: "Choose four side lengths that fit the given similar triangles.",
    intuition: "Similar triangles have equal matching angles and one common multiplier between matching side lengths. The vertex order tells which sides match.",
    method: [
      "Pair sides using the named vertex correspondence. Keep whole sides separate from the portions between the triangles.",
      "Divide each outer length by its matching inner length. The two ratios must be equal.",
      "Alternatively, cross multiply the ratios and compare the products exactly. Check that the outer lengths are larger in a nested diagram.",
    ],
    watch: "Use the same direction for both ratios. Adding the same amount to unequal sides does not preserve their ratio.",
  },
  "decide-after-aa": {
    goal: "Choose measurements that determine whether two triangles have equal shape and size.",
    intuition: "Equal matching angles fix a triangle's shape. Enlarging it keeps those angles, so lengths are needed to compare sizes.",
    method: [
      "Use the named vertex pairs to identify matching angles and sides. Two equal angle pairs also fix the third pair.",
      "Measure one matching side in each triangle. Equal lengths show equal sizes; unequal lengths show different sizes.",
      "This information decides either outcome. A measurement in only one triangle cannot compare their sizes.",
    ],
    watch: "Similar triangles have the same shape. Congruent triangles also have the same size. Another angle cannot settle the size comparison.",
  },
};
