import type { ProblemMethod } from "./problem-lessons";

const percent: ProblemMethod = {
  goal: "Find the percentage change over a stated interval.",
  intuition:
    "An exponential model repeatedly multiplies by one factor. The exponent counts how many times to use that factor.",
  method: [
    "Express the requested interval in the model's time unit. Find the change in the exponent over that interval.",
    "Raise the base to that change to find the multiplier for the interval.",
    "For growth, subtract 1. For decay, subtract the multiplier from 1. Multiply by 100 to get a percentage.",
  ],
  watch:
    "The percentage remaining includes the original amount. A percentage increase or decrease measures only the change.",
};
const period: ProblemMethod = {
  goal: "Find the elapsed time for one multiplication by the base.",
  intuition:
    "Adding 1 to an exponent supplies one more factor of its base. For base 2, that doubles the amount.",
  method: [
    "Name the elapsed time with a letter. Set its increase in the exponent equal to 1.",
    "Solve by dividing by the coefficient of time, the number multiplying it in the exponent.",
    "Convert the answer from the model's time unit to the requested unit.",
  ],
  watch:
    "The exponent coefficient is the number of periods per time unit. Its reciprocal is the time per period.",
};
export const exponentialPeriodRateMethods: Record<string, ProblemMethod> = {
  "base-period": period,
  "doubling-period": period,
  "interval-percent": percent,
  "exact-unit-percent": percent,
  "approximate-unit-percent": {
    ...percent,
    watch:
      "Compute the root and percentage before rounding. Dividing a compounded percentage by the number of years is not exact.",
  },
  "monthly-base": {
    goal: "Rewrite an annual exponential model with a monthly factor.",
    intuition:
      "Twelve monthly multiplications must reproduce one annual multiplication. A twelfth root finds the monthly factor.",
    method: [
      "Identify the annual factor, including the original amount represented by 1.",
      "Take its twelfth root. Round that factor to the stated number of decimal places.",
      "Keep the starting amount. When time is in years, multiply it by 12 in the exponent to count months.",
    ],
    watch:
      "An effective annual rate includes compounding. Dividing it by 12 treats it as a nominal rate and changes the model.",
  },
};
