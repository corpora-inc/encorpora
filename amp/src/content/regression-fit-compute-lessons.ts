import type { FacetMapping } from "./coverage";
import { workContent } from "./structured-work-lesson-kit";

/** A line of best fit and r computed from data. */
export const regressionFitComputeContent = workContent([
  {
    id: "regression-fit-compute",
    title: "A line of best fit and its correlation",
    goal: "From a table of data, find the line of best fit and the correlation coefficient $r$, and say what $r$ shows.",
    summary:
      "Points on a graph of real data rarely lie on one line. A line of best fit is the line that comes closest to all of them together. The correlation coefficient, written $r$, is a number from −1 to 1. It tells which way the points lean and how closely they follow a line. You can find both from how far each value is from its mean. A graphing calculator does the same work.",
    noLink: ["table", "change", "distance", "sign"],
    objectives: [
      "Find the slope, the intercept and $r$ from the distances of the data from their means.",
      "Read direction from the sign of $r$ and strength from its size.",
    ],
    intuition:
      "Suppose four students studied 1, 2, 4 and 5 hours and scored 60, 70, 75 and 95. More hours go with higher scores, so a line through the data rises. The mean, or average, is 3 hours and 75 points. The line of best fit always passes through that middle point. Its slope says how many points the score changes for each extra hour. The number $r$ is positive here because the line rises. It is near 1 because the points stay near the line.",
    terms: [
      "line-of-best-fit",
      "correlation-coefficient",
      "slope",
      "mean-average",
    ],
    method: [
      "Find the mean of $x$ and the mean of $y$. Write how far each value is from its mean, with signs.",
      "For each pair, multiply the two distances, and add the products. Divide by the sum of the squares of the $x$ distances. This is the slope $a$.",
      "The line passes through the two means. So multiply $a$ by the mean of $x$ and take that from the mean of $y$. This is $b$.",
      "For $r$, divide the same sum of products by a square root. Under the root, multiply the sum of the squared $x$ distances by the sum of the squared $y$ distances.",
      "Read $r$. Its sign gives the direction. A size near 1 means a strong linear association, and a size near 0 means a weak one.",
    ],
    watch:
      "Do not use a rounded $a$ to work out $b$. A small rounding error in the slope is multiplied by the mean of $x$ and can change $b$.",
    principle:
      "With means $\\bar{x}$ and $\\bar{y}$, the line of best fit $y = ax + b$ has $a = \\frac{\\sum (x - \\bar{x})(y - \\bar{y})}{\\sum (x - \\bar{x})^2}$ and $b = \\bar{y} - a\\bar{x}$. The correlation coefficient is $r = \\frac{\\sum (x - \\bar{x})(y - \\bar{y})}{\\sqrt{\\sum (x - \\bar{x})^2 \\sum (y - \\bar{y})^2}}$. The sign $\\sum$ means add over all the data pairs.",
    example: {
      prompt:
        "Hours studied, $x$: 1, 2, 4, 5. Test scores, $y$: 60, 70, 75, 95. Find the line of best fit $y = ax + b$ and $r$ to the nearest hundredth. What does $r$ show?",
      steps: [
        "The mean of $x$ is $12 \\div 4 = 3$. The mean of $y$ is $300 \\div 4 = 75$.",
        "The distances from the $x$ mean are $-2, -1, 1, 2$. The distances from the $y$ mean are $-15, -5, 0, 20$.",
        "Multiply the pairs of distances and add: $30 + 5 + 0 + 40 = 75$. The squares of the $x$ distances add to $4 + 1 + 1 + 4 = 10$. The squares of the $y$ distances add to $225 + 25 + 0 + 400 = 650$.",
        "The slope is $a = 75 \\div 10 = 7.5$. The line passes through $(3, 75)$, so $b = 75 - 7.5 \\times 3 = 52.5$.",
        "The coefficient is $r = \\frac{75}{\\sqrt{10 \\times 650}} \\approx 0.93$. Linear regression on a calculator gives the same three numbers.",
        "$r$ is positive and close to 1. So scores tend to rise with hours, and the points lie close to a line.",
      ],
      answer:
        "$y = 7.5x + 52.5$ and $r \\approx 0.93$, a strong linear association in which $y$ tends to increase with $x$",
    },
    methodTitle: "From distances to the line",
    methodText: [
      "Before you calculate, look at the table. Decide whether $y$ mostly goes up or down as $x$ goes up. The signs of $a$ and $r$ must both match what you see.",
      "After you calculate, check the line at the mean of $x$. It should give the mean of $y$, apart from rounding.",
      "For long lists of data, people use linear regression, a graphing calculator command that gives $a$, $b$ and $r$. On some calculators, $r$ appears only after a setting called diagnostics is turned on.",
    ],
    formal:
      "The line of best fit, also called the least-squares line, makes the sum of the squared residuals as small as possible. A residual is an actual $y$-value minus the $y$-value the line gives. The coefficient $r$ always lies from $-1$ to $1$. It equals $1$ or $-1$ only when every point is on one line that is not horizontal. An association, however strong, does not by itself show that one quantity causes the other.",
    pitfalls: [
      "Reading a large slope as a strong association. Slope depends on the units, but $r$ does not.",
      "Calling $r = -0.95$ weak because it is less than 0. Its size, 0.95, is what shows strength.",
      "Swapping the two lists. That fits $x$ from $y$ and gives a different line.",
    ],
    parentGuide:
      "Collect six pairs of numbers at home, such as the length and width of leaves. Ask your learner to predict the sign of $r$ before finding it.",
  },
]);

export const regressionFitComputeFacetMappings: FacetMapping[] = [
  "residuals-correlation.core",
  "residuals-correlation.HSS.ID.B.6",
  "residuals-correlation.HSS.ID.C.8",
].map((facetId) => ({
  templateId: "regression-fit-compute",
  facetId,
  extent: "partial" as const,
}));
