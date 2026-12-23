import type {
  GeneratedProblem,
  SemanticFigure,
  TemplateMetadata,
} from "./contracts";
import {
  defineGenerate,
  entry,
  inlineSentence,
  listOf,
  multiPartCapability,
  multiPartProblem,
  need,
  pick,
  type Random,
} from "./multi-part-support";
import { f as fn, graph } from "./scene/author";
import { defineAxis } from "./variation/axes";

/**
 * Function concepts of a precalculus course, asked the way a written
 * response asks them: every part is a result a checker can check (a choice
 * from a bank of reasons, a typed value), never a free explanation.
 *
 * - `invertible-from-graph` (multi-part choice): from a graph with five
 *   marked lattice points, say whether the function has an inverse, point to
 *   the evidence (two marked points with one output, or none), and choose
 *   the rule the evidence is measured against.
 *
 * One model drives the givens, the figure, the key, the hint and the worked
 * steps of each type.
 */

const band = "9–12" as const;
const graphs = { requiredFigureCapability: "scenes-v1" as const };

export const apFunctionConceptsTemplates: readonly TemplateMetadata[] = [
  {
    id: "invertible-from-graph",
    version: 1,
    title: "Decide from a graph whether a function has an inverse",
    skillId: "inverse-functions",
    gradeBand: band,
    difficultyOffset: 0.35,
    ...multiPartCapability,
    ...graphs,
    description:
      "From the graph of a function on a closed interval with five marked points, choose whether the function has an inverse function, the evidence (the two marked points that share an output, or that no two points of the graph do), and the rule an inverse needs: each output comes from only one input.",
  },
];

/* ------------------------------------------------------------- writing */

/** A number in prose: a true minus sign. */
const val = (n: number) => (n < 0 ? `−${-n}` : String(n));
const round = (n: number, places = 12) => {
  const v = Math.round(n * 10 ** places) / 10 ** places;
  return v === 0 ? 0 : v;
};

/* ------------------------------------- 1. invertible from a graph */

const NAMES = ["A", "B", "C", "D", "E"] as const;
type Shape = "rising" | "falling" | "wave" | "hill" | "step";

/** A curve through five marked lattice points: between neighbors it is one
 * cubic piece that only rises, only falls or stays level, so it turns only
 * at marked points and every height it reaches twice is a marked height. */
export interface MarkedCurve {
  shape: Shape;
  xs: number[];
  ys: number[];
  /** The curve's slope at each marked point. */
  slopes: number[];
  /** The one pair of marked points with the same output, or null. */
  shared: [number, number] | null;
}

/** Slopes at the marked points that keep each piece monotonic (the
 * Fritsch–Carlson choice): zero where the data turn or run level, else a
 * weighted harmonic mean of the two neighboring secant slopes. */
function monotoneSlopes(xs: number[], ys: number[]): number[] {
  const n = xs.length;
  const h = xs.slice(1).map((x, i) => x - xs[i]!);
  const secant = h.map((w, i) => (ys[i + 1]! - ys[i]!) / w);
  const d = new Array<number>(n).fill(0);
  d[0] = secant[0]!;
  d[n - 1] = secant[n - 2]!;
  for (let i = 1; i < n - 1; i++) {
    const a = secant[i - 1]!,
      b = secant[i]!;
    if (a * b <= 0) continue;
    const w1 = 2 * h[i]! + h[i - 1]!,
      w2 = h[i]! + 2 * h[i - 1]!;
    d[i] = (w1 + w2) / (w1 / a + w2 / b);
  }
  return d;
}

/** Piece i as a polynomial in x, highest power first. */
function pieceCoefficients(m: MarkedCurve, i: number): number[] {
  const x0 = m.xs[i]!,
    h = m.xs[i + 1]! - x0;
  const y0 = m.ys[i]!,
    secant = (m.ys[i + 1]! - y0) / h;
  const d0 = m.slopes[i]!,
    d1 = m.slopes[i + 1]!;
  // y0 + d0 t + c2 t² + c3 t³ with t = x − x0.
  const c2 = (3 * secant - 2 * d0 - d1) / h,
    c3 = (d0 + d1 - 2 * secant) / (h * h);
  return [
    c3,
    c2 - 3 * c3 * x0,
    d0 - 2 * c2 * x0 + 3 * c3 * x0 * x0,
    y0 - d0 * x0 + c2 * x0 * x0 - c3 * x0 ** 3,
  ].map((c) => round(c));
}

/** The curve's height at x. */
export function curveValue(m: MarkedCurve, x: number): number {
  let i = 0;
  while (i < m.xs.length - 2 && x > m.xs[i + 1]!) i++;
  return pieceCoefficients(m, i).reduce((acc, c) => acc * x + c, 0);
}

const SIGNS: Record<Exclude<Shape, "step">, readonly (readonly number[])[]> = {
  rising: [[1, 1, 1, 1]],
  falling: [[-1, -1, -1, -1]],
  hill: [
    [1, 1, -1, -1],
    [1, -1, -1, -1],
    [1, 1, 1, -1],
  ],
  wave: [
    [1, -1, -1, 1],
    [1, -1, 1, 1],
    [1, 1, -1, 1],
    [1, -1, 1, -1],
  ],
};

function drawCurve(r: Random, shape: Shape): MarkedCurve {
  const gaps = [0, 1, 2, 3].map(() => r(1, 3));
  const span = gaps.reduce((a, b) => a + b, 0);
  need(span >= 6 && span <= 10, "a graph six to ten units wide");
  const xs = [-Math.floor(span / 2) - r(0, 1)];
  for (const g of gaps) xs.push(xs.at(-1)! + g);
  const flip = r(0, 1) ? 1 : -1;
  let signs: number[];
  if (shape === "step") {
    const level = r(0, 3);
    signs = [0, 1, 2, 3].map((i) => (i === level ? 0 : flip));
  } else {
    const turn = shape === "hill" || shape === "wave" ? flip : 1;
    signs = pick(r, SIGNS[shape]).map((s) => s * turn);
  }
  const rel = [0];
  for (const s of signs) rel.push(rel.at(-1)! + s * r(1, 4));
  const lo = Math.min(...rel),
    hi = Math.max(...rel);
  need(hi - lo >= 4 && hi - lo <= 9, "a graph four to nine units tall");
  const base = r(-5, 6 - (hi - lo)) - lo;
  const ys = rel.map((v) => v + base);
  const pairs: [number, number][] = [];
  for (let i = 0; i < 5; i++)
    for (let j = i + 1; j < 5; j++) if (ys[i] === ys[j]) pairs.push([i, j]);
  const oneToOne = shape === "rising" || shape === "falling";
  need(pairs.length === (oneToOne ? 0 : 1), "one pair that shares an output");
  if (oneToOne) {
    // Uneven steepness with one nearly level place.
    const steep = gaps.map((g, i) => Math.abs(ys[i + 1]! - ys[i]!) / g);
    need(
      Math.min(...steep) <= 0.5 && Math.max(...steep) >= 1.5,
      "a nearly level place and a steep one",
    );
  }
  const m: MarkedCurve = {
    shape,
    xs,
    ys,
    slopes: monotoneSlopes(xs, ys),
    shared: pairs[0] ?? null,
  };
  if (oneToOne) {
    // The curve itself, not only its marked points, never repeats a height.
    const dir = shape === "rising" ? 1 : -1;
    let before = curveValue(m, xs[0]!);
    for (let k = 1; k <= 400; k++) {
      const now = curveValue(m, xs[0]! + (span * k) / 400);
      need((now - before) * dir > 0, "a curve that never turns or levels");
      before = now;
    }
  }
  return m;
}

function curveFigure(m: MarkedCurve): SemanticFigure {
  const xlo = Math.min(m.xs[0]! - 1, -1),
    xhi = Math.max(m.xs[4]! + 1, 1);
  const ylo = Math.min(Math.min(...m.ys) - 1, -1),
    yhi = Math.max(Math.max(...m.ys) + 1, 1);
  let g = graph({
    x: [xlo, xhi],
    y: [ylo, yhi],
    grid: 1,
    labels: "auto",
    axisNames: ["x", "y"],
  }).id("g");
  for (let i = 0; i < 4; i++)
    g = g.curve(fn.poly(...pieceCoefficients(m, i)), {
      domain: [m.xs[i]!, m.xs[i + 1]!],
      ends: ["none", "none"],
      color: "accent",
    });
  m.xs.forEach((x, i) => {
    g = g.point(x, m.ys[i]!, NAMES[i], { color: "warm" });
  });
  return {
    kind: "scene",
    scene: g.scene({
      title: "Graph of a function on a closed interval with five marked points",
    }),
  };
}

const point = (m: MarkedCurve, i: number) =>
  `$${NAMES[i]}(${m.xs[i]}, ${m.ys[i]})$`;
const pairLabel = ([i, j]: readonly [number, number]) =>
  `$${NAMES[i]}$ and $${NAMES[j]}$ have the same output`;
export const INVERTIBLE = {
  does: "does",
  doesNot: "does not",
  noOutput: "no two points of the graph have the same output",
  noInput: "no two points of the graph have the same input",
  curved: "the graph is curved",
  rule: "each output must come from only one input",
  wrongRules: [
    "each input must have only one output",
    "the domain must be all real numbers",
    "the outputs must always increase",
  ],
} as const;

const invertibleAxes = {
  shape: defineAxis(
    "shape",
    ["rising", "falling", "wave", "hill", "step"] as const,
    { weights: [3, 3, 2, 2, 2] },
  ),
};

function invertibleProblem(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
  shape: Shape,
): GeneratedProblem {
  const m = drawCurve(r, shape);
  const [a, e] = [m.xs[0]!, m.xs[4]!];
  // Wrong pairs: the marked points nearest in height, which look level.
  const others: { pair: [number, number]; gap: number; tie: number }[] = [];
  for (let i = 0; i < 5; i++)
    for (let j = i + 1; j < 5; j++)
      if (m.ys[i] !== m.ys[j])
        others.push({
          pair: [i, j],
          gap: Math.abs(m.ys[i]! - m.ys[j]!),
          tie: r(0, 999),
        });
  others.sort((p, q) => p.gap - q.gap || p.tie - q.tie);
  const wrongPairs = others.slice(0, m.shared ? 2 : 3).map((o) => o.pair);
  const evidence = m.shared ? pairLabel(m.shared) : INVERTIBLE.noOutput;
  const { sentence, slots } = inlineSentence([
    "$f$ ",
    {
      id: "does",
      label: "does or does not",
      correct: m.shared ? INVERTIBLE.doesNot : INVERTIBLE.does,
      fixed: [INVERTIBLE.does, INVERTIBLE.doesNot],
    },
    " have an inverse function, because ",
    {
      id: "evidence",
      label: "the evidence from the graph",
      correct: evidence,
      wrong: [
        ...wrongPairs.map(pairLabel),
        INVERTIBLE.noOutput,
        INVERTIBLE.noInput,
        INVERTIBLE.curved,
      ].filter((label) => label !== evidence),
      max: 6,
    },
    ". For a function to have an inverse function, ",
    {
      id: "rule",
      label: "the rule for an inverse function",
      correct: INVERTIBLE.rule,
      wrong: INVERTIBLE.wrongRules,
      max: 4,
    },
    ".",
  ]);
  const points = listOf(m.xs.map((_, i) => point(m, i)));
  const undo =
    "An inverse function sends each output back to the input it came from.";
  const explanation = m.shared
    ? (() => {
        const [i, j] = m.shared;
        const y = m.ys[i]!;
        return [
          `Read the marked points from the grid: ${points}.`,
          `$${NAMES[i]}$ and $${NAMES[j]}$ are at the same height: $f(${m.xs[i]})=${y}$ and $f(${m.xs[j]})=${y}$. Two different inputs give the output ${val(y)}.`,
          `${undo} It cannot send ${val(y)} back to both ${val(m.xs[i]!)} and ${val(m.xs[j]!)}. So $f$ does not have an inverse function.`,
          "Name the points or the values. Saying only that the graph fails the horizontal line test does not show where it fails.",
          shape === "step"
            ? `The level part from $${NAMES[i]}$ to $${NAMES[j]}$ breaks the rule. A curved graph that never turns back or runs level can still have an inverse function.`
            : "A graph that turns back reaches some heights twice. A curved graph that never turns back or runs level can still have an inverse function.",
        ];
      })()
    : [
        `Read the marked points from the grid: ${points}.`,
        `From $x=${a}$ to $x=${e}$ the graph only ${shape === "rising" ? "rises" : "falls"}. It never turns back and has no level part, so a horizontal line at any height meets it at most once.`,
        `So no two points of the graph have the same output. The marked points agree: their outputs ${listOf(m.ys.map(val))} are all different.`,
        `${undo} That works when each output comes from only one input, as here. So $f$ has an inverse function.`,
        "Every function gives each input only one output. That fact alone does not show that a function has an inverse function.",
      ];
  return multiPartProblem(meta, seed, r, {
    prompt: `The graph shows $y=f(x)$ for $${a}\\le x\\le ${e}$. Five points of the graph are marked, $A$ to $E$. Does $f$ have an inverse function? Complete the sentence.`,
    layout: "inline",
    label: "Choose an option for each gap",
    sentence,
    slots,
    figure: curveFigure(m),
    hint: `Pick a height, for example the height of point $A$. Slide a horizontal line at that height from $x=${a}$ to $x=${e}$ and count the points of the graph it meets. Then try the heights of the other marked points.`,
    explanation,
  });
}

/* ------------------------------------------------------------ generate */

export const apFunctionConceptsGenerate = defineGenerate(
  apFunctionConceptsTemplates,
  {
    "invertible-from-graph": entry(invertibleAxes, ({ meta, seed, r, axes }) =>
      invertibleProblem(meta, seed, r, axes.shape),
    ),
  },
);
