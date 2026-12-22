import type { FacetMapping } from "./coverage";
import { workContent } from "./structured-work-lesson-kit";

const shared = {
  intuition:
    "Some amounts change by the same factor at each step. A pond may have 5, then 7.5, then 11.25 square meters of lilies. Each number is 1.5 times the one before. The rule is $y = 5(1.5)^x$, where the small $x$ tells how many times to multiply by 1.5. Real data are not so exact, so no rule hits every point. The best rule comes close to all of them. Finding it is called exponential regression.",
  principle:
    "An exponential model has the form $y = ab^x$ with $a \\ne 0$, $b > 0$ and $b \\ne 1$. Here $a$ is the value at $x = 0$, and $b$ is the factor for each step of 1 in $x$. For positive data, exponential regression fits a line to the points $(x, \\ln y)$. If the line has slope $m$ and intercept $c$, then $b = e^m$ and $a = e^c$.",
  formal:
    "Taking the natural logarithm of $y = ab^x$ gives $\\ln y = \\ln a + x \\ln b$. The natural logarithm of a number, written $\\ln$, is the power of $e \\approx 2.718$ that gives the number. So an exponential curve turns into a line with slope $\\ln b$ and intercept $\\ln a$. A regression calculator fits that line and turns it back.",
  terms: ["exponential-function", "natural-logarithm"],
};
/** Exponential equations fitted to tables. */
export const exponentialRegressionContent = workContent([
  {
    ...shared,
    id: "exponential-regression-fit",
    title: "Find an exponential regression equation",
    goal: "Find the exponential equation that fits a table, round its numbers, and use it to predict.",
    summary:
      "Data that grow or shrink by about the same factor at each step follow an exponential rule. A calculator can find the rule that comes closest to all the points. It gives two numbers: where the rule starts and the factor for each step.",
    objectives: [
      "Find $a$ and $b$ of $y = ab^x$ from a table with a calculator.",
      "Round as asked and use the equation to predict.",
    ],
    method: [
      "Enter the $x$-values and the $y$-values as two lists.",
      "Choose exponential regression. The calculator gives $a$ and $b$.",
      "Without that command, find the line of best fit for $x$ and $\\ln y$. Raise $e$ to its slope to get $b$, and to its intercept to get $a$.",
      "Round as the question says. Write the equation.",
      "To predict, put the new $x$ into the equation. Work out the power first, then multiply by $a$.",
    ],
    watch:
      "Do not multiply $a$ by $b$ first. In $a(b)^x$ only $b$ is raised to the power.",
    example: {
      prompt:
        "The table has $x$: 0, 1, 2, 3 and $y$: 4.0, 5.9, 9.1, 13.4. Find $y = ab^x$ with $a$ to the nearest tenth and $b$ to the nearest hundredth. Then predict $y$ for $x = 5$.",
      steps: [
        "The values of $\\ln y$ are about 1.3863, 1.7750, 2.2083 and 2.5953.",
        "The line of best fit for $x$ and $\\ln y$ has a slope of about 0.4060. So $b = e^{0.4060} \\approx 1.50$.",
        "The mean of $x$ is 1.5, and the mean of $\\ln y$ is about 1.9912. The intercept is $1.9912 - 0.4060 \\times 1.5 \\approx 1.3822$. So $a = e^{1.3822} \\approx 4.0$.",
        "The equation is $y = 4.0(1.50)^x$. For $x = 5$: $1.50^5 \\approx 7.594$, and $4.0 \\times 7.594 \\approx 30.4$.",
      ],
      answer: "$y = 4.0(1.50)^x$, and about 30 for $x = 5$",
    },
    methodTitle: "Fit, round, predict",
    methodText: [
      "Look at the table first. If the values go up, $b$ must be more than 1. If they go down, it must be between 0 and 1.",
      "The number $a$ should be near the value for $x = 0$. If yours is not, check the lists you entered.",
    ],
    pitfalls: [
      "Choosing linear regression for data that change by a factor.",
      "Rounding to the wrong place.",
      "Trusting a prediction far past the data. The pattern may not go on.",
    ],
    parentGuide:
      "Pour a hot drink and write down its temperature every five minutes. Ask your learner whether it falls by equal amounts or by equal factors.",
  },
  {
    ...shared,
    id: "exponential-regression-choice",
    title: "Choose the exponential model of a table",
    goal: "Choose the exponential equation that fits a table of data, or the value it predicts.",
    summary:
      "Data that grow or shrink by about the same factor at each step follow an exponential rule. Two facts pick out the right rule. One is the value at the start. The other is the factor from one step to the next.",
    objectives: [
      "Match the start value and the factor of an equation with a table.",
      "Predict by going on with the same factor.",
    ],
    method: [
      "Find the value for $x = 0$. It should be near $a$.",
      "Divide a value by the one before it. The result should be near $b$.",
      "Choose the equation where both agree.",
      "To predict, raise $b$ to the new $x$ and multiply by $a$.",
    ],
    watch:
      "Going down means that $b$ is less than 1. It does not mean that $b$ is negative.",
    example: {
      prompt:
        "The table has $x$: 0, 1, 2, 3 and $y$: 80.2, 63.9, 51.4, 40.8. Which model fits best: $y = 80(0.80)^x$, $y = 80(1.25)^x$ or $y = 40(0.80)^x$?",
      steps: [
        "For $x = 0$ the power is 1, so each model gives its first number. The table has 80.2, so $y = 40(0.80)^x$ is out.",
        "Divide: $63.9 \\div 80.2 \\approx 0.80$. Each value is about 0.80 times the one before.",
        "The model with 1.25 goes up, but the table goes down.",
      ],
      answer: "$y = 80(0.80)^x$",
    },
    methodTitle: "Start and factor",
    methodText: [
      "The start value and the factor are enough to rule out models that do not fit.",
      "A regression command on a graphing calculator finds both numbers from all the points at once.",
    ],
    pitfalls: [
      "Subtracting neighbors instead of dividing them.",
      "Going on in a straight line from the last two points.",
      "Using $b$ times $x$ instead of $b$ to the power $x$.",
    ],
    parentGuide:
      "Fold a sheet of paper again and again, and count the layers after each fold. Ask what each number is multiplied by, and predict the next.",
  },
]);

export const exponentialRegressionFacetMappings: FacetMapping[] = [
  "exponential-regression-fit",
  "exponential-regression-choice",
].map((templateId) => ({
  templateId,
  facetId: "regression-interpretation.core",
  extent: "partial" as const,
}));
