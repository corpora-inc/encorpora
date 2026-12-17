import type { ProblemMethod } from "./problem-lessons";

export const fractionalExpressionPairMethods: Record<string, ProblemMethod> = {
  "fractional-expression-pairs": {
    goal: "Choose two expressions that have the same value for every input.",
    intuition:
      "Equivalent expressions calculate the same result in different ways. Splitting multiplication across a sum and collecting matching terms preserve the value.",
    method: [
      "Distribute each outside fraction: multiply it by every term inside its parentheses, keeping each sign.",
      "Like terms have the same variable part. Add their coefficients, the numbers multiplying that part. Add constants separately.",
      "Compare the coefficient of each variable part and the constant in both expressions. Every coefficient must match.",
    ],
    watch:
      "Matching at one input is not enough. Do not combine constants with variable terms or multiply coefficients when adding like terms.",
  },
};
