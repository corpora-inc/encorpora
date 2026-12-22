import type { FacetMapping } from "./coverage";
import { workContent } from "./structured-work-lesson-kit";

/** Where the formula for a finite geometric sum comes from. */
export const geometricSumDerivationContent = workContent([
  {
    id: "geometric-sum-derivation",
    title: "Where the geometric sum formula comes from",
    goal: "Follow the argument that finds the sum of a geometric series, and supply a missing line or a reason.",
    summary:
      "In a geometric series, you add numbers that each come from the one before by multiplying by the same number. That number is called the common ratio, $r$. Adding many terms one by one is slow. If you multiply the whole sum by $r$ and subtract, almost everything cancels, and two terms are left.",
    noLink: ["line", "lines", "power", "term", "terms"],
    objectives: [
      "Write $rS$ from $S$, subtract the two lines, and solve for $S$.",
      "Explain why the middle terms cancel and why $r$ must not be 1.",
    ],
    intuition:
      "Take $S = 3 + 6 + 12 + 24$. Each term is 2 times the one before. Double the whole sum: $2S = 6 + 12 + 24 + 48$. The two lists share 6, 12 and 24. Subtract the first list from the second. The shared numbers cancel, and $2S - S = 48 - 3$. So $S = 45$. You found the sum without adding the terms. The trick works because multiplying by the common ratio moves each term along one place.",
    terms: ["geometric-series", "common-ratio", "exponent"],
    method: [
      "Write the sum $S$ with powers of the common ratio, such as $S = 3 + 3 \\cdot 2 + 3 \\cdot 2^2 + 3 \\cdot 2^3$.",
      "Multiply both sides by the common ratio. Each exponent goes up by 1.",
      "Subtract one line from the other. The terms that are in both lines cancel, which leaves two terms.",
      "Take out the common factor $S$ on the left. Divide both sides by the number that multiplies it.",
    ],
    watch:
      "The term left over from the second line has exponent $n$, the number of terms, not $n - 1$. The term with exponent $n - 1$ is in both lines, so it cancels.",
    principle:
      "Let $S = a + ar + ar^2 + \\dots + ar^{n-1}$, a sum of $n$ terms with $r \\ne 1$. Then $S - rS = a - ar^n$, so $S = \\frac{a(1 - r^n)}{1 - r}$.",
    example: {
      prompt:
        "Here is a way to find the sum $S$ of a geometric series with first term 5, common ratio 3 and four terms. What does subtracting line 2 from line 1 give, and what is $S$? The first two lines are: $\\begin{aligned}&\\text{Line 1} & S &= 5 + 5 \\cdot 3 + 5 \\cdot 3^2 + 5 \\cdot 3^3 \\\\ &\\text{Line 2} & 3S &= 5 \\cdot 3 + 5 \\cdot 3^2 + 5 \\cdot 3^3 + 5 \\cdot 3^4\\end{aligned}$",
      steps: [
        "The terms $5 \\cdot 3$, $5 \\cdot 3^2$ and $5 \\cdot 3^3$ are in both lines. Each one minus itself is 0, so they cancel.",
        "The 5 is only in line 1. The term $5 \\cdot 3^4$ is only in line 2, and it is subtracted. So $S - 3S = 5 - 5 \\cdot 3^4$.",
        "The left side is $(1 - 3)S$. The right side is $5(1 - 3^4)$. Divide both sides by $1 - 3$, which is not 0.",
        "$S = \\frac{5(1 - 3^4)}{1 - 3} = \\frac{5 \\times (-80)}{-2} = 200$.",
        "Check by adding: $5 + 15 + 45 + 135 = 200$.",
      ],
      answer:
        "$S - 3S = 5 - 5 \\cdot 3^4$, so $S = \\frac{5(1 - 3^4)}{1 - 3} = 200$",
    },
    methodTitle: "Multiply, subtract, divide",
    methodText: [
      "Write the second line under the first with equal terms lined up. The first line sticks out on the left, and the second sticks out on the right. Those two ends are what is left.",
      "With letters the steps are the same. $S = a + ar + \\dots + ar^{n-1}$ and $rS = ar + ar^2 + \\dots + ar^n$. Subtracting gives $(1 - r)S = a - ar^n$.",
      "Check the last step. You may divide by $1 - r$ only if it is not 0, so $r$ cannot be 1.",
    ],
    formal:
      "The equation $(1 - r)S = a(1 - r^n)$ is true for every number $r$. If $r \\ne 1$, dividing by $1 - r$ gives $S = \\frac{a(1 - r^n)}{1 - r}$. If $r = 1$, the equation says only $0 = 0$. In that case every term is $a$, so $S = na$.",
    pitfalls: [
      "Multiplying only the first term by $r$. Both sides of the equation, and so every term, must be multiplied.",
      "Losing the minus sign on the last term when you subtract.",
      "Using exponent $n - 1$ in the formula. That is the exponent of the last term of $S$, not of $rS$.",
    ],
    parentGuide:
      "Write $1 + 2 + 4 + 8 + 16$ on paper and its double underneath. Ask your learner to cross out matching numbers and to say what the sum must be.",
  },
]);

export const geometricSumDerivationFacetMappings: FacetMapping[] = [
  "sequence-sums.core",
  "sequence-sums.HSA.SSE.B.4",
  "sequence-sums.finite-geometric",
].map((facetId) => ({
  templateId: "geometric-sum-derivation",
  facetId,
  extent: "partial" as const,
}));
