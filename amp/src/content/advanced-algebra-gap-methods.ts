import type { ProblemMethod } from "./problem-lessons";

export const advancedAlgebraGapMethods: Record<string, ProblemMethod> = {
  "absolute-output-difference": {
    goal: "Find an input from the difference of two function outputs.",
    intuition: "Absolute value is distance from zero, so opposite numbers have the same absolute value. Evaluate the known output before solving for the other input.",
    method: [
      "Combine like terms inside the bars, then substitute the known input and evaluate its output.",
      "Subtract the stated difference from that output. Undo any outside shift and multiplier to isolate the absolute value.",
      "Set the inside expression equal to both signs of the isolated value. Check the listed inputs in the original condition.",
    ],
    watch: "An output is not its input. A question asking for one listed input can have another valid input that is not listed.",
  },
};
