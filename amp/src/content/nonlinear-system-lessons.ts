import type { MethodTerm } from "../glossary/types";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

const terms: MethodTerm[] = [
  "system-of-equations",
  "intersection-graphs",
  "parabola",
];
export const nonlinearSystemMethods: Record<string, ProblemMethod> = {
  "nonlinear-system-read": {
    goal: "Read the requested coordinate of a shared point.",
    intuition:
      "A system of equations asks for points that make both equations true. On a graph, those are the points where the two graphs meet: here a solid parabola, a U-shaped curve, and a dashed line. Each meeting point has a horizontal coordinate $x$ and a vertical coordinate $y$.",
    terms,
    method: [
      "Find where the solid curve meets the dashed line. Both graphs must contain the same point.",
      "Choose the crossing with the smaller or larger horizontal coordinate, as requested. Read its coordinate from the axes.",
      "When the graph is the only given, the solution is the whole ordered pair. Read the horizontal coordinate first and the vertical coordinate second. A vertex or an axis intercept is a solution only when the other graph passes through it too.",
    ],
    watch:
      "Smaller means farther left for the horizontal coordinate, even when both values are negative.",
  },
  "nonlinear-system-solve": {
    goal: "Find the requested coordinate by substitution and factoring.",
    noLink: ["leaves"],
    intuition:
      "When both equations give $y$, a shared point has the same $y$ from each. Setting the two right sides equal, called substitution, leaves one equation in $x$: a quadratic. Its roots, the values of $x$ that make it 0, are the horizontal coordinates of the meeting points.",
    terms,
    method: [
      "Both equations give $y$, so set their right sides equal and move all terms to one side.",
      "Factor the quadratic and set each variable factor equal to zero. Substitute each root into the line to recover its vertical coordinate.",
      "Choose by the requested horizontal coordinate, then report the requested coordinate. Check the pair in both original equations.",
    ],
    watch:
      "A root supplies only the horizontal coordinate. Recover the vertical coordinate before reporting a complete point.",
  },
  "nonlinear-system-count": {
    goal: "Count distinct real intersections without finding every coordinate.",
    intuition:
      "A system asks where two equations are true for the same point. Set the line and parabola outputs equal to get a quadratic equation. For $Ax^2+Bx+C=0$ with $A\\ne0$, its discriminant $B^2-4AC$ tells whether there are two, one, or no real shared points.",
    terms: [...terms, "discriminant"],
    method: [
      "Set the two expressions for $y$ equal and collect terms to obtain a quadratic equal to zero.",
      "Compute its discriminant. Positive gives two distinct real roots; zero gives one; negative gives none.",
      "Each real root gives exactly one point on the line. Count a repeated root only once.",
      "If the line's intercept is unknown and the graphs meet once, subtract the line's slope from the parabola's $x$ coefficient. The shared $x$ is the opposite of what remains, divided by twice the leading coefficient. Match the heights to recover the intercept.",
      "A horizontal line meets the parabola once at the vertex height. If the parabola opens downward and the line must miss it, the least integer height is the least integer strictly above that vertex.",
      "If the parabola's constant term is unknown and the line is horizontal, raise that constant until the vertex is strictly above the line. The least integer that does so is the answer.",
    ],
    watch:
      "Compute the discriminant after subtracting the line's expression, not from the original parabola alone.",
  },
};
export const nonlinearSystemPrinciples: Record<string, string> =
  Object.fromEntries(
    Object.keys(nonlinearSystemMethods).map((id) => [
      id,
      "At a shared point the line and parabola have the same output for the same input. Equating their outputs reduces the system to a quadratic equation.",
    ]),
  );

export const nonlinearSystemLessons: Lesson[] = [
  {
    id: "line-meets-parabola",
    title: "Where a line meets a parabola",
    summary:
      "A straight line and a U-shaped curve called a parabola can cross twice, touch once, or miss each other. At a crossing point, both equations give the same $y$ for the same $x$. So setting the two expressions for $y$ equal gives a quadratic equation, whose solutions are the $x$-values of the crossings.",
    senses: {
      intersection: "intersection-graphs",
      intersections: "intersection-graphs",
      factor: "factor-number",
      factors: "factor-number",
      rule: "rule",
      rules: "rule",
      square: "square-number",
      squared: "square-number",
      root: "root-equation",
      roots: "root-equation",
      sides: "side-of-equation",
      product: "product-multiply",
    },
    noLink: ["leaves", "whole"],
    templateIds: [
      "nonlinear-system-read",
      "nonlinear-system-solve",
      "nonlinear-system-count",
    ],
    includeGeneratedRepresentation: false,
    objectives: [
      "Connect shared graph points with solutions of both equations.",
      "Use substitution to find or count line–parabola intersections.",
    ],
    sections: [
      {
        stage: "intuition",
        title: "Two rules, the same point",
        paragraphs: [
          "You need to substitute numbers into expressions and factor simple quadratics. A variable stands for a number. An ordered pair $(x, y)$ gives a horizontal coordinate first and a vertical coordinate second.",
          "A system asks for values that make both equations true at once. On a graph, its solutions are intersections: points shared by both graphs. A line is straight; a parabola is the curve drawn by a quadratic rule, which includes a squared variable.",
          "If both rules say what $y$ equals, their outputs must agree at a shared point. Set those outputs equal. This leaves an equation in just $x$.",
        ],
      },
    ],
    workedExample: {
      prompt: "Find every shared point of $y = x^2$ and $y = x + 2$.",
      steps: [
        "At a shared point both expressions equal $y$, so $x^2 = x + 2$.",
        "Subtract $x + 2$ from both sides: $x^2 - x - 2 = 0$. Rewrite this as an equal product of two expressions, called factors: $(x - 2)(x + 1) = 0$.",
        "A product is zero only if a factor is zero. Thus $x = 2$ or $x = -1$.",
        "Use $y = x + 2$: the two points are $\\left(2, 4\\right)$ and $\\left(-1, 1\\right)$. Check: $2^2 = 4 = 2 + 2$ and $(-1)^2 = 1 = -1 + 2$.",
      ],
      answer: "$\\left(-1, 1\\right)$ and $\\left(2, 4\\right)$",
    },
    closingSections: [
      {
        stage: "method",
        title: "See the same solutions",
        paragraphs: [
          "Trace the parabola and the straight line. At $\\left(-1, 1\\right)$ and $\\left(2, 4\\right)$ they occupy the same point. An intersection is a whole ordered pair, not just the horizontal value found by factoring.",
        ],
        illustration: "nonlinear-system-example",
      },
      {
        title: "The general rule",
        paragraphs: [
          "Let $a$, $b$, $c$, $m$ and $n$ be real constants with $a \\ne 0$. A constant is a fixed number. The system $y = ax^2 + bx + c$, $y = mx + n$ is equivalent to $ax^2 + (b-m)x + (c-n) = 0$, together with $y = mx + n$. Subtracting equal quantities preserves equality, and substitution recovers every shared point.",
          "For a quadratic $Ax^2 + Bx + C = 0$ with $A \\ne 0$, the quadratic formula gives $x = (-B \\pm \\sqrt{B^2 - 4AC})/(2A)$. The symbol $\\pm$ means take the plus and minus cases. The discriminant is $D = B^2 - 4AC$: if $D > 0$ there are two distinct real roots; if $D = 0$ there is one; if $D < 0$ there are none, because a real square cannot be negative. Each real root gives exactly one vertical coordinate on the line.",
        ],
      },
    ],
    pitfalls: [
      "A point on only one graph is not a solution of the system.",
      "Choose the point by its horizontal coordinate before reporting a requested vertical coordinate.",
      "A repeated root is one distinct intersection, not two.",
    ],
    parentGuide:
      "Ask the learner to check each proposed point in both rules, then explain why setting the outputs equal finds their shared points.",
  },
];
