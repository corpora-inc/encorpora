import type { FacetMapping } from "./coverage";
import { workContent } from "./structured-work-lesson-kit";

/** Unknown numbers found by matching two forms of one expression. */
export const matchCoefficientsContent = workContent([
  {
    id: "match-coefficients",
    title: "Find a number by matching two equal expressions",
    goal: "Match two forms of one expression term by term to find an unknown number.",
    summary:
      "One expression can be written in two ways. If the two are equal for every number you put in, they must match piece by piece. So the number in front of $x$ in one is the number in front of $x$ in the other. This gives a short equation for an unknown number.",
    objectives: [
      "Multiply out one form so that both forms have the same kinds of terms.",
      "Set matching numbers equal and solve for the unknown one.",
    ],
    intuition:
      "Suppose $(x + k)^2$ and $x^2 + 10x + 25$ are the same for every $x$. The small 2 means that $x + k$ is multiplied by itself. That gives $x^2 + 2kx + k^2$. The first form has $2k$ in front of $x$, and the second has 10. So $2k = 10$, and $k = 5$. The last numbers agree too, because $5 \\times 5 = 25$.",
    terms: ["coefficient"],
    method: [
      "Multiply out the form with parentheses.",
      "Put terms with the same power of the letter side by side.",
      "Set the numbers in front of one power equal. Solve for the unknown number.",
      "Check with another power.",
    ],
    watch:
      "The square of a sum has a middle term. $(x + k)^2$ is $x^2 + 2kx + k^2$, not $x^2 + k^2$.",
    principle:
      "If $ax^2 + bx + c = px^2 + qx + r$ for every value of $x$, then $a = p$, $b = q$ and $c = r$. The same is true for any powers of $x$. If integers $k$ and $j$ have the product $n$, then $n \\div k$ and $n \\div j$ are integers.",
    example: {
      prompt:
        "The expression $12x^3 - 8x$ is equivalent to $kx(9x^2 - 6)$. What is the value of $k$?",
      steps: [
        "Multiply out the second form. The first product is $kx \\times 9x^2 = 9kx^3$. The second is $kx \\times (-6) = -6kx$.",
        "The two forms are equal for every $x$. So the numbers in front of $x^3$ are equal: $9k = 12$.",
        "Divide both sides by 9: $k = \\frac{12}{9} = \\frac{4}{3}$.",
        "Check the terms with $x$: $-6 \\times \\frac{4}{3} = -8$. They agree.",
      ],
      answer: "$k = \\frac{4}{3}$",
    },
    methodTitle: "Multiply out, match, solve",
    methodText: [
      "Start with the power that has only one unknown number in it. Often that is the first term or the last one.",
      "When two unknown numbers appear, find one from an easy match and use it in the next.",
      "When the question says that the numbers are integers, use it. A product of two integers can be split in only a few ways.",
    ],
    formal:
      "Two polynomials in $x$, sums of numbers times powers of $x$, are equal for every $x$ exactly when all their coefficients are equal. A coefficient is the number multiplied by a power of the letter. This is stronger than being equal for one or two values of $x$.",
    pitfalls: [
      "Leaving out the middle term of a square.",
      "Matching a term with $x$ with a term with $x^2$.",
      "Matching the numbers inside the parentheses before multiplying out.",
    ],
    parentGuide:
      "Write $(x + 3)(x + 4)$ and ask for the form without parentheses. Then hide one number and ask your learner to find it from the result.",
  },
]);

export const matchCoefficientsFacetMappings: FacetMapping[] = [
  "expression-structure.HSA.SSE.A.2",
  "expression-structure.rewrite-by-structure",
].map((facetId) => ({
  templateId: "match-coefficients",
  facetId,
  extent: "partial" as const,
}));
