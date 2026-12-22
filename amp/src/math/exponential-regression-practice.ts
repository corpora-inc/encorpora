import { chainFamily, dispatch, pick } from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { lineTable } from "./scene/author";
import {
  gradeStructuredWork,
  gradingFits,
  normalizeStructuredWork,
  structuralProblem,
  type StructuredWorkResponse,
  type WorkGrading,
} from "./structured-work";
import { choiceTask, need } from "./test-gaps/kit";
import { defineAxis, type Random } from "./variation/axes";

/**
 * Exponential regression, y = ab^x fitted to a table (S-ID.B.6a; Regents
 * Algebra II, STAAR Algebra I, AP Precalculus). A graphing calculator fits a
 * line to the natural logarithms of the y-values. The table prints those
 * logarithms, so any calculator that has e^x can do the same work.
 */
const common = {
  version: 1,
  skillId: "regression-interpretation",
  gradeBand: "9–12",
  requiredFigureCapability: "scenes-v1",
} as const;
export const exponentialRegressionFitTemplate: TemplateMetadata = {
  ...common,
  id: "exponential-regression-fit",
  title: "Find an exponential regression equation",
  difficultyOffset: 0.8,
  requiredResponseCapability: "structured-work-v1",
  description:
    "Fit an exponential equation to a table of data and round its two numbers. Then use the equation to predict.",
};
export const exponentialRegressionChoiceTemplate: TemplateMetadata = {
  ...common,
  id: "exponential-regression-choice",
  title: "Choose the exponential model of a table",
  difficultyOffset: 0.3,
  requiredResponseCapability: "single-choice-v1",
  description:
    "Choose the exponential equation that fits a table of data, or the value it predicts.",
};

const STORIES = [
  { x: "days since a post went up", y: "people who shared it", grows: true },
  {
    x: "weeks since a pond was cleaned",
    y: "square meters covered by lilies",
    grows: true,
  },
  {
    x: "hours since a culture was started",
    y: "thousands of cells in it",
    grows: true,
  },
  {
    x: "years since a park opened",
    y: "hundreds of visitors in a week",
    grows: true,
  },
  {
    x: "minutes since a drink was poured",
    y: "degrees above room temperature",
    grows: false,
  },
  {
    x: "years since a van was bought",
    y: "its value in thousands of dollars",
    grows: false,
  },
  {
    x: "hours since a dose was taken",
    y: "milligrams left in the blood",
    grows: false,
  },
] as const;
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const places = (v: number, n: number) =>
  (Math.round(v * 10 ** n + 1e-9) / 10 ** n).toFixed(n);
/** Least squares on (x, ln y): the b and a of y = ab^x. */
export function fitExponential(xs: number[], logs: number[]) {
  const mx = sum(xs) / xs.length;
  const ml = sum(logs) / logs.length;
  const m =
    sum(xs.map((x, i) => (x - mx) * (logs[i]! - ml))) /
    sum(xs.map((x) => (x - mx) ** 2));
  return { a: Math.exp(ml - m * mx), b: Math.exp(m), m, mx, ml };
}
/** Far enough from a tie that a rounded logarithm cannot change it. */
const clear = (v: number, w: number, n: number) => {
  const part = (Math.abs(v) * 10 ** n) % 1;
  return places(v, n) === places(w, n) && Math.abs(part - 0.5) > 0.04;
};

function data(r: Random) {
  const s = pick(r, STORIES);
  const n = r(5, 6);
  const xs = Array.from({ length: n }, (_, i) => i);
  const b = s.grows ? r(118, 175) / 100 : r(55, 88) / 100;
  const a = s.grows ? r(30, 95) / 10 : r(300, 900) / 10;
  const ys = xs.map(
    (x) => Math.round(10 * a * b ** x * (1 + r(-60, 60) / 1000)) / 10,
  );
  need(ys.every((y, i) => y >= 1 && (i === 0 || y > ys[i - 1]! === s.grows)));
  const exact = fitExponential(xs, ys.map(Math.log));
  const logs = ys.map((y) => Number(Math.log(y).toFixed(4)));
  const typed = fitExponential(xs, logs);
  need(clear(exact.b, typed.b, 2) && clear(exact.a, typed.a, 1));
  const [A, B] = [Number(places(exact.a, 1)), Number(places(exact.b, 2))];
  // It is a real fit: no line through the points is as good.
  need(Math.abs(B - 1) >= 0.12);
  const at = n + r(1, 3);
  const ahead = A * B ** at;
  need(ahead >= 2 && ahead < 900 && Math.abs((ahead % 1) - 0.5) > 0.02);
  return { s, n, xs, ys, logs, typed, A, B, at, ahead: Math.round(ahead) };
}
const eq = (a: string, b: string) => `$y = ${a}(${b})^x$`;
const rows = (d: ReturnType<typeof data>, withLogs: boolean) => ({
  kind: "scene" as const,
  scene: lineTable([
    ["x", ...d.xs.map(String)],
    ["y", ...d.ys.map(String)],
    ...(withLogs ? [["ln y", ...d.logs.map((v) => v.toFixed(4))]] : []),
  ]).scene(),
});
const steps = (d: ReturnType<typeof data>) => [
  `A calculator does exponential regression by fitting a line to the points $(x, \\ln y)$. The line is $\\ln y = \\ln a + x \\ln b$.`,
  `The slope of that line is about $${d.typed.m.toFixed(4)}$. So $b = e^{${d.typed.m.toFixed(4)}} \\approx ${places(d.B, 2)}$.`,
  `The line passes through the means, $${d.typed.mx}$ and $${d.typed.ml.toFixed(4)}$. So $\\ln a = ${d.typed.ml.toFixed(4)} ${d.typed.m > 0 ? "-" : "+"} ${Math.abs(d.typed.m).toFixed(4)} \\times ${d.typed.mx}$, and $a \\approx ${places(d.A, 1)}$.`,
];

export const exponentialRegressionFit = chainFamily({
  template: exponentialRegressionFitTemplate,
  axes: {},
  model: data,
  variant: (d) => (d.s.grows ? "growth" : "decay"),
  render: (d) => {
    const number = (label: string) => ({ kind: "number" as const, label });
    const response: StructuredWorkResponse = {
      kind: "structured-work",
      label: "Your results",
      layout: "steps",
      mode: "build",
      banks: [],
      rows: [
        {
          id: "r1",
          label: "$a$, to the nearest tenth",
          fields: [number("Number a")],
        },
        {
          id: "r2",
          label: "$b$, to the nearest hundredth",
          fields: [number("Number b")],
        },
        {
          id: "r3",
          label: `Prediction for $x = ${d.at}$, to the nearest whole number`,
          fields: [number("Predicted y")],
        },
      ],
    };
    const values = [`${d.A}`, `${d.B}`, `${d.ahead}`];
    const workGrading: WorkGrading = {
      mode: "fields",
      fields: values.map((value) => [{ kind: "number", value }]),
    };
    const answer = JSON.stringify(values.map((v) => [v]));
    const problem = structuralProblem(response);
    if (problem) throw new Error(problem);
    if (
      !gradingFits(response, workGrading) ||
      normalizeStructuredWork(response, answer) !== answer ||
      !gradeStructuredWork(response, workGrading, answer)
    )
      throw new Error(`Answer key is not credited: ${answer}`);
    return {
      prompt: `The table shows $x$, the ${d.s.x}, and $y$, the ${d.s.y}. Use exponential regression to find the equation $y = ab^x$. Round $a$ to the nearest tenth and $b$ to the nearest hundredth. Then use your rounded equation to predict $y$ for $x = ${d.at}$. The row $\\ln y$ is there if your calculator has no regression: fit a line to $x$ and $\\ln y$.`,
      response,
      workGrading,
      answer,
      hint: `Enter $x$ and $y$ as two lists and choose exponential regression. Without it, find the line of best fit for the points $(0, ${d.logs[0]!.toFixed(4)})$, $(1, ${d.logs[1]!.toFixed(4)})$ and so on. Then $b$ is $e$ to the power of its slope.`,
      explanation: [
        ...steps(d),
        `The equation is ${eq(places(d.A, 1), places(d.B, 2))}. For $x = ${d.at}$ it gives $${places(d.A, 1)}(${places(d.B, 2)})^{${d.at}} \\approx ${d.ahead}$.`,
      ],
      figure: rows(d, true),
    };
  },
});

export const exponentialRegressionChoice = chainFamily({
  template: exponentialRegressionChoiceTemplate,
  axes: { ask: defineAxis("ask", ["equation", "predict"]) },
  model: data,
  variant: (d) => (d.s.grows ? "growth" : "decay"),
  render: (d, { ask }, r) => {
    const lead = `The table shows $x$, the ${d.s.x}, and $y$, the ${d.s.y}.`;
    if (ask === "equation") {
      const [a, b] = [places(d.A, 1), places(d.B, 2)];
      const turned = places(1 / d.B, 2);
      const far = places(d.A * (r(0, 1) ? 2 : 0.5), 1);
      return choiceTask(r, {
        prompt: `${lead} Which equation is the best exponential model for the data?`,
        correct: eq(a, b),
        keep: true,
        wrong: [
          {
            label: eq(a, turned),
            feedback: `For $x = 1$ this gives about ${places(d.A * Number(turned), 1)}. The table goes ${d.s.grows ? "up" : "down"} from ${d.ys[0]} to ${d.ys[1]}.`,
          },
          {
            label: eq(far, b),
            feedback: `For $x = 0$ this gives ${far}. The table has ${d.ys[0]}.`,
          },
          {
            label: eq(far, turned),
            feedback: `For $x = 0$ this gives ${far}, but the table has ${d.ys[0]}. It also goes the wrong way.`,
          },
        ],
        hint: `For $x = 0$, $b^x$ is 1, so the equation gives $a$. Compare with ${d.ys[0]} in the table. Then divide ${d.ys[2]} by ${d.ys[1]} to see how the values change.`,
        explanation: [
          `For $x = 0$ the model gives $a$, so $a$ should be near ${d.ys[0]}.`,
          `Each step in $x$ multiplies $y$ by about the same number. For example, $${d.ys[2]} \\div ${d.ys[1]} \\approx ${places(d.ys[2]! / d.ys[1]!, 2)}$. So $b$ should be ${d.s.grows ? "more" : "less"} than 1 and near ${b}.`,
          `Exponential regression on a calculator gives ${eq(a, b)}.`,
        ],
        figure: rows(d, false),
      });
    }
    const v = d.ahead;
    const last = d.ys.at(-1)!;
    const line = Math.round(last + (d.at - d.n + 1) * (last - d.ys.at(-2)!));
    const label = (w: number) => `About ${w}`;
    const pool = [
      [
        line,
        `This goes on by equal steps, as a line does. The data change by equal factors.`,
      ],
      [
        Math.round(d.A * d.B ** (d.at - 2)),
        `This is the value for $x = ${d.at - 2}$.`,
      ],
      [
        Math.round(d.A * d.B ** (d.at + 2)),
        `This is the value for $x = ${d.at + 2}$.`,
      ],
      [
        Math.round(d.A * d.B * d.at),
        `This multiplies by ${d.at}. The exponent means repeated multiplying.`,
      ],
      [
        Math.round(v * (d.s.grows ? 1.9 : 0.5)),
        `The model does not ${d.s.grows ? "grow" : "fall"} that fast.`,
      ],
      [
        Math.round(v * (d.s.grows ? 0.5 : 1.9)),
        `The model ${d.s.grows ? "grows" : "falls"} faster than that.`,
      ],
    ] as const;
    const kept: number[] = [];
    const wrong = pool
      .filter(([w]) => {
        const ok =
          w > 0 &&
          [v, ...kept].every(
            (u) => Math.max(u / w, w / u) >= 1.22 && Math.abs(u - w) >= 2,
          );
        if (ok) kept.push(w);
        return ok;
      })
      .map(([w, feedback]) => ({ label: label(w), feedback }));
    need(wrong.length >= 3);
    return choiceTask(r, {
      prompt: `${lead} An exponential regression model $y = ab^x$ is fitted to the data. What does the model predict for $x = ${d.at}$?`,
      correct: label(v),
      wrong,
      hint: `The values start near ${d.ys[0]}. About what number is each value multiplied by to get the next? Go on multiplying from ${last} until $x = ${d.at}$.`,
      explanation: [
        `Exponential regression gives ${eq(places(d.A, 1), places(d.B, 2))}, with numbers rounded.`,
        `For $x = ${d.at}$: $${places(d.A, 1)}(${places(d.B, 2)})^{${d.at}} \\approx ${v}$.`,
        `As a check, start from ${last} at $x = ${d.xs.at(-1)}$ and multiply by about ${places(d.B, 2)}, ${d.at - d.xs.at(-1)!} times.`,
      ],
      figure: rows(d, false),
    });
  },
});

export const exponentialRegressionTemplates = [
  exponentialRegressionFitTemplate,
  exponentialRegressionChoiceTemplate,
] as const;
export const generateExponentialRegression = dispatch(
  exponentialRegressionTemplates,
  {
    "exponential-regression-fit": (seed) =>
      exponentialRegressionFit.generate(seed).problem,
    "exponential-regression-choice": (seed) =>
      exponentialRegressionChoice.generate(seed).problem,
  },
);
