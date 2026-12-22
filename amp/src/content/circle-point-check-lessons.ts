import type { FacetMapping } from "./coverage";
import { workContent } from "./structured-work-lesson-kit";

/** Is a point on the circle? The two distances decide. */
export const circlePointCheckContent = workContent([
  {
    id: "circle-point-check",
    title: "Is the point on the circle?",
    goal: "Given a circle's center and one of its points, prove whether another point is on the circle.",
    summary:
      "A circle is all the points at one distance from a point called its center. That distance is called the radius. If you know the center and one point on the circle, you know the radius. Any other point is on the circle only if it is that same distance from the center.",
    senses: { center: "center", radius: "radius" },
    noLink: ["point", "points", "square", "squares", "root"],
    objectives: [
      "Find the radius of a circle from its center and one of its points.",
      "Prove or disprove that a point is on the circle by comparing two distances.",
    ],
    intuition:
      "Picture a string tied to a peg. Pull it tight and walk around the peg: you trace a circle. The peg is the center and the string is the radius. Another point is on the circle only if the same string reaches it exactly. If the string is too long, the point is inside. If it is too short, the point is outside.",
    terms: ["circle", "center", "radius", "distance"],
    method: [
      "Subtract the center's coordinates from the known point's coordinates. This gives the move across and the move up or down.",
      "Square both moves, add them and take the square root. That is the radius.",
      "Do the same for the point in question, starting from the same center.",
      "Compare. Equal distances prove the point is on the circle. Different distances prove it is not.",
    ],
    watch:
      "Measure both distances from the center, not from the origin $(0, 0)$ and not from one point to the other.",
    principle:
      "The point $Q$ is on the circle with center $C$ through $P$ if and only if $CQ = CP$. For $C(h, k)$ and $Q(x, y)$, $CQ = \\sqrt{(x - h)^2 + (y - k)^2}$.",
    example: {
      prompt:
        "A circle has center $C(2, -1)$ and passes through $P(5, 3)$. Is the point $Q(6, 2)$ on the circle?",
      steps: [
        "From $C$ to $P$ the moves are $5 - 2 = 3$ across and $3 - (-1) = 4$ up. So $CP = \\sqrt{3^2 + 4^2} = \\sqrt{25} = 5$. The radius is 5.",
        "From $C$ to $Q$ the moves are $6 - 2 = 4$ across and $2 - (-1) = 3$ up. So $CQ = \\sqrt{4^2 + 3^2} = \\sqrt{25} = 5$.",
        "Both points are 5 units from $C$. Every point 5 units from $C$ is on the circle, so $Q$ is on it.",
      ],
      answer: "Yes, because $CP = CQ = 5$",
    },
    methodTitle: "Compare the squares",
    methodText: [
      "You can stop before the square root. Two distances are equal exactly when their squares are equal, so compare $3^2 + 4^2$ with $4^2 + 3^2$.",
      "A coordinate may be a square root. Squaring undoes it: $(\\sqrt{3})^2 = 3$. For the circle with center $(0, 0)$ through $(0, 2)$, the point $(1, \\sqrt{3})$ has $1^2 + (\\sqrt{3})^2 = 1 + 3 = 4$. The radius squared is $2^2 = 4$, so the point is on the circle.",
    ],
    formal:
      "By definition, a circle with center $C$ and radius $r$ is the set of all points at distance $r$ from $C$. Since $P$ is on the circle, $r = CP$. So $Q$ belongs to the set when $CQ = CP$, and it does not when $CQ \\ne CP$. Points with $CQ < CP$ are inside the circle, and points with $CQ > CP$ are outside.",
    pitfalls: [
      "Adding the two moves instead of adding their squares.",
      "Losing a sign: from $-1$ to 3 is a move of 4, because $3 - (-1) = 4$.",
      "Trusting a sketch. A point can look as if it is on the circle and still miss it.",
    ],
    parentGuide:
      "On grid paper, mark a center and one point of a circle. Ask your learner to find a second point that must be on the circle without drawing the curve.",
  },
]);

export const circlePointCheckFacetMappings: FacetMapping[] = [
  "coordinate-proofs.core",
  "coordinate-proofs.HSG.GPE.B.4",
].map((facetId) => ({
  templateId: "circle-point-check",
  facetId,
  extent: "partial" as const,
}));
