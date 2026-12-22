import { decimalText, pick } from "../chain-kit";
import { f, graph, table } from "../scene/author";
import type { Fn } from "../scene/spec";
import type { Random } from "../variation/axes";
import { choiceTask, drawn, need, picture, type TestGapEntry } from "./kit";

/**
 * Both features of a function at once: does it increase or decrease, and is
 * it linear or exponential (F-LE.A.1; 8.F.B.5; the SAT's growth items). The
 * four pairs are always the four choices.
 */
type Way = "Increasing" | "Decreasing";
type Shape = "linear" | "exponential";
const pairs = (r: Random) => ({
  way: pick(r, ["Increasing", "Decreasing"] as const),
  shape: pick(r, ["linear", "exponential"] as const),
});
const flipWay = (w: Way): Way =>
  w === "Increasing" ? "Decreasing" : "Increasing";
const flipShape = (s: Shape): Shape =>
  s === "linear" ? "exponential" : "linear";

function four(
  r: Random,
  s: {
    prompt: string;
    way: Way;
    shape: Shape;
    wayWhy: string;
    shapeWhy: string;
    hint: string;
    explanation: string[];
    figure?: Parameters<typeof choiceTask>[1]["figure"];
    name?: (w: Way, s: Shape) => string;
  },
) {
  const name = s.name ?? ((w: Way, k: Shape) => `${w} ${k}`);
  return choiceTask(r, {
    prompt: s.prompt,
    correct: name(s.way, s.shape),
    keep: true,
    wrong: [
      { label: name(flipWay(s.way), s.shape), feedback: s.wayWhy },
      { label: name(s.way, flipShape(s.shape)), feedback: s.shapeWhy },
      {
        label: name(flipWay(s.way), flipShape(s.shape)),
        feedback: `${s.wayWhy} ${s.shapeWhy}`,
      },
    ],
    hint: s.hint,
    explanation: [
      ...s.explanation,
      `So the answer is: ${name(s.way, s.shape).toLowerCase().replace(/\.$/, "")}.`,
    ],
    ...(s.figure ? { figure: s.figure } : {}),
  });
}

function values(r: Random, way: Way, shape: Shape) {
  if (shape === "linear") {
    const step = r(2, 25) * (way === "Increasing" ? 1 : -1);
    const first = way === "Increasing" ? r(1, 60) : r(1, 40) - 3 * step;
    return {
      list: [0, 1, 2, 3].map((i) => first + i * step),
      change: step,
    };
  }
  const base = pick(r, [2, 3, 4, 5]);
  const small = r(1, 9);
  const up = [0, 1, 2, 3].map((i) => small * base ** i);
  return {
    list: way === "Increasing" ? up : up.reverse(),
    change: base,
  };
}

function fromTable(r: Random) {
  const { way, shape } = pairs(r);
  const { list, change } = values(r, way, shape);
  const start = r(0, 5);
  const gap = pick(r, [1, 1, 2, 5]);
  const xs = list.map((_, i) => start + i * gap);
  const diffs = [1, 2, 3].map((i) => list[i]! - list[i - 1]!);
  const goes = way === "Increasing" ? "go up" : "go down";
  const wayWhy = `As $x$ goes up, the values of $f(x)$ ${goes}: $${list.join("$, $")}$.`;
  const factor = way === "Increasing" ? `${change}` : `\\frac{1}{${change}}`;
  const shapeWhy =
    shape === "linear"
      ? `Each step in $x$ changes $f(x)$ by the same amount, $${change}$. That makes it linear.`
      : `The changes are $${diffs.join("$, $")}$, which are not equal. Each value is $${factor}$ times the one before. That makes it exponential.`;
  return four(r, {
    prompt: `The table shows some values of the function $f$. Which kind of function could $f$ be?`,
    way,
    shape,
    wayWhy,
    shapeWhy,
    hint: `Two questions decide it. Do the values from ${list[0]} to ${list[3]} go up or down? From each value to the next, is the same amount added, or is the value multiplied by the same number?`,
    explanation: [wayWhy, shapeWhy],
    figure: picture(
      table({
        corner: "x",
        columns: ["f(x)"],
        rows: xs.map((x, i) => ({ label: `${x}`, cells: [list[i]!] })),
        math: true,
      }).scene({ width: 220 }),
    ),
  });
}

function plotted(fn: Fn, x: [number, number], y: [number, number]) {
  return picture(
    graph({
      x,
      y,
      grid: [1, 2],
      tick: [2, 4],
      axisNames: ["x", "y"],
      aspect: 0.5,
    })
      .curve(fn)
      .scene({ width: 300, maxHeight: 300 }),
  );
}
function fromGraph(r: Random) {
  const { way, shape } = pairs(r);
  const sign = way === "Increasing" ? 1 : -1;
  let fn: Fn;
  if (shape === "linear") {
    const m = (pick(r, [2, 3, 4, 5, 6, 8]) / 4) * sign;
    const b = r(-4, 12);
    need(Math.abs(b) > 0);
    fn = f.poly(m, b);
  } else {
    const base = pick(r, [1.4, 1.5, 1.6, 2, 2.5]);
    fn = f.exp(r(1, 6), way === "Increasing" ? base : 1 / base);
  }
  const wayWhy = `From left to right the graph ${way === "Increasing" ? "rises" : "falls"}, so the function is ${way.toLowerCase()}.`;
  const shapeWhy =
    shape === "linear"
      ? "The graph is a straight line, so it changes at a steady rate. That makes it linear."
      : "The graph bends. It is nearly flat on one side and gets steeper and steeper on the other, as repeated multiplying does. That makes it exponential.";
  return four(r, {
    prompt:
      "The graph of $y = f(x)$ is shown. Which kind of function could $f$ be?",
    way,
    shape,
    wayWhy,
    shapeWhy,
    hint: "Follow the graph from left to right, from $x = -4$ to $x = 4$. Does it go up or down? Is it straight, or does it bend?",
    explanation: [wayWhy, shapeWhy],
    figure: plotted(fn, [-5, 5], [-6, 16]),
  });
}

const STORIES = [
  {
    thing: "The water level in a tank",
    f: "the water level",
    per: "hour",
    t: "hours",
    start: "centimeters",
    lo: 40,
    hi: 300,
  },
  {
    thing: "The height of a balloon",
    f: "the height of the balloon",
    per: "minute",
    t: "minutes",
    start: "meters",
    lo: 60,
    hi: 900,
  },
  {
    thing: "The number of fish in a lake",
    f: "the number of fish",
    per: "year",
    t: "years",
    start: "",
    lo: 200,
    hi: 4000,
  },
  {
    thing: "The value of a machine",
    f: "the value of the machine",
    per: "year",
    t: "years",
    start: "dollars",
    lo: 500,
    hi: 9000,
  },
  {
    thing: "The mass of a sample",
    f: "the mass of the sample",
    per: "day",
    t: "days",
    start: "grams",
    lo: 50,
    hi: 800,
  },
] as const;
function fromStory(r: Random) {
  const { way, shape } = pairs(r);
  const s = pick(r, STORIES);
  const unit = s.start && ` ${s.start}`;
  const start = 10 * r(s.lo / 10, s.hi / 10);
  const verb = way === "Increasing" ? "increases" : "decreases";
  const amount = shape === "linear" ? r(2, Math.floor(start / 12)) : r(2, 40);
  need(shape === "exponential" || amount < 60);
  const change =
    shape === "linear"
      ? `${amount}${unit}`
      : `${amount}% of its value at the start of that ${s.per}`;
  const wayWhy = `The story says it ${verb}, so the function is ${way.toLowerCase()}.`;
  const shapeWhy =
    shape === "linear"
      ? `The change is ${amount}${unit} every ${s.per}, always the same amount. That makes it linear.`
      : `The change is ${amount}% of a value that itself changes, so the amount is different each ${s.per}. Each value is $${decimalText(100 + (way === "Increasing" ? amount : -amount), 100)}$ times the one before. That makes it exponential.`;
  return four(r, {
    prompt: `${s.thing} is ${start}${unit} at first. Each ${s.per} it ${verb} by ${change}. Which kind of function gives ${s.f} after $t$ ${s.t}?`,
    way,
    shape,
    wayWhy,
    shapeWhy,
    hint: `Each ${s.per} the change is ${change}. Is that the same amount every time?`,
    explanation: [wayWhy, shapeWhy],
  });
}

function fromPercent(r: Random) {
  const { way, shape } = pairs(r);
  const up = way === "Increasing";
  if (shape === "linear") {
    const p = pick(
      r,
      [3, 8, 12, 15, 24, 35, 40, 60, 75, 104, 118, 135, 150, 202, 240, 310],
    );
    const top = 10 * r(5, 60);
    const rate = decimalText(p, 100);
    const wayWhy = up
      ? `The rule is $f(x) = ${rate}x$. A larger $x$ gives a larger value.`
      : `The rule is $f(x) = ${top} - ${rate}x$. A larger $x$ takes more away.`;
    const shapeWhy = `Each step of 1 in $x$ changes $f(x)$ by the same amount, $${up ? "" : "-"}${rate}$. A percent of the input is a number times $x$, not repeated multiplying.`;
    return four(r, {
      prompt: up
        ? `For each value of $x$, the value of $f(x)$ is ${p}% of $x$. Which kind of function is $f$?`
        : `For each value of $x$, the value of $f(x)$ is ${top} minus ${p}% of $x$. Which kind of function is $f$?`,
      way,
      shape,
      wayWhy,
      shapeWhy,
      hint: `Try two inputs that are easy, such as $x = 100$ and $x = 200$. What is ${p}% of each?`,
      explanation: [wayWhy, shapeWhy],
    });
  }
  const p = up
    ? pick(r, [102, 104, 108, 112, 120, 125, 140, 150, 175, 210, 250, 300])
    : pick(r, [5, 12, 20, 25, 40, 60, 75, 80, 90, 96]);
  const first = 5 * r(2, 60);
  const rate = decimalText(p, 100);
  const wayWhy = `Each value is $${rate}$ times the one before, and $${rate}$ is ${up ? "more" : "less"} than 1. So the values go ${up ? "up" : "down"}.`;
  const shapeWhy = `Each step of 1 in $x$ multiplies the value by $${rate}$. Repeated multiplying by the same number makes it exponential.`;
  return four(r, {
    prompt: `The value of $f(0)$ is ${first}. Each time $x$ goes up by 1, the new value of $f(x)$ is ${p}% of the value before it. Which kind of function is $f$?`,
    way,
    shape,
    wayWhy,
    shapeWhy,
    hint: `Start at ${first}. To take ${p}% of the value before, what do you do to it: add a number, or multiply by one?`,
    explanation: [wayWhy, shapeWhy],
  });
}

const valueOf = (fn: Fn, x: number) =>
  fn.f === "poly"
    ? fn.c.reduce((sum, c, i) => sum + c * x ** i, 0)
    : fn.f === "exp"
      ? fn.a * fn.b ** x
      : fn.f === "sqrt"
        ? fn.a * Math.sqrt(x) + (fn.k ?? 0)
        : NaN;
function statementOfGraph(r: Random) {
  const { way, shape } = pairs(r);
  const sign = way === "Increasing" ? 1 : -1;
  let fn: Fn;
  if (shape === "linear") {
    fn = f.poly(
      (pick(r, [2, 3, 4, 5, 6, 7]) / 4) * sign,
      r(1, 7) + (sign < 0 ? 8 : 0),
    );
  } else
    fn = pick(r, [
      // Half of a parabola, a root or repeated multiplying, all of one bend.
      sign > 0
        ? f.poly(pick(r, [0.2, 0.25, 0.3]), 0, r(0, 3))
        : f.vertex(pick(r, [0.2, 0.25]), 8, r(0, 2)),
      sign > 0 ? f.sqrt(r(2, 5), 0, r(0, 3)) : f.sqrt(-r(2, 4), 0, r(10, 14)),
      f.exp(sign > 0 ? r(1, 2) : r(10, 15), sign > 0 ? 1.3 : 0.7),
    ]);
  // The whole graph fits the window.
  need([0, 8].every((x) => valueOf(fn, x) >= 0 && valueOf(fn, x) <= 18));
  const wayWhy = `From left to right the graph ${way === "Increasing" ? "rises" : "falls"} the whole way, so the function is ${way.toLowerCase()}.`;
  const shapeWhy =
    shape === "linear"
      ? "The graph is one straight line, so it is linear."
      : "The graph bends, so it is not a straight line. It is nonlinear.";
  return four(r, {
    prompt:
      "The graph shows a function from $x = 0$ to $x = 8$. Which statement describes the function?",
    way,
    shape,
    wayWhy,
    shapeWhy,
    hint: "Lay a ruler along the graph from $x = 0$ to $x = 8$. Does the graph stay on it? Then see whether the graph ends higher or lower than it starts.",
    explanation: [wayWhy, shapeWhy],
    name: (w, k) =>
      `The function is ${k === "linear" ? "linear" : "nonlinear"} and ${w.toLowerCase()}.`,
    figure: picture(
      graph({
        x: [0, 8],
        y: [0, 18],
        grid: [1, 2],
        tick: [1, 2],
        axisNames: ["x", "y"],
        aspect: 0.4,
      })
        .curve(fn, { domain: [0, 8] })
        .scene({ width: 300, maxHeight: 300 }),
    ),
  });
}

const builders = {
  "kind-from-table": fromTable,
  "kind-from-graph": fromGraph,
  "kind-from-story": fromStory,
  "kind-from-percent": fromPercent,
  "statement-of-graph": statementOfGraph,
} as const;
export const growthTasks: Record<string, TestGapEntry> = {
  "linear-or-exponential": {
    since: 3,
    tasks: Object.keys(builders),
    capabilities: ["single-choice-v1"],
    build: (r, task) => drawn(r, builders[task as keyof typeof builders]),
  },
};
