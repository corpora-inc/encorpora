import type { ProblemMethod } from "./problem-lessons";

export const rightTriangleTestMethods: Record<string, ProblemMethod> = {
  "cosine-other-angle": {
    goal: "Find the cosine of the other acute angle from a given cosine.",
    intuition: "Cosine compares a leg with the hypotenuse, the side opposite the right angle. At the other acute angle, the adjacent leg changes.",
    method: ["Use the given ratio as proportional adjacent and hypotenuse lengths.", "Subtract the squares and take the positive square root to find the other leg.", "Divide that leg by the hypotenuse and reduce the fraction."],
    watch: "Changing the reference angle swaps the legs, but keeps the same hypotenuse.",
  },
  "special-angle-tangent": {
    goal: "Find an exact tangent from a 30° or 60° angle.",
    intuition: "Cutting an equilateral triangle in half gives a right triangle with side ratios $1:\\sqrt{3}:2$. Tangent compares its two legs.",
    method: ["The two acute angles add to 90°. Find the angle being asked about.", "Identify its opposite and adjacent legs in the special triangle.", "Divide opposite by adjacent; the common scale factor cancels."],
    watch: "The hypotenuse sets the size, but the tangent depends only on the angle.",
  },
  "similar-sine": {
    goal: "Transfer a sine ratio between corresponding angles of similar triangles.",
    intuition: "Similar triangles have the same shape. Their corresponding side lengths change by one common factor, leaving each side ratio unchanged.",
    method: ["Use the named correspondence to pair the requested angle with its partner.", "Write sine as opposite leg divided by hypotenuse.", "Multiply both lengths by the scale factor; cancel it from the ratio."],
    watch: "Scaling the numerator alone changes the ratio incorrectly.",
  },
  "hypotenuse-expression": {
    goal: "Choose an expression for a hypotenuse from its opposite leg and angle.",
    intuition: "Sine is the opposite leg divided by the hypotenuse. Dividing the known opposite length by sine recovers the hypotenuse.",
    method: ["Name the given leg relative to the marked angle.", "Write $\\sin A=\\ell/H$, where $\\ell$ is the opposite leg and $H$ is the hypotenuse.", "Multiply by $H$ and divide by $\\sin A$ to isolate the length."],
    watch: "Use sine for an opposite leg. The hypotenuse must be longer than either leg.",
  },
  "altitude-tangent": {
    goal: "Find tangent using an altitude to the hypotenuse.",
    intuition: "An altitude meets the opposite side at a right angle. In a right triangle it forms two smaller triangles similar to the whole triangle.",
    method: ["Name the two segments of the hypotenuse and the altitude between them.", "Use $CD^2=AD\\cdot DB$ to calculate the missing segment.", "In the smaller triangle containing the target angle, divide the opposite leg by the adjacent leg."],
    watch: "A segment adjacent to one angle may be opposite its complementary angle. Locate the requested angle first.",
  },
};
