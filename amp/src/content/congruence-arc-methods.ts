import type { ProblemMethod } from "./problem-lessons";

export const congruenceArcMethods: Record<string, ProblemMethod> = {
  "remaining-sector-expression": {
    goal: "Choose an area expression for the region outside the given sector.",
    intuition:
      "A sector is the part of a circle between two radii and their arc. It occupies the same fraction of the area as its angle occupies of a full turn.",
    method: [
      "Subtract the unshaded angle from 360° to find the shaded angle. Divide it by 360 to find the shaded fraction.",
      "Find the radius. If a diameter is given, halve it. The whole circle's area is the radius squared times $\\pi$.",
      "Multiply the shaded fraction by the whole area. Match the entire expression, including the squared radius and the denominator.",
    ],
    watch:
      "Use the shaded region's angle and the area formula. Circumference measures a boundary length, not an area.",
  },
  "diameter-ratio": {
    goal: "Use two diameters and an arc ratio to find an exact arc length.",
    intuition:
      "An arc is part of a circle's boundary. Two adjacent arcs between the ends of a diameter fill half the circle.",
    method: [
      "Find the semicircle's length: halve the circumference, or multiply the radius by $\\pi$.",
      "Add the two ratio numbers to count all equal parts. Multiply the semicircle length by the requested share of those parts.",
      "Crossing diameters make equal opposite central angles. Their opposite arcs therefore have equal lengths.",
    ],
    watch:
      "The total being split is half the circumference. A ratio such as two to three means two of five parts, not two thirds of the total.",
  },
  "identify-finished-polygon": {
    goal: "Identify the polygon formed by connecting the compass marks.",
    intuition:
      "A compass keeps a fixed opening, so it transfers one length. A chord is a segment joining two points on a circle.",
    method: [
      "Compare one chord with the two radii to its endpoints. When all three lengths equal the compass opening, the triangle has three equal sides.",
      "Its three angles are 60° each, so neighboring marks are 60° apart around the center. Six equal steps complete a full turn of 360°.",
      "Follow only the straightedge segments requested. Joining neighbors uses all six marks; joining every second mark uses three marks 120° apart. Equal central gaps produce equal sides and angles.",
    ],
    watch:
      "Read which marks are joined, then count the sides of the final outline. Construction arcs and imaginary radii are not polygon edges.",
  },
  "claims-and-transversal": {
    goal: "Judge segment claims and solve the angle equation in one parallelogram.",
    intuition:
      "A parallelogram has two pairs of parallel opposite sides. Opposite sides have equal lengths, and each diagonal cuts the other into equal halves.",
    method: [
      "Separate whole diagonals from their halves. Equal full diagonals characterize a rectangle among parallelograms.",
      "Locate the parallel sides crossed by the marked diagonal. The angles inside the parallel lines on opposite sides of this diagonal are equal.",
      "Set the two angle expressions equal, collect variable terms, and divide. Substitute to check both angles.",
    ],
    watch:
      "The marked angles occur at opposite vertices, not at the diagonals' intersection. Their equality comes from parallel sides.",
  },
  "consistent-length-set": {
    goal: "Choose four side lengths that fit the given similar triangles.",
    intuition:
      "Similar triangles have equal matching angles and one common multiplier between matching side lengths. The vertex order tells which sides match.",
    method: [
      "Pair sides using the named vertex correspondence. Keep whole sides separate from the portions between the triangles.",
      "Divide each outer length by its matching inner length. The two ratios must be equal.",
      "Alternatively, cross multiply the ratios and compare the products exactly. Check that the outer lengths are larger in a nested diagram.",
    ],
    watch:
      "Use the same direction for both ratios. Adding the same amount to unequal sides, or using two different multipliers, does not keep one ratio.",
  },
  "decide-after-aa": {
    goal: "Choose measurements that determine whether two triangles are congruent.",
    intuition:
      "Equal matching angles fix a triangle's shape. Enlarging it keeps those angles, so lengths are needed to compare sizes.",
    method: [
      "Use the named vertex pairs to identify matching angles and sides. Two equal angle pairs also fix the third pair.",
      "Measure one matching side in each triangle. Equal lengths show equal sizes; unequal lengths show different sizes.",
      "This information decides either outcome. A measurement in only one triangle cannot compare their sizes.",
    ],
    watch:
      "Similar triangles have the same shape. Congruent triangles also have the same size. Another angle cannot settle the size comparison.",
  },
};
