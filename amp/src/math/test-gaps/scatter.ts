import { decimalText, pick } from "../chain-kit";
import { shuffle } from "../distribution-practice";
import { leastSquares } from "../distribution-shape-fit-practice";
import { graph } from "../scene/author";
import type { Point } from "../scene/spec";
import type { Random } from "../variation/axes";
import { choiceTask, drawn, need, picture, type TestGapEntry } from "./kit";

/**
 * A scatterplot with no line drawn (8.SP.A.2 and 8.SP.A.3; TEKS 8.5.D): the
 * learner sees the trend in the points alone, then chooses its equation or
 * predicts from it.
 */
/** Points near y = mx + b over the given x values, balanced on both sides. */
function cloud(r: Random, m: number, b: number, xs: number[], off: number) {
  const signs = shuffle(
    r,
    xs.map((_, i) => (i % 2 ? 1 : -1)),
  );
  const pts = xs.map((x, i): Point => [
    x,
    m * x + b + (signs[i]! * off * r(25, 100)) / 100,
  ]);
  const best = leastSquares(pts);
  return { pts, best };
}

function equationFromPoints(r: Random) {
  const m = pick(r, [4, 5, 8, 12, 15, 18, 20, 25]) * (r(0, 1) ? 1 : -1);
  const b = 10 * r(2, 14) * (r(0, 2) ? 1 : -1);
  const [left, right] = [b / 10, m + b / 10];
  const lo = Math.min(left, right, 0);
  const hi = Math.max(left, right, 0);
  const step = hi - lo > 22 ? 5 : hi - lo > 10 ? 2 : 1;
  const y: Point = [
    step * (Math.floor(lo / step) - 1),
    step * (Math.ceil(hi / step) + 1),
  ];
  const span = y[1] - y[0];
  need(
    Math.abs(left) >= Math.max(1.5 * step, 0.14 * span) &&
      Math.abs(m) >= 0.28 * span,
  );
  need(Math.abs(m) !== Math.abs(b));
  const xs = shuffle(
    r,
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
  )
    .slice(0, 11)
    .map((v) => v / 2)
    .sort((p, q) => p - q);
  need(xs[0]! <= 1.5 && xs.at(-1)! >= 8.5);
  const { pts, best } = cloud(r, m / 10, left, xs, 0.06 * span);
  need(Math.abs(10 * best.m - m) <= 0.12 * Math.abs(m));
  need(Math.abs(best.b - left) <= 0.05 * span);
  const points = pts.map(([x, v]): Point => [x, Math.round(10 * v) / 10]);
  need(points.every(([, v]) => v > y[0] && v < y[1]));
  const d = (tenths: number) => decimalText(tenths, 10);
  // The SAT writes both orders; one item keeps one order in all its choices.
  const first = r(0, 1) === 1;
  const eq = (slope: number, start: number) =>
    first
      ? `$y = ${d(start)} ${slope < 0 ? "-" : "+"} ${d(Math.abs(slope))}x$`
      : `$y = ${d(slope)}x ${start < 0 ? "-" : "+"} ${d(Math.abs(start))}$`;
  const up = m > 0;
  const way = `The points ${up ? "rise" : "fall"} from left to right, so the number multiplying $x$ must be ${up ? "positive" : "negative"}.`;
  const start = `Follow the points back to $x = 0$. The trend meets the $y$-axis ${b > 0 ? "above" : "below"} 0, so the number without $x$ must be ${b > 0 ? "positive" : "negative"}.`;
  return choiceTask(r, {
    prompt: `The scatterplot shows ${points.length} data points. Which equation is the best linear model for the data?`,
    correct: eq(m, b),
    keep: true,
    wrong: [
      { label: eq(-m, b), feedback: way },
      { label: eq(m, -b), feedback: start },
      { label: eq(-m, -b), feedback: `${way} ${start}` },
    ],
    hint: `Lay a pencil along the ${points.length} points. Which way does it slope, and where does it cross the $y$-axis?`,
    explanation: [
      "A linear model is a line that stays close to the points. Picture one through the middle of them.",
      way,
      start,
      `The only equation with both signs right is ${eq(m, b)}.`,
    ],
    figure: picture(
      graph({
        x: [0, 10],
        y,
        grid: [1, step],
        tick: [2, step],
        axisNames: ["x", "y"],
        aspect: 7.5 / span,
      })
        .scatter(points)
        .scene({ width: 340, maxHeight: 320 }),
    ),
  });
}

/** What each point is, both measures, their scales and the slopes per step. */
const STORIES = [
  {
    of: "nights at a restaurant",
    x: "guests",
    y: "rolls served",
    ask: (n: number) =>
      `the number of rolls served on a night with ${n} guests`,
    xs: 10,
    ys: 20,
  },
  {
    of: "reports",
    x: "pages",
    y: "minutes to read",
    ask: (n: number) =>
      `the number of minutes needed to read a report of ${n} pages`,
    xs: 10,
    ys: 20,
  },
  {
    of: "weeks at a shop",
    x: "ads shown",
    y: "sales in dollars",
    ask: (n: number) => `the sales, in dollars, in a week with ${n} ads`,
    xs: 5,
    ys: 50,
  },
  {
    of: "garden plots",
    x: "liters of water",
    y: "kilograms picked",
    ask: (n: number) =>
      `the number of kilograms picked from a plot given ${n} liters of water`,
    xs: 10,
    ys: 5,
  },
  {
    of: "days at a pool",
    x: "temperature (°C)",
    y: "visitors",
    ask: (n: number) => `the number of visitors on a day at ${n}°C`,
    xs: 4,
    ys: 25,
  },
  {
    of: "used bikes",
    x: "months old",
    y: "price in dollars",
    ask: (n: number) =>
      `the price, in dollars, of a bike that is ${n} months old`,
    xs: 5,
    ys: 20,
    falls: true,
  },
] as const;

function predictFromPoints(r: Random) {
  const s = pick(r, STORIES);
  const falls = "falls" in s;
  // In grid steps: ten across and ten up.
  const m = pick(r, [4, 5, 6, 7, 8]) / 10;
  const b = falls ? r(8, 9) : r(1, 3);
  const slope = falls ? -m : m;
  const xs = shuffle(r, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])
    .slice(0, 10)
    .map((v) => v / 2)
    .sort((p, q) => p - q);
  need(xs[0]! <= 1.5 && xs.at(-1)! >= 7);
  const { pts, best } = cloud(r, slope, b, xs, 0.45);
  // Between the points or a little past them; no point sits there.
  const at = r(0, 1) ? 9 : r(3, 7);
  need(!xs.includes(at));
  const target = slope * at + b;
  need(Math.abs(best.m * at + best.b - target) < 0.25);
  need(Math.abs(target - Math.round(target)) < 0.26);
  need(target >= 1 && target <= 9);
  const level = Math.round(target);
  const gap = 2;
  const ranks = [0, 1, 2, 3].filter(
    (k) => level - k * gap >= 0 && level + (3 - k) * gap <= 14,
  );
  const k = pick(r, ranks);
  const value = (i: number) => (level + (i - k) * gap) * s.ys;
  need([0, 1, 2, 3].every((i) => value(i) > 0));
  const points = pts.map(([x, v]): Point => [
    x * s.xs,
    Math.round(v * s.ys * 10) / 10,
  ]);
  need(points.every(([, v]) => v > 0 && v < 11 * s.ys));
  const text = (i: number) => `About ${value(i)}`;
  const ax = at * s.xs;
  const past = ax > points.at(-1)![0];
  return choiceTask(r, {
    prompt: `Each point in the scatterplot is one of ${points.length} ${s.of}. Based on the trend in the points, which is the best prediction of ${s.ask(ax)}?`,
    correct: text(k),
    keep: true,
    order: (a, c) => Number(a.slice(6)) - Number(c.slice(6)),
    wrong: [0, 1, 2, 3]
      .filter((i) => i !== k)
      .map((i) => ({
        label: text(i),
        feedback: `At $x = ${ax}$ a line through the middle of the points is ${i > k ? "lower" : "higher"} than ${value(i)}.`,
      })),
    hint: `Picture a straight line through the middle of the points. Go to ${ax} on the $x$-axis, straight up to that line, and then across to the $y$-axis.`,
    explanation: [
      "No line is drawn, so picture one that follows the points, with about as many points above it as below it.",
      `Find $x = ${ax}$${past ? ". It is past the last point, so carry the line on" : ""}. The line there is at a height of about $${value(k)}$.`,
      `The best prediction is about ${value(k)}. Single points near $x = ${ax}$ can be higher or lower, so use the line.`,
    ],
    figure: picture(
      graph({
        x: [0, 10 * s.xs],
        y: [0, 11 * s.ys],
        grid: [s.xs, s.ys],
        tick: [2 * s.xs, 2 * s.ys],
        axisNames: [s.x, s.y],
        aspect: (0.8 * s.xs) / s.ys,
      })
        .scatter(points)
        .scene({ width: 340, maxHeight: 320 }),
    ),
  });
}

export const scatterTasks: Record<string, TestGapEntry> = {
  "trend-line-equation": {
    since: 2,
    tasks: ["equation-from-points"],
    capabilities: ["single-choice-v1"],
    build: (r) => drawn(r, equationFromPoints),
  },
  "trend-line-read": {
    since: 2,
    tasks: ["predict-from-points"],
    capabilities: ["single-choice-v1"],
    build: (r) => drawn(r, predictFromPoints),
  },
};
