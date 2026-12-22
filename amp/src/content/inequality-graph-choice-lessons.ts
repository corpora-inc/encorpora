import type { FacetMapping } from "./coverage";
import { workContent } from "./structured-work-lesson-kit";

const noLink = ["side", "sides", "point", "points", "line", "lines"];

/** Graph an inequality or a system by choosing its shaded region. */
export const inequalityGraphChoiceContent = workContent([
  {
    id: "inequality-graph-choice",
    title: "From an inequality to its graph",
    goal: "Choose the graph that shows every solution of an inequality in $x$ and $y$, or of a system of two.",
    summary:
      "An inequality compares two amounts with a sign such as < (less than) or ≥ (greater than or equal to). An inequality in $x$ and $y$ is true for many points $(x, y)$. Those points fill one side of a line. To draw them, decide how the line looks, then decide which side to shade.",
    noLink,
    objectives: [
      "Choose a dashed or a solid line from the inequality sign.",
      "Use a test point to find the side to shade, and shade only the overlap for a system.",
    ],
    intuition:
      "Take $y > x + 1$. The point $(0, 5)$ makes it true, because $5 > 1$. The point $(0, 0)$ makes it false, because $0$ is not greater than $1$. Between the true points and the false points is the line $y = x + 1$. This line is called the boundary. Points on it make the two sides equal, so they are not solutions of $y > x + 1$. A dashed line shows that the boundary is left out. A solid line shows that it is included, as for ≥ and ≤.",
    terms: ["boundary", "inequality", "system-of-equations"],
    method: [
      "Replace the inequality sign with = to get the boundary line. Check two of its points on the graph.",
      "Look at the sign. For < or > the line is dashed. For ≤ or ≥ the line is solid.",
      "Test a point that is not on the line, such as $(0, 0)$. If it makes the inequality true, its side is shaded. If not, the other side is shaded.",
      "For a system, which is two inequalities that must both be true, do this for each one. Shade only the part that both sides share.",
    ],
    watch:
      "Do not go by the sign alone in a form like $2x - 3y < 6$. Here $(0, 0)$ is a solution and lies above the line, even though the sign is “less than”. Test a point.",
    principle:
      "The solutions of $ax + by < c$, with $a$ and $b$ not both 0, are all the points on one side of the line $ax + by = c$. The line itself is included only for $\\le$ and $\\ge$. The solutions of a system are the points that satisfy every inequality in it: the intersection, or overlap, of the regions.",
    example: {
      prompt:
        "Describe the graph of the solutions of the system $2x - 3y < 6$ and $x \\le 2$.",
      steps: [
        "The first boundary is $2x - 3y = 6$. It passes through $(3, 0)$ and $(0, -2)$. The sign < leaves the line out, so it is dashed.",
        "Test $(0, 0)$: $2 \\times 0 - 3 \\times 0 = 0$, and $0 < 6$ is true. Shade the side with $(0, 0)$, which is above this line.",
        "The second boundary is the vertical line $x = 2$. The sign $\\le$ includes it, so it is solid. The value $x = 0$ makes $x \\le 2$ true, so its side is the left.",
        "A solution must pass both tests. So only the part above the dashed line and to the left of the solid line is shaded.",
      ],
      answer:
        "A dashed line through $(3, 0)$ and $(0, -2)$ and a solid vertical line at $x = 2$, with only the part above the first and left of the second shaded",
    },
    methodTitle: "Line, style, side",
    methodText: [
      "Work in the same order each time: find the line, choose its style, then test a point for the side.",
      "The point $(0, 0)$ is the easiest test, because the $x$ and $y$ terms become 0. If the line passes through $(0, 0)$, pick another point, such as $(1, 0)$ or $(0, 1)$.",
      "For a system, check your answer with one point inside the shaded part. It must make both inequalities true.",
    ],
    formal:
      "On one side of the line $ax + by = c$, the value of $ax + by$ is always less than $c$. On the other side it is always greater than $c$. It can change from less to greater only by being equal to $c$, which happens only on the line. So one test point settles its whole side.",
    pitfalls: [
      "Shading below the line whenever the sign is < or ≤. That works only when $y$ is alone on the left.",
      "Drawing a solid line for < or >. The points on that line are not solutions.",
      "Shading both sides of a system. A point that passes only one inequality is not a solution.",
    ],
    parentGuide:
      "Ask your learner to pick one shaded point and one unshaded point and put each into the inequality. The first should make it true and the second should not.",
  },
]);

export const inequalityGraphChoiceFacetMappings: FacetMapping[] = [
  "inequality-regions.core",
  "inequality-regions.HSA.REI.D.12",
].map((facetId) => ({
  templateId: "inequality-graph-choice",
  facetId,
  extent: "partial" as const,
}));
