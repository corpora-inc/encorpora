import {
  chainFamily,
  choiceSurface,
  decimalText,
  dispatch,
  pick,
} from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { need } from "./curriculum-gap-kit";
import { shuffle } from "./distribution-practice";
import { leastSquares } from "./distribution-shape-fit-practice";
import { graph } from "./scene/author";
import type { Point } from "./scene/base";
import { defineAxis, type Random } from "./variation/axes";

/**
 * From a drawn trend line to its equation or its slope (8.SP.A.3). No point
 * of the line is marked: the learner reads the line against the grid.
 */
export const trendLineEquationTemplate: TemplateMetadata = {
  id: "trend-line-equation",
  version: 1,
  title: "Choose the equation or slope of a trend line",
  skillId: "scatterplots",
  gradeBand: "6–8",
  difficultyOffset: 0.2,
  requiredResponseCapability: "single-choice-v1",
  requiredFigureCapability: "scenes-v1",
  description:
    "Look at a scatterplot with its line of best fit drawn and no points of the line marked. Choose the equation that matches the line, or the best estimate of its slope.",
};

const axes = {
  ask: defineAxis("ask", ["equation", "slope"], { weights: [3, 2] }),
  /** Wrong equations: the four sign pairs, or slope and intercept misread. */
  recipe: defineAxis("recipe", ["signs", "roles"]),
};
/** Slopes in tenths. */
const SLOPES = [4, 5, 6, 8, 12, 15, 18, 20, 25, 30];

const dec = (tenths: number) => decimalText(tenths, 10);
/** A signed tenth in words around the math: true minus sign in TeX. */
const math = (tenths: number) => `$${dec(tenths)}$`;
const equation = (m: number, b: number) => {
  const slope = Math.abs(m) === 10 ? (m < 0 ? "-" : "") : dec(m);
  const tail = b === 0 ? "" : b < 0 ? ` - ${dec(-b)}` : ` + ${dec(b)}`;
  return `$y = ${slope}x${tail}$`;
};

function cloud(r: Random, m: number, b: number, span: number): Point[] {
  const xs = shuffle(
    r,
    Array.from({ length: 18 }, (_, i) => (i + 1) / 2),
  )
    .slice(0, 10)
    .sort((p, q) => p - q);
  const signs = shuffle(r, [1, 1, 1, 1, 1, -1, -1, -1, -1, -1]);
  // The ends stay balanced, so the drawn line is a fair fit.
  need(signs[0] !== signs[1] && signs[8] !== signs[9]);
  return xs.map((x, i) => {
    const off = (signs[i]! * span * r(30, 90)) / 1000;
    return [x, Math.round(10 * ((m * x + b) / 10 + off)) / 10];
  });
}

export const trendLineEquation = chainFamily({
  template: trendLineEquationTemplate,
  axes,
  model: (r) => {
    const m = pick(r, SLOPES) * (r(0, 1) ? 1 : -1);
    const b = 10 * r(1, 14) * (r(0, 1) ? 1 : -1);
    // Values of the line at both edges of the graph.
    const left = b / 10;
    const right = m + left;
    const low = Math.min(left, right, 0);
    const high = Math.max(left, right, 0);
    const step = high - low > 24 ? 5 : high - low > 11 ? 2 : 1;
    const y: Point = [
      step * (Math.floor(low / step) - 1),
      step * (Math.ceil(high / step) + 1),
    ];
    const span = y[1] - y[0];
    // The intercept and the slope can both be seen.
    need(Math.abs(left) >= 1.5 * step && Math.abs(m) >= 0.2 * span);
    need(Math.abs(b) !== Math.abs(m));
    const points = cloud(r, m, b, span);
    need(points.every(([, v]) => v > y[0] && v < y[1]));
    // The drawn line is close to the least-squares line of its own points.
    const best = leastSquares(points);
    need(Math.abs(10 * best.m - m) <= 0.12 * Math.abs(m));
    need(Math.abs(best.b - left) <= 0.06 * span);
    return { m, b, step, y, points };
  },
  variant: ({ m, b }) =>
    `${m > 0 ? "rises" : "falls"}-${b > 0 ? "above" : "below"}`,
  render: ({ m, b, step, y, points }, ax, r) => {
    const right = m + b / 10;
    const figure = {
      kind: "scene" as const,
      scene: graph({
        x: [0, 10],
        y,
        grid: [1, step],
        // Every second unit: the line covers labels that stand closer.
        tick: [2, step],
        axisNames: ["x", "y"],
        aspect: 7.5 / (y[1] - y[0]),
      })
        .scatter(points, { m: m / 10, b: b / 10 })
        .scene({ width: 340, maxHeight: 320 }),
    };
    const rises = m > 0;
    const read = `Look where the line crosses the $y$-axis: at about ${math(b)}. That is the $y$-intercept.`;
    const slopeStep = `From $x = 0$ to $x = 10$ the line goes from about ${math(b)} to about ${math(10 * right)}. The change in $y$ is ${math(10 * m)} and the change in $x$ is $10$, so the slope is about ${math(m)}.`;
    if (ax.ask === "equation") {
      const flip = `The line ${rises ? "rises" : "falls"} from left to right, so its slope must be ${rises ? "positive" : "negative"}.`;
      const side = `The line crosses the $y$-axis ${b > 0 ? "above" : "below"} $0$, so the $y$-intercept must be ${b > 0 ? "positive" : "negative"}.`;
      const options =
        ax.recipe === "signs"
          ? [
              { label: equation(m, b), correct: true as const },
              { label: equation(-m, b), feedback: flip },
              { label: equation(m, -b), feedback: side },
              { label: equation(-m, -b), feedback: `${flip} ${side}` },
            ]
          : [
              { label: equation(m, b), correct: true as const },
              {
                label: equation(b, m),
                feedback: `This puts the $y$-intercept in place of the slope. In $y = mx + b$, the number multiplying $x$ is the slope.`,
              },
              { label: equation(-m, b), feedback: flip },
              { label: equation(m, -b), feedback: side },
            ];
      const s = choiceSurface(r, {
        prompt: `The scatterplot shows ${points.length} data points and a line of best fit. Which equation could be the equation of the line?`,
        options,
        hint: `Two facts about the line decide it: where it crosses the $y$-axis, and whether it goes up or down as $x$ goes from $0$ to $10$. Compare both with each equation.`,
        explanation: [
          `In $y = mx + b$, the number $b$ is the $y$-intercept and the number $m$ is the slope.`,
          read,
          slopeStep,
          `The equation is ${equation(m, b)}.`,
        ],
      });
      return s && { ...s, figure };
    }
    // Rise and run turned over, to a tenth.
    const turned = (m < 0 ? -1 : 1) * Math.round(100 / Math.abs(m));
    const options = [
      { label: math(m), correct: true as const },
      {
        label: math(-m),
        feedback: `The line ${rises ? "rises" : "falls"} from left to right, so its slope is ${rises ? "positive" : "negative"}.`,
      },
      ...(Math.max(turned / m, m / turned) >= 1.5
        ? [
            {
              label: math(turned),
              feedback: `This divides the change in $x$ by the change in $y$. Slope is the change in $y$ divided by the change in $x$.`,
            },
          ]
        : []),
      {
        label: math(b),
        feedback: `This is where the line crosses the $y$-axis. Slope tells how much $y$ changes when $x$ goes up by 1.`,
      },
      {
        label: math(3 * m),
        feedback: `This is too steep. Read the line at two places far apart and divide the change in $y$ by the change in $x$.`,
      },
    ];
    const shown = options.slice(0, 4);
    const sizes = shown.map((o) => Number(o.label.slice(1, -1)));
    need(
      sizes.every(
        (v, i) =>
          i === 0 ||
          v * sizes[0]! < 0 ||
          Math.max(v / sizes[0]!, sizes[0]! / v) >= 1.4,
      ),
    );
    const s = choiceSurface(r, {
      prompt: `The scatterplot shows ${points.length} data points and a line of best fit. Which is closest to the slope of the line?`,
      options: shown,
      hint: `Read the line, not the points, at $x = 0$ and at $x = 10$. How much does $y$ change over those 10 units?`,
      explanation: [
        `Slope is the change in $y$ divided by the change in $x$. Choose two places on the line that are far apart.`,
        slopeStep,
        `The line ${rises ? "rises, so the slope is positive" : "falls, so the slope is negative"}. The closest choice is ${math(m)}.`,
      ],
    });
    return s && { ...s, figure };
  },
});

export const trendLineEquationTemplates = [trendLineEquationTemplate] as const;
export const generateTrendLineEquation = dispatch(trendLineEquationTemplates, {
  "trend-line-equation": (seed) => trendLineEquation.generate(seed).problem,
});
