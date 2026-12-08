import type { ProblemMethod } from "./problem-lessons";

export const congruenceArcMethods: Record<string, ProblemMethod> = {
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
