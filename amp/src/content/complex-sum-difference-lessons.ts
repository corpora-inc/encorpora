import type { FacetMapping } from "./coverage";
import { workContent } from "./structured-work-lesson-kit";

/** Sums, differences and products of complex numbers. */
export const complexSumDifferenceContent = workContent([
  {
    id: "complex-sum-difference",
    title: "Add, subtract and multiply complex numbers",
    goal: "Write a sum, a difference, or a product minus a number, of complex numbers as one number $a + bi$.",
    summary:
      "The number $i$ is defined by $i^2 = -1$: multiplied by itself, it gives $-1$. A number such as $3 + 2i$ is called a complex number. It has a real part, 3, and an imaginary part, 2, which is the number that multiplies $i$. To add or subtract complex numbers, combine the real parts and combine the $i$ terms.",
    noLink: ["part", "parts", "term", "terms", "sign"],
    objectives: [
      "Add and subtract complex numbers by combining like terms.",
      "Multiply two complex numbers with $i^2 = -1$, then subtract a number from the product.",
    ],
    intuition:
      "Three apples and 2 bananas, plus 4 apples and 5 bananas, make 7 apples and 7 bananas. You count each kind alone. Complex numbers work the same way: $(3 + 2i) + (4 + 5i) = 7 + 7i$. Taking away works on both kinds too: $(3 + 2i) - (4 + 5i)$ takes away 4 and also takes away $5i$, which leaves $-1 - 3i$. Multiplying can turn one kind into the other, because $i \\times i$ is the real number $-1$.",
    terms: ["complex-number", "imaginary-unit", "real-part", "imaginary-part"],
    method: [
      "If there is a product, find it first. Multiply each term of one number by each term of the other.",
      "Replace $i^2$ with $-1$. That term joins the real part.",
      "To subtract, take away both parts of the second number. Subtracting a negative part adds.",
      "Combine the real numbers. Combine the $i$ terms. Write the result as $a + bi$.",
    ],
    watch:
      "A minus sign in front of parentheses applies to everything inside. In $(5 + 3i) - (2 - 4i)$, the $i$ terms give $3i + 4i = 7i$, not $-i$.",
    principle:
      "For real numbers $a$, $b$, $c$ and $d$: $(a + bi) + (c + di) = (a + c) + (b + d)i$, $(a + bi) - (c + di) = (a - c) + (b - d)i$, and $(a + bi)(c + di) = (ac - bd) + (ad + bc)i$, because $i^2 = -1$.",
    example: {
      prompt: "Write $(2 + 3i)(4 - i) - (6 - 2i)$ in the form $a + bi$.",
      steps: [
        "Multiply first. The four products are $2 \\times 4 = 8$, $2 \\times (-i) = -2i$, $3i \\times 4 = 12i$ and $3i \\times (-i) = -3i^2$.",
        "Since $i^2 = -1$, $-3i^2 = 3$. This is a real number.",
        "Combine: $8 + 3 = 11$ and $-2i + 12i = 10i$. The product is $11 + 10i$.",
        "Subtract both parts of $6 - 2i$. The real parts give $11 - 6 = 5$. The $i$ terms give $10i - (-2i) = 12i$.",
        "The result is $5 + 12i$.",
      ],
      answer: "$5 + 12i$",
    },
    methodTitle: "Keep two columns",
    methodText: [
      "Write real numbers in one column and $i$ terms in another. Add or subtract each column by itself.",
      "In a product, $i^2$ moves a term from one column to the other and changes its sign. Do that step before you combine.",
      "You cannot join the last two terms. $5 + 12i$ is finished: it is one number with two parts, not $17i$.",
    ],
    formal:
      "Complex numbers follow the commutative, associative and distributive properties, the same rules for reordering, regrouping and multiplying out that real numbers follow. Those rules and $i^2 = -1$ give the three formulas. Two complex numbers are equal only when their real parts are equal and their imaginary parts are equal. So the form $a + bi$ of a result is unique.",
    pitfalls: [
      "Subtracting the real part but adding the imaginary part.",
      "Using $i^2 = 1$, or leaving $i^2$ in the answer.",
      "Taking a real number away from the $i$ term.",
    ],
    parentGuide:
      "Ask your learner why $(3 + 2i) + (3 - 2i)$ has no $i$ in the answer, and what happens to the $i$ terms if the plus sign becomes a minus sign.",
  },
]);

export const complexSumDifferenceFacetMappings: FacetMapping[] = [
  "complex-numbers.core",
  "complex-numbers.HSN.CN.A.2",
].map((facetId) => ({
  templateId: "complex-sum-difference",
  facetId,
  extent: "partial" as const,
}));
