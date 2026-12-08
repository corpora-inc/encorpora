import type { ProblemMethod } from "./problem-lessons";

export const structureTestMethods: Record<string, ProblemMethod> = {
  "area-factor-meaning": {
    goal: "Identify the missing side length in a rectangle's area product.",
    intuition:
      "A rectangle's area is its length multiplied by its width. Dividing by one side length leaves the other side length.",
    method: [
      "Match the stated dimension to a factor, one of the expressions being multiplied in the area rule.",
      "Divide the area by that dimension. The other factor gives the requested side length.",
      "Check that both dimensions are positive on the stated domain, the allowed input values. Express the answer in length units.",
    ],
    watch:
      "The order of the factors does not identify length and width. Use the given dimension. Adding factors does not find a side length.",
  },
  "initial-value-visible": {
    goal: "Choose an exponential rule that displays its value at zero as the coefficient.",
    intuition:
      "The coefficient multiplies the power. When the exponent is zero, a positive base gives a power of 1, leaving the coefficient alone.",
    method: [
      "Find the exponent, the expression written above the base, in each rule.",
      "Replace the input with zero. Check whether the exponent becomes zero without an extra shift.",
      "Select the rule whose coefficient alone gives the initial value. The other rules can be equivalent without displaying that value directly.",
    ],
    watch:
      "The largest coefficient need not be the initial value. A shifted exponent changes the multiplier at the starting input.",
  },
};
