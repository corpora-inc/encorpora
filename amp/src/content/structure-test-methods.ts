import type { ProblemMethod } from "./problem-lessons";

export const structureTestMethods: Record<string, ProblemMethod> = {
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
