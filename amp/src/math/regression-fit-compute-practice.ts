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
import { defineAxis, type Random } from "./variation/axes";

/**
 * A line of best fit and its correlation coefficient from data
 * (HSS.ID.B.6, HSS.ID.C.8), then what r shows. The app's calculator has no
 * regression command and is not offered beside answers in several fields, so
 * the data are five or six pairs with whole-number means, the distances from
 * the means are in the table, and a, b and r are all exact short decimals.
 */
export const regressionFitComputeTemplate: TemplateMetadata = {
  id: "regression-fit-compute",
  version: 1,
  title: "Find a line of best fit and its correlation",
  skillId: "residuals-correlation",
  gradeBand: "9–12",
  requiredResponseCapability: "structured-work-v1",
  requiredFigureCapability: "scenes-v1",
  description:
    "From a table of five or six data pairs and their distances from the means, find the slope and intercept of the line of best fit and the correlation coefficient, and say what the coefficient shows.",
  glossaryNoLink: ["table", "change", "distance", "sign"],
};

interface Setting {
  x: string;
  y: string;
  things: string;
  /** Ranges of the two means, and the least and greatest value of y. */
  mx: [number, number];
  my: [number, number];
  ys: [number, number];
  /** Slope in tenths before the random steps. */
  slope: [number, number];
  /** The largest random step away from the line. */
  noise: number;
}
type Kind =
  "strong-positive" | "strong-negative" | "weak-positive" | "weak-negative";
const settings: Record<Kind, readonly Setting[]> = {
  "strong-positive": [
    {
      x: "the hours a student studied",
      y: "the student's test score",
      things: "students",
      mx: [4, 7],
      my: [60, 82],
      ys: [35, 100],
      slope: [18, 40],
      noise: 5,
    },
    {
      x: "the weeks since a seed was planted",
      y: "the height of the plant in centimeters",
      things: "plants",
      mx: [4, 8],
      my: [18, 35],
      ys: [2, 60],
      slope: [15, 35],
      noise: 4,
    },
    {
      x: "the age of a tree in years",
      y: "its height in feet",
      things: "trees",
      mx: [5, 12],
      my: [15, 32],
      ys: [3, 60],
      slope: [12, 26],
      noise: 4,
    },
    {
      x: "the number of people at a table",
      y: "the number of dumplings they ate",
      things: "tables",
      mx: [4, 7],
      my: [16, 30],
      ys: [2, 60],
      slope: [14, 35],
      noise: 4,
    },
  ],
  "strong-negative": [
    {
      x: "the age of a car in years",
      y: "its price in thousands of dollars",
      things: "used cars",
      mx: [4, 9],
      my: [15, 24],
      ys: [2, 45],
      slope: [-28, -12],
      noise: 4,
    },
    {
      x: "the height of a weather station in hundreds of meters",
      y: "its temperature in degrees Fahrenheit",
      things: "weather stations",
      mx: [6, 14],
      my: [42, 66],
      ys: [20, 90],
      slope: [-20, -11],
      noise: 3,
    },
    {
      x: "the hours a phone was in use",
      y: "the percent of battery left",
      things: "phones",
      mx: [4, 7],
      my: [48, 70],
      ys: [5, 98],
      slope: [-45, -25],
      noise: 5,
    },
  ],
  "weak-positive": [
    {
      x: "the number of letters in a student's first name",
      y: "the student's quiz score",
      things: "students",
      mx: [6, 8],
      my: [68, 85],
      ys: [45, 100],
      slope: [3, 12],
      noise: 9,
    },
    {
      x: "the number of pets in a home",
      y: "the number of books in the home",
      things: "homes",
      mx: [4, 6],
      my: [22, 45],
      ys: [3, 80],
      slope: [3, 12],
      noise: 9,
    },
  ],
  "weak-negative": [
    {
      x: "the minutes a student spent on the bus",
      y: "the student's quiz score",
      things: "students",
      mx: [10, 20],
      my: [68, 85],
      ys: [45, 100],
      slope: [-12, -3],
      noise: 9,
    },
    {
      x: "a player's shirt number",
      y: "the points the player scored this season",
      things: "players",
      mx: [8, 15],
      my: [20, 50],
      ys: [3, 80],
      slope: [-12, -3],
      noise: 9,
    },
  ],
};

const count: Record<number, string> = { 5: "five", 6: "six" };
const total = (v: number[]) => v.reduce((s, t) => s + t, 0);
/** The shortest decimal text of a value with at most two places. */
const decimal = (v: number) => String(+v.toFixed(2) + 0);
const short = (v: number) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-9;
/** A quick stream for the long search below, started from the item's own
 * stream so that a seed always finds the same data (mulberry32). */
function quick(start: number) {
  let state = start;
  return (low: number, high: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const unit = ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    return low + Math.floor(unit * (high - low + 1));
  };
}
/** Whole-number distances from a mean: distinct, in order, adding to 0. */
function spread(r: Random, n: number): number[] | null {
  const out: number[] = [];
  let sum = 0;
  while (out.length < n - 1) {
    const v = r(-5, 5);
    if (out.includes(v)) continue;
    out.push(v);
    sum += v;
  }
  if (Math.abs(sum) > 6 || out.includes(-sum)) return null;
  out.push(-sum);
  return out.sort((a, b) => a - b);
}

const shows: { id: string; kind: Kind | null; label: string }[] = [
  {
    id: "a",
    kind: "strong-positive",
    label:
      "A strong linear association: as $x$ increases, $y$ tends to increase",
  },
  {
    id: "b",
    kind: "strong-negative",
    label:
      "A strong linear association: as $x$ increases, $y$ tends to decrease",
  },
  {
    id: "c",
    kind: "weak-positive",
    label: "A weak linear association: as $x$ increases, $y$ tends to increase",
  },
  {
    id: "d",
    kind: "weak-negative",
    label: "A weak linear association: as $x$ increases, $y$ tends to decrease",
  },
  {
    id: "e",
    kind: null,
    label: "Proof that a change in $x$ causes the change in $y$",
  },
];

export const regressionFitCompute = chainFamily({
  template: regressionFitComputeTemplate,
  axes: {
    shape: defineAxis(
      "shape",
      [
        "strong-positive",
        "strong-negative",
        "weak-positive",
        "weak-negative",
      ] as const,
      { legacy: "strong-positive", weights: [3, 3, 2, 2] },
    ),
  },
  model: (r, axes) => {
    const s = pick(r, settings[axes.shape]);
    const n = r(5, 6);
    const mx = r(...s.mx);
    const my = r(...s.my);
    const strong = axes.shape.startsWith("strong");
    // The draw is repeated here, not by the family's own retries: exact short
    // decimals and the wanted strength together are rare.
    const q = quick(r(0, 1_000_000_000));
    for (let tries = 0; tries < 4000; tries++) {
      const dx = spread(q, n);
      if (!dx || mx + dx[0]! < 1) continue;
      const m = q(...s.slope) / 10;
      const dy = [0];
      for (let i = 1; i < n; i++) {
        dy.push(Math.round(m * dx[i]!) + q(-s.noise, s.noise));
        dy[0]! -= dy[i]!;
      }
      let [sxy, sxx, syy] = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        sxy += dx[i]! * dy[i]!;
        sxx += dx[i]! * dx[i]!;
        syy += dy[i]! * dy[i]!;
      }
      const root = Math.round(Math.sqrt(sxx * syy));
      if (root * root !== sxx * syy || sxx === syy) continue;
      const x = dx.map((v) => mx + v);
      const y = dy.map((v) => my + v);
      if (y.some((v) => v < s.ys[0] || v > s.ys[1])) continue;
      if (new Set(y).size < n - 1) continue;
      const a = sxy / sxx;
      const cor = sxy / root;
      const size = Math.abs(cor);
      if (strong ? size < 0.9 || size > 0.98 : size < 0.1 || size > 0.4)
        continue;
      if (cor > 0 !== axes.shape.endsWith("positive")) continue;
      if (!short(a) || !short(cor) || size === Math.abs(a)) continue;
      if (Math.abs(a) === 1) continue;
      const b = my - a * mx;
      if (Math.abs(b) < 0.5) continue;
      return {
        ...{ s, x, y, dx, dy, mx, my, sxy, sxx, syy, root, a, b, cor },
        shape: axes.shape,
      };
    }
    throw new Error("Need three retries");
  },
  variant: (m) => m.shape,
  render: (m) => {
    const { s, x, y, dx, dy, mx, my, sxy, sxx, syy, root } = m;
    const a = decimal(m.a);
    const b = decimal(m.b);
    const cor = decimal(m.cor);
    const key = shows.find((o) => o.kind === m.shape)!;
    const number = (caption: string) => ({
      kind: "number" as const,
      label: caption,
    });
    const response: StructuredWorkResponse = {
      kind: "structured-work",
      label: "Your results",
      layout: "steps",
      mode: "build",
      banks: [
        {
          id: "shows",
          label: "Meaning",
          options: shows.map(({ id, label }) => ({ id, label })),
        },
      ],
      rows: [
        {
          id: "r1",
          label: "Slope $a$",
          fields: [number("Slope a")],
        },
        {
          id: "r2",
          label: "Intercept $b$",
          fields: [number("Intercept b")],
        },
        {
          id: "r3",
          label: "Correlation coefficient $r$",
          fields: [number("Coefficient r")],
        },
        {
          id: "r4",
          label: "What $r$ shows",
          fields: [{ kind: "choice", label: "Meaning", bank: "shows" }],
        },
      ],
    };
    const workGrading: WorkGrading = {
      mode: "fields",
      fields: [
        [{ kind: "number", value: a }],
        [{ kind: "number", value: b }],
        [{ kind: "number", value: cor }],
        [{ kind: "choice", accept: [key.id] }],
      ],
    };
    const answer = JSON.stringify([[a], [b], [cor], [key.id]]);
    const problem = structuralProblem(response);
    if (problem) throw new Error(problem);
    if (
      !gradingFits(response, workGrading) ||
      normalizeStructuredWork(response, answer) !== answer ||
      !gradeStructuredWork(response, workGrading, answer)
    )
      throw new Error(`Answer key is not credited: ${answer}`);
    const strong = m.shape.startsWith("strong");
    const rises = m.cor > 0;
    const tail = m.b < 0 ? `- ${decimal(-m.b)}` : `+ ${b}`;
    const products = `\\sum (x - ${mx})(y - ${my})`;
    const squares = `\\sum (x - ${mx})^2`;
    return {
      prompt: `The table shows $x$, ${s.x}, and $y$, ${s.y}, for ${count[x.length]} ${s.things}, with the distance of each value from its mean. The means are $${mx}$ for $x$ and $${my}$ for $y$. Find the line of best fit, $y = ax + b$, and the correlation coefficient, $r$, as exact decimals. Then choose what $r$ shows. The sign $\\sum$ means add over all the pairs: $\\begin{aligned}a &= \\frac{${products}}{${squares}} \\\\[6pt] r &= \\frac{${products}}{\\sqrt{${squares} \\times \\sum (y - ${my})^2}}\\end{aligned}$`,
      figure: {
        kind: "scene",
        scene: lineTable([
          ["x", ...x.map(String)],
          ["y", ...y.map(String)],
          [`x - ${mx}`, ...dx.map(String)],
          [`y - ${my}`, ...dy.map(String)],
        ]).scene(),
      },
      response,
      workGrading,
      answer,
      hint: `Start with the slope. For each pair, multiply the distance from $${mx}$ by the distance from $${my}$, such as $${dx[0]}$ and $${dy[0]}$ for the first. Then add the ${x.length} products. What do the squares of the $x$ distances add to?`,
      explanation: [
        "The line of best fit makes the squares of the vertical gaps to the points add to as little as possible. The distances from the means give it. Linear regression on a graphing calculator gives the same numbers.",
        `For each pair, multiply the two distances, with their signs. The products add to $${sxy}$.`,
        `The squares of the $x$ distances add to $${sxx}$. The squares of the $y$ distances add to $${syy}$.`,
        `The slope is $a = \\frac{${sxy}}{${sxx}} = ${a}$.`,
        `The line of best fit always passes through the means, $(${mx}, ${my})$. So $b = ${my} - ${m.a < 0 ? `(${a})` : a} \\times ${mx} = ${b}$, and the line is $y = ${a}x ${tail}$.`,
        `The correlation coefficient is $r = \\frac{${sxy}}{\\sqrt{${sxx} \\times ${syy}}} = \\frac{${sxy}}{${root}} = ${cor}$.`,
        `The sign of $r$ is ${rises ? "positive" : "negative"}, so $y$ tends to ${rises ? "increase" : "decrease"} as $x$ increases. The size of $r$ is ${strong ? "close to 1, so the points lie close to a line and the linear association is strong" : "much closer to 0 than to 1, so the points are spread widely around the line and the linear association is weak"}. A value of $r$ never proves that one amount causes the other.`,
      ],
    };
  },
});

export const regressionFitComputeTemplates = [
  regressionFitComputeTemplate,
] as const;
export const generateRegressionFitCompute = dispatch(
  regressionFitComputeTemplates,
  {
    "regression-fit-compute": (seed) =>
      regressionFitCompute.generate(seed).problem,
  },
);
