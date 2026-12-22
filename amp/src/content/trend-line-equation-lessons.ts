import type { FacetMapping } from "./coverage";
import { chainLesson } from "./chain-lesson-kit";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

export const trendLineEquationMethods: Record<string, ProblemMethod> = {
  "trend-line-equation": {
    goal: "Read a line of best fit against the grid and choose its equation or its slope.",
    intuition:
      "A scatterplot shows pairs of numbers as points. A line of best fit is a straight line drawn close to the points, to show their pattern. The line has a steepness, called its slope. Slope tells how much $y$ changes when $x$ goes up by 1. The line also crosses the $y$-axis, the upright line where $x = 0$. The height where it crosses is called the $y$-intercept.",
    terms: ["line-of-best-fit", "slope", "y-intercept"],
    method: [
      "Find where the line crosses the $y$-axis. Above 0 the $y$-intercept is positive, and below 0 it is negative.",
      "See whether the line goes up or down from left to right. Up means a positive slope, and down means a negative slope.",
      "For the size of the slope, read the line at two places far apart. Divide the change in $y$ by the change in $x$.",
    ],
    watch:
      "Read the line, not the points around it. In $y = mx + b$, the number multiplying $x$ is the slope and the other number is the $y$-intercept.",
  },
};

export const trendLineEquationPrinciples: Record<string, string> = {
  "trend-line-equation":
    "The line $y = 2x + 3$ crosses the $y$-axis at 3 and goes up 2 for each 1 to the right. In general, $y = mx + b$ is the line with slope $m$ and $y$-intercept $b$. For two places $(x_1, y_1)$ and $(x_2, y_2)$ on the line, with $x_1 \\ne x_2$, the slope is $m = \\frac{y_2 - y_1}{x_2 - x_1}$.",
};

export const trendLineEquationLessons: Lesson[] = [
  chainLesson({
    id: "trend-line-equation-lesson",
    title: "From a trend line to its equation",
    summary:
      "A trend line shows the pattern in a scatterplot. Its equation needs two numbers: the height where the line crosses the $y$-axis, and how fast the line goes up or down.",
    templateIds: ["trend-line-equation"],
    objectives: [
      "Choose the equation of a drawn line of best fit from its slope and its crossing on the $y$-axis.",
      "Estimate the slope of a drawn line when none of its points are marked.",
    ],
    openingTitle: "Two things to see",
    opening: [
      "A scatterplot shows pairs of numbers as points. A line of best fit, also called a trend line, is a straight line that stays close to the points.",
      "First, look at the left edge, where $x = 0$. Say the line crosses the $y$-axis at 12. That height is called the $y$-intercept.",
      "Next, look at the right edge. Say the line is at 4 when $x = 10$. It went down 8 while $x$ went up 10. So it goes down $8 \\div 10 = 0.8$ for each 1 to the right. That number, with its sign, is called the slope: $-0.8$.",
      "Put the two together. Start at 12 and add $-0.8$ for each 1 in $x$: $y = -0.8x + 12$.",
    ],
    example: {
      prompt:
        "A line of best fit crosses the $y$-axis at about $-4$ and passes through a height of about 11 at $x = 10$. Which equation fits: $y = 1.5x - 4$, $y = 1.5x + 4$, $y = -1.5x - 4$ or $y = -4x + 1.5$?",
      steps: [
        "The line crosses the $y$-axis at $-4$, which is below 0. So the number added at the end must be $-4$. That leaves $y = 1.5x - 4$ and $y = -1.5x - 4$.",
        "The line goes up from left to right, from $-4$ to 11. So the slope must be positive.",
        "Check the size of the slope. The change in $y$ is $11 - (-4) = 15$ and the change in $x$ is 10, so the slope is $15 \\div 10 = 1.5$.",
      ],
      answer: "$y = 1.5x - 4$",
    },
    methodTitle: "Crossing, direction, steepness",
    method: [
      "Read the height where the line crosses the $y$-axis. This is the $y$-intercept.",
      "Decide the sign of the slope. A line that goes up from left to right has a positive slope, and one that goes down has a negative slope.",
      "Read the line at two places that are far apart. Divide the change in $y$ by the change in $x$. Places far apart make a small reading error matter less.",
    ],
    formalTitle: "Slope-intercept form",
    formal: [
      "A line that is not vertical has an equation $y = mx + b$. Here $m$ is the slope and $b$ is the $y$-intercept.",
      "If the line passes through $(x_1, y_1)$ and $(x_2, y_2)$ with $x_1 \\ne x_2$, then $m = \\frac{y_2 - y_1}{x_2 - x_1}$.",
      "A slope read from a graph is an estimate. The equation is a model of the data, so the points need not lie on it.",
    ],
    pitfalls: [
      "Reading the points instead of the line.",
      "Swapping the slope and the $y$-intercept.",
      "Dividing the change in $x$ by the change in $y$.",
    ],
    parentGuide:
      "Hold a pencil across a printed scatterplot so it follows the points. Ask where it crosses the left edge, and how far it goes up or down by the right edge.",
  }),
];

export const trendLineEquationFacetMappings: FacetMapping[] = [
  {
    templateId: "trend-line-equation",
    facetId: "scatterplots.8.SP.A.3",
    extent: "partial",
  },
];
