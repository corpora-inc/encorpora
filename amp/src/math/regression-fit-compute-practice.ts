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
import { defineAxis } from "./variation/axes";

/**
 * A line of best fit and its correlation coefficient from data
 * (HSS.ID.B.6, HSS.ID.C.8): five to seven pairs, a calculator, then what r
 * shows. Both means are whole numbers, so every sum in the worked solution is
 * exact and the only rounding is the one the question asks for.
 */
export const regressionFitComputeTemplate: TemplateMetadata = {
  id: "regression-fit-compute",
  version: 1,
  title: "Find a line of best fit and r from data",
  skillId: "residuals-correlation",
  gradeBand: "9–12",
  requiredResponseCapability: "structured-work-v1",
  requiredFigureCapability: "scenes-v1",
  description:
    "From a table of five to seven data pairs, use a calculator to find the slope and intercept of the line of best fit and the correlation coefficient, each to a stated place, and say what the coefficient shows.",
  glossaryNoLink: ["table", "place", "round", "change"],
};

interface Setting {
  x: string;
  y: string;
  things: string;
  xs: [number, number];
  slope: [number, number];
  start: [number, number];
  /** The largest random step away from the line. */
  noise: number;
  ys: [number, number];
}
type Kind =
  "strong-positive" | "strong-negative" | "weak-positive" | "weak-negative";
const settings: Record<Kind, readonly Setting[]> = {
  "strong-positive": [
    {
      x: "the hours a student studied",
      y: "the student's test score",
      things: "students",
      xs: [1, 10],
      slope: [3, 5],
      start: [42, 52],
      noise: 5,
      ys: [40, 100],
    },
    {
      x: "the day's high temperature in degrees Celsius",
      y: "the number of iced drinks a stand sold",
      things: "days",
      xs: [16, 34],
      slope: [3, 6],
      start: [-20, 10],
      noise: 12,
      ys: [10, 220],
    },
    {
      x: "the age of a tree in years",
      y: "its height in feet",
      things: "trees",
      xs: [3, 20],
      slope: [1.4, 2.6],
      start: [2, 8],
      noise: 4,
      ys: [5, 65],
    },
    {
      x: "the length of a trail in kilometers",
      y: "the minutes a hiker took to walk it",
      things: "trails",
      xs: [2, 14],
      slope: [11, 16],
      start: [2, 15],
      noise: 18,
      ys: [15, 260],
    },
  ],
  "strong-negative": [
    {
      x: "the age of a car in years",
      y: "its price in hundreds of dollars",
      things: "used cars",
      xs: [1, 12],
      slope: [-15, -9],
      start: [190, 230],
      noise: 16,
      ys: [15, 240],
    },
    {
      x: "the height of a weather station in hundreds of meters",
      y: "its temperature in degrees Fahrenheit",
      things: "weather stations",
      xs: [2, 24],
      slope: [-1.8, -1.1],
      start: [68, 82],
      noise: 4,
      ys: [20, 85],
    },
    {
      x: "the hours a phone was in use",
      y: "the percent of battery left",
      things: "phones",
      xs: [1, 9],
      slope: [-10, -7],
      start: [92, 99],
      noise: 6,
      ys: [3, 98],
    },
  ],
  "weak-positive": [
    {
      x: "a student's height in inches",
      y: "the student's quiz score",
      things: "students",
      xs: [58, 74],
      slope: [0.2, 0.8],
      start: [20, 50],
      noise: 16,
      ys: [40, 100],
    },
    {
      x: "the number of pets in a home",
      y: "the number of books in the home",
      things: "homes",
      xs: [0, 9],
      slope: [0.8, 2],
      start: [25, 45],
      noise: 16,
      ys: [5, 80],
    },
  ],
  "weak-negative": [
    {
      x: "the minutes a student spent on the bus",
      y: "the student's quiz score",
      things: "students",
      xs: [5, 40],
      slope: [-0.5, -0.1],
      start: [75, 90],
      noise: 15,
      ys: [45, 100],
    },
    {
      x: "a player's shirt number",
      y: "the points the player scored this season",
      things: "players",
      xs: [1, 30],
      slope: [-1, -0.3],
      start: [55, 80],
      noise: 26,
      ys: [5, 120],
    },
  ],
};

const count: Record<number, string> = { 5: "five", 6: "six", 7: "seven" };
const places = {
  tenth: { digits: 1, word: "tenth" },
  hundredth: { digits: 2, word: "hundredth" },
} as const;
const total = (v: number[]) => v.reduce((s, t) => s + t, 0);
/** The shortest decimal text of a value rounded to `digits` places. */
const decimal = (v: number, digits: number) => String(+v.toFixed(digits) + 0);
/** Far enough from a tie that every calculator rounds it the same way. */
const clear = (v: number, digits: number) => {
  const scaled = Math.abs(v) * 10 ** digits;
  return Math.abs((scaled % 1) - 0.5) > 0.02;
};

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
    place: defineAxis("place", ["tenth", "hundredth"] as const),
  },
  model: (r, axes) => {
    const s = pick(r, settings[axes.shape]);
    const n = r(5, 7);
    const between = ([lo, hi]: [number, number]) =>
      lo + ((hi - lo) * r(0, 20)) / 20;
    // The draw is repeated here, not by the family's own retries: whole-number
    // means and the wanted strength together are rare.
    for (let tries = 0; tries < 4000; tries++) {
      const xs = new Set<number>();
      while (xs.size < n) xs.add(r(...s.xs));
      const x = [...xs].sort((a, b) => a - b);
      if (total(x) % n) continue;
      const m = between(s.slope);
      const k = between(s.start);
      const y = x.map((v) => Math.round(m * v + k + r(-s.noise, s.noise)));
      if (total(y) % n || y.some((v) => v < s.ys[0] || v > s.ys[1])) continue;
      if (new Set(y).size < n - 1) continue;
      const mx = total(x) / n;
      const my = total(y) / n;
      const sxy = total(x.map((v, i) => (v - mx) * (y[i]! - my)));
      const sxx = total(x.map((v) => (v - mx) ** 2));
      const syy = total(y.map((v) => (v - my) ** 2));
      const a = sxy / sxx;
      const b = my - a * mx;
      const cor = sxy / Math.sqrt(sxx * syy);
      const size = Math.abs(cor);
      const strong = axes.shape.startsWith("strong");
      if (strong ? size < 0.9 || size > 0.985 : size < 0.12 || size > 0.4)
        continue;
      if (cor > 0 !== axes.shape.endsWith("positive")) continue;
      const digits = places[axes.place].digits;
      if (!clear(a, digits) || !clear(b, digits) || !clear(cor, 2)) continue;
      if (Math.abs(+a.toFixed(digits)) === 1) continue;
      if (Math.abs(a) < 0.1 || Math.abs(b) < 0.5) continue;
      return { s, x, y, mx, my, sxy, sxx, syy, a, b, cor, shape: axes.shape };
    }
    throw new Error("Need three retries");
  },
  variant: (m) => m.shape,
  render: (m, axes) => {
    const { s, x, y, mx, my, sxy, sxx, syy } = m;
    const { digits, word } = places[axes.place];
    const a = decimal(m.a, digits);
    const b = decimal(m.b, digits);
    const cor = decimal(m.cor, 2);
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
          label: `Slope $a$, to the nearest ${word}`,
          fields: [number("Slope a")],
        },
        {
          id: "r2",
          label: `Intercept $b$, to the nearest ${word}`,
          fields: [number("Intercept b")],
        },
        {
          id: "r3",
          label: "Correlation coefficient $r$, to the nearest hundredth",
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
    /** Four places, "=" only where they are exact, then the rounded value
     * where that is shorter. */
    const near = (v: number, rounded: string) => {
      const long = decimal(v, 4);
      const sign = Math.abs(v - Number(long)) < 1e-9 ? "=" : "\\approx";
      return `${sign} ${long}$${long === rounded ? "" : `, which rounds to $${rounded}$`}`;
    };
    const rounding =
      axes.place === "hundredth"
        ? "Round all three to the nearest hundredth"
        : "Round $a$ and $b$ to the nearest tenth and $r$ to the nearest hundredth";
    const tail = m.b < 0 ? `- ${decimal(-m.b, digits)}` : `+ ${b}`;
    return {
      prompt: `The table shows $x$, ${s.x}, and $y$, ${s.y}, for ${count[x.length]} ${s.things}. Use a calculator to find the line of best fit, $y = ax + b$, and the correlation coefficient, $r$. ${rounding}. Then choose what $r$ shows.`,
      figure: {
        kind: "scene",
        scene: lineTable([
          ["x", ...x.map(String)],
          ["y", ...y.map(String)],
        ]).scene(),
      },
      response,
      workGrading,
      answer,
      hint: `Enter the ${x.length} pairs as two lists, starting with $(${x[0]}, ${y[0]})$, and run linear regression. Without that key, find the two means first and how far each value is from its mean. Round only at the end.`,
      explanation: [
        "The line of best fit makes the squares of the vertical gaps to the points add to as little as possible. Linear regression on a calculator finds it. The same numbers come from distances to the means.",
        `The mean of the $x$-values is $${mx}$ and the mean of the $y$-values is $${my}$. The line of best fit always passes through $(${mx}, ${my})$.`,
        `For each pair, multiply its distance from the $x$ mean by its distance from the $y$ mean, with signs. These products add to $${sxy}$. The squares of the $x$ distances add to $${sxx}$, and the squares of the $y$ distances add to $${syy}$.`,
        `The slope is $a = \\frac{${sxy}}{${sxx}} ${near(m.a, a)}.`,
        `The line passes through the means, so $b = ${my} - ${mx}a$. With every digit of $a$ kept, $b ${near(m.b, b)}. The line is $y = ${a}x ${tail}$.`,
        `The correlation coefficient is $r = \\frac{${sxy}}{\\sqrt{${sxx} \\times ${syy}}} ${near(m.cor, cor)}.`,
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
