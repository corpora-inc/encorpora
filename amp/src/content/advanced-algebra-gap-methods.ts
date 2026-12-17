import type { ProblemMethod } from "./problem-lessons";

const clearSquare: ProblemMethod = {
  goal: "Undo scaling and shifts to solve a square equation.",
  intuition:
    "Squaring multiplies a number by itself. Two opposite nonzero inputs have the same square, so a positive isolated square gives two real roots.",
  method: [
    "Subtract any outside constant from both sides. Undo multiplication by dividing, or undo division by multiplying.",
    "Take the square root of the isolated value. Include both its positive and negative forms when all solutions are requested.",
    "If only one listed input is requested, substitute each candidate into the original equation.",
  ],
  watch:
    "Taking a square root before undoing a shift or scaling does not isolate the input.",
};
const negativePower: ProblemMethod = {
  goal: "Recognize an expression equal to a negative power.",
  intuition:
    "A negative exponent means take the reciprocal, or 1 divided by the corresponding positive power. It does not change a positive base into a negative number.",
  method: [
    "Keep the base's sign separate from the exponent's sign. Rewrite a negative power as 1 divided by a positive power.",
    "For a product with the same base, add the signed exponents. For a power raised to a power, multiply the exponents.",
    "Compare the exact values. Equivalent expressions need not look alike.",
  ],
  watch:
    "A negative base and a negative exponent mean different things. Parentheses determine whether a minus sign is raised to the power.",
};
const monomials: ProblemMethod = {
  goal: "Combine powers and write an equivalent expression with positive exponents.",
  intuition:
    "A monomial is a product of a number and powers of variables. That numerical factor is its coefficient. Work with it and each variable's powers separately.",
  method: [
    "Apply an outside power to every factor inside its parentheses, including the coefficient. Multiply nested exponents.",
    "Multiply or divide coefficients. Add exponents for a product with matching bases; subtract bottom exponents for a quotient.",
    "Move negative powers across the fraction bar and change their exponent signs. Omit zero powers because each variable is nonzero.",
  ],
  watch:
    "Keep a trailing factor outside the parentheses when applying a power. A negative outer power inverts the coefficient as well as the variable factors.",
};

export const advancedAlgebraGapMethods: Record<string, ProblemMethod> = {
  "absolute-output-difference": {
    goal: "Find an input from the difference of two function outputs.",
    intuition:
      "Absolute value is distance from zero, so opposite numbers have the same absolute value. Evaluate the known output before solving for the other input.",
    method: [
      "Combine like terms inside the bars, then substitute the known input and evaluate its output.",
      "Subtract the stated difference from that output. Undo any outside shift and multiplier to isolate the absolute value.",
      "Set the inside expression equal to both signs of the isolated value. Check the listed inputs in the original condition.",
    ],
    watch:
      "An output is not its input. A question asking for one listed input can have another valid input that is not listed.",
  },
  "clear-square-coefficient": clearSquare,
  "clear-square-denominator": clearSquare,
  "clear-square-function": clearSquare,
  "exponential-symbolic-intercept": {
    goal: "Find the vertical-axis intercept from an exponential rule.",
    intuition:
      "An intercept is where a graph meets an axis. On the vertical axis the horizontal coordinate is zero, so evaluate the function at zero. The coefficient is the number multiplying the power.",
    method: [
      "Substitute zero for the input. A positive nonzero base raised to the zero power equals 1.",
      "Multiply by the signed coefficient and add the outside shift.",
      "Write an ordered pair with zero first and the calculated output second.",
    ],
    watch:
      "The outside shift alone is not the intercept. Include the coefficient, with its sign.",
  },
  "negative-power-products": negativePower,
  "negative-power-reciprocal": negativePower,
  "monomial-denominator-power": monomials,
  "monomial-power-product": monomials,
  "monomial-product": monomials,
  "monomial-quotient": monomials,
};
