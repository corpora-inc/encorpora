import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import type { Random } from "./distribution-practice";
import { CARD, problemOf, type Candidate } from "./figure-choice-practice";
import type { Case, Choice } from "./algebra-one-kit";
import { act, f, graph, scene as sceneOf, step } from "./scene/author";
import {
  chooseAxes,
  defineAxis,
  generatingVersion,
  type Axis,
} from "./variation/axes";

/**
 * Added tasks on four existing types. Each axis is silent on its old value
 * and begins at template version 2, so a stored version-1 problem is unchanged.
 * A function-toolkit print call has no template version and stays on the old
 * task. Geometric rules draw the new task in that direct call too, because
 * the case function is what tests compare with generateProblem.
 */

export const reciprocalFamilyAxis = defineAxis(
  "family",
  ["classic", "reciprocal"] as const,
  { legacy: "classic", silentLegacy: true, since: 2, weights: [4, 1] },
);

export const recoverExponentialAxis = defineAxis(
  "task",
  ["legacy", "recover-exponential"] as const,
  { legacy: "legacy", silentLegacy: true, since: 2, weights: [3, 1] },
);

export const shiftedTableAxis = defineAxis(
  "task",
  ["legacy", "shifted-table"] as const,
  { legacy: "legacy", silentLegacy: true, since: 2, weights: [3, 1] },
);

export const sequenceListAxis = defineAxis(
  "task",
  ["legacy", "first-four", "from-list"] as const,
  { legacy: "legacy", silentLegacy: true, since: 2, weights: [4, 2, 2] },
);

/** The added task to generate, or the axis legacy value. */
export function addedTask(
  templateId: string,
  seed: string,
  axis: Axis,
  whenUnset: "draw" | "legacy",
): string {
  const drawn = chooseAxes(templateId, seed, { [axis.id]: axis })[axis.id]!;
  const version = generatingVersion();
  if (version === null) return whenUnset === "legacy" ? axis.legacy : drawn;
  if (axis.since != null && version < axis.since) return axis.legacy;
  return drawn;
}

const pick = <T>(r: Random, items: readonly T[]): T =>
  items[r(0, items.length - 1)]!;

function shuffle<T>(r: Random, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = r(0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
};

type Q = { n: number; d: number };

function qq(n: number, d = 1): Q {
  if (d < 0) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}

const qAdd = (a: Q, b: Q) => qq(a.n * b.d + b.n * a.d, a.d * b.d);
const qSub = (a: Q, b: Q) => qAdd(a, qq(-b.n, b.d));
const qMul = (a: Q, b: Q) => qq(a.n * b.n, a.d * b.d);
const qEq = (a: Q, b: Q) => a.n === b.n && a.d === b.d;
const qAbs = (a: Q) => qq(Math.abs(a.n), a.d);
const qNeg = (a: Q) => a.n < 0;

/** Decimal with at most four places, or null when it does not terminate. */
function decimalOf(v: Q): string | null {
  for (let places = 0; places <= 4; places++) {
    if (10 ** places % v.d !== 0) continue;
    const digits = v.n * (10 ** places / v.d);
    if (!Number.isInteger(digits)) return null;
    const neg = digits < 0;
    const abs = Math.abs(digits);
    if (places === 0) return `${neg ? "-" : ""}${abs}`;
    const raw = String(abs).padStart(places + 1, "0");
    const whole = raw.slice(0, -places);
    const frac = raw.slice(-places).replace(/0+$/, "");
    return `${neg ? "-" : ""}${whole}${frac ? `.${frac}` : ""}`;
  }
  return null;
}

function fracTex(v: Q): string {
  if (v.d === 1) return String(v.n);
  const sign = v.n < 0 ? "-" : "";
  return `${sign}\\frac{${Math.abs(v.n)}}{${v.d}}`;
}

function show(v: Q, decimal: boolean): string {
  if (decimal) {
    const text = decimalOf(v);
    if (text == null) throw new Error("Need a terminating decimal");
    return text;
  }
  return fracTex(v);
}

const units = (n: number) => `${n} ${n === 1 ? "unit" : "units"}`;
const uni = (n: number) => (n < 0 ? `−${-n}` : `${n}`);

/* ------------------------------------------------ reciprocal branch */

const REC_X: [number, number] = [-2, 10];
// Tall enough for a shift of 5 with the wrong-way graph still in view.
const REC_Y: [number, number] = [-7, 7];

function reciprocalPlot() {
  return graph({
    x: REC_X,
    y: REC_Y,
    grid: 1,
    tick: 2,
    aspect: 1,
    axisNames: ["x", "y"],
  });
}

/** a/x + level, drawn only for positive x so the pole on the y-axis is not crossed. */
function reciprocalCurve(
  plot: ReturnType<typeof graph>,
  a: number,
  level: number,
  color: "accent" | "ink",
) {
  return plot.curve(f.rational([level, a], [1, 0]), {
    color,
    domain: [0.25, 10],
    // The window cuts the branch off. Closed ends would mark those cuts as points.
    ends: ["none", "none"],
  });
}

function quarterText(n: number): string {
  const scaled = Math.round(n * 4);
  const neg = scaled < 0;
  const abs = Math.abs(scaled);
  const whole = Math.floor(abs / 4);
  const rem = abs % 4;
  const frac = rem === 0 ? "" : rem === 1 ? ".25" : rem === 2 ? ".5" : ".75";
  return `${neg ? "−" : ""}${whole}${frac}`;
}

function reciprocalLabel(a: number, level: number): string {
  const way = a > 0 ? "falling" : "rising";
  const y = quarterText(level + a / 4);
  return `To the right of the y-axis, a curve ${way} toward the horizontal line y = ${uni(level)} and passing through (4, ${y}).`;
}

/**
 * The nonnegative branch of a/x + q, and the same branch after adding k.
 * Distractors keep the pole and the domain: the branch moved the wrong way,
 * left unchanged, or with k added to the numerator instead of the output.
 */
export function reciprocalShiftProblem(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
): GeneratedProblem {
  const a = pick(r, [1, -1, 2, -2, 3, -3]);
  // A level of 0 or -1 rides along the x-axis labels. Keep every branch
  // at least a full square above the axis, or at least two below it.
  const clear = (level: number) =>
    Math.abs(level) <= 6 && (level <= -2 || level >= 1);
  const q = pick(r, [-3, -2, 1, 2, 3]);
  const sign = r(0, 1) === 0 ? -1 : 1;
  const k = sign * r(1, 5);
  if (!clear(q) || !clear(q + k) || !clear(q - k))
    throw new Error("Need a reciprocal inside the window");
  // Adding k to the numerator instead of to the output: the curve keeps its
  // level and only bends more or less. That is the released mistake of
  // putting the shift inside the fraction.
  const inside = a + k;
  if (inside === 0) throw new Error("Need a curve for the shift inside");
  const wrong = [
    {
      a,
      level: q - k,
      why: (name: string) =>
        `${name} moves the curve ${k > 0 ? "down" : "up"} ${units(Math.abs(k))}. The number outside $f$ moves it ${k > 0 ? "up" : "down"}.`,
    },
    {
      a,
      level: q,
      why: (name: string) =>
        `${name} leaves the curve where it was. The number outside $f$ moves every point ${k > 0 ? "up" : "down"} ${units(Math.abs(k))}.`,
    },
    {
      a: inside,
      level: q,
      why: (name: string) =>
        `${name} puts the shift on the top of the fraction, so the curve still levels off at $y = ${uni(q)}$. The number outside $f$ ${k > 0 ? `adds ${k} to` : `subtracts ${-k} from`} every output and moves that level to $y = ${uni(q + k)}$.`,
    },
  ];
  const draw = (top: number, level: number, color: "accent" | "ink") =>
    sceneOf(reciprocalCurve(reciprocalPlot(), top, level, color)).build(CARD);
  const option = (
    top: number,
    level: number,
    feedback?: (name: string) => string,
  ): Candidate & { key: string } => ({
    key: `${top}:${level}`,
    description: reciprocalLabel(top, level),
    scene: draw(top, level, "accent"),
    ...(feedback ? { feedback } : {}),
  });
  const correct = option(a, q + k);
  const distractors = wrong.map((w) => option(w.a, w.level, w.why));
  const rule = `f(x) ${k > 0 ? "+" : "-"} ${Math.abs(k)}`;
  const way = k > 0 ? "up" : "down";
  const fromY = quarterText(q + a / 4);
  const toY = quarterText(q + k + a / 4);
  return problemOf(meta, seed, r, {
    prompt: `The graph of the rational function $f$ is shown for $x \\ge 0$. Which graph shows $y = ${rule}$ for $x \\ge 0$?`,
    label: "Choose the graph",
    noun: "Graph",
    figure: {
      kind: "scene",
      scene: sceneOf(reciprocalCurve(reciprocalPlot(), a, q, "ink")).build({
        title: "The graph of y = f(x) for x at least 0",
        width: 230,
        maxHeight: 230,
      }),
    },
    correct,
    distractors,
    hint: `The number outside $f$ moves every output ${way} ${units(Math.abs(k))} and leaves each input alone. The curve stays on $x \\ge 0$, and the horizontal level it approaches moves with the outputs.`,
    explanation: (name) => [
      "Adding a number outside a function moves every point up or down by that number. Inputs stay the same, so a vertical asymptote stays put.",
      `Here the curve is drawn for $x \\ge 0$ and approaches the horizontal line $y = ${uni(q)}$.`,
      `${k > 0 ? "Adding" : "Subtracting"} ${Math.abs(k)} moves that level to $y = ${uni(q + k)}$ and moves the point $(4, ${fromY})$ to $(4, ${toY})$.`,
      `${name} is the curve moved ${way} ${units(Math.abs(k))}.`,
    ],
    walkthrough: sceneOf(
      reciprocalCurve(
        reciprocalCurve(reciprocalPlot(), a, q, "ink"),
        a,
        q + k,
        "accent",
      ),
    ).build({
      title: "The curve and the curve moved up or down",
      width: 300,
      maxHeight: 300,
    }),
  });
}

/* --------------------------------------- exponential constant from a graph */

const BASES = [qq(1, 2), qq(2), qq(3), qq(4)] as const;

function powerTex(a: number, base: Q): string {
  const body =
    base.d === 1
      ? `${base.n}^{x}`
      : `\\left(\\frac{${base.n}}{${base.d}}\\right)^{x}`;
  if (a === 1) return body;
  if (a === -1) return `-${body}`;
  if (a < 0) return `-${-a}\\cdot ${body}`;
  return `${a}\\cdot ${body}`;
}

function plusConst(c: number): string {
  return c > 0 ? `+ ${c}` : `- ${-c}`;
}

function expLabel(a: number, base: Q, c: number): string {
  return `$f(x) = ${powerTex(a, base)} ${plusConst(c)}$`;
}

/**
 * Four expressions a·b^x + constant. The released choices share the power
 * and differ only in the constant, so an exponent shift is not offered.
 */
export function recoverExponential(r: Random): Case {
  for (let attempt = 0; attempt < 400; attempt++) {
    const a = pick(r, [-3, -2, -1, 1, 2, 3]);
    const base = pick(r, BASES);
    const c = r(-8, 8);
    const d = r(-6, 6);
    if (c === 0 || d === 0) continue;
    const asymptote = c + d;
    const intercept = a + c + d;
    const baseValue = base.n / base.d;
    // A constant equal to the printed shift, the coefficient or the base
    // can be picked by matching a number already on the page.
    const echoed = (v: number) =>
      v === 0 ||
      Math.abs(v) === Math.abs(a) ||
      Math.abs(v) === Math.abs(d) ||
      Math.abs(v) === baseValue;
    if (echoed(c)) continue;
    const mistakes: { v: number; feedback: string }[] = [
      {
        v: asymptote,
        feedback:
          "This uses the height the graph levels off toward. That height already includes the shift, so remove the shift once to get the constant of $f$.",
      },
      {
        v: intercept,
        feedback: `This uses the height where the graph meets the $y$-axis. At $x = 0$ the power is $1$, so that height still includes the coefficient $${a}$ and the shift.`,
      },
      {
        v: c - d,
        feedback:
          "This removes the shift twice. The graph's level is the constant of $f$ plus the shift, so the shift comes off once.",
      },
      {
        v: a + c,
        feedback:
          "This adds the coefficient to the constant of $f$. The coefficient multiplies the power. The constant is the graph's level with the shift removed once.",
      },
      {
        v: asymptote - a,
        feedback:
          "This subtracts the coefficient from the height the graph levels off toward. That height is the constant plus the shift, so only the shift comes off.",
      },
      {
        v: c + 2 * d,
        feedback:
          "This puts the shift onto the graph's level a second time. The level already includes the shift once.",
      },
    ].filter((m) => m.v !== c && !echoed(m.v) && Math.abs(m.v) <= 24);
    const level = mistakes.find((m) => m.v === asymptote);
    if (!level) continue;
    const others = mistakes.filter((m) => m !== level);
    const targetBelow = r(0, 3);
    const hits: [(typeof others)[number], (typeof others)[number]][] = [];
    for (let i = 0; i < others.length; i++) {
      for (let j = i + 1; j < others.length; j++) {
        const left = others[i]!;
        const right = others[j]!;
        const values = [level.v, left.v, right.v];
        if (new Set(values).size !== 3) continue;
        if (values.filter((v) => v < c).length !== targetBelow) continue;
        hits.push([left, right]);
      }
    }
    const pair = hits.length ? hits[r(0, hits.length - 1)]! : undefined;
    if (!pair) continue;
    let yLo = Math.min(-1, asymptote, intercept) - 1;
    let yHi = Math.max(1, asymptote, intercept) + 2;
    if (yHi - yLo > 12) continue;
    if (yHi - yLo < 8) yHi = yLo + 8;
    const xWin: [number, number] = [-3, 7];
    const scene = graph({
      id: "g",
      x: xWin,
      y: [yLo, yHi],
      grid: 1,
      tick: yHi - yLo > 10 ? 2 : 1,
      aspect: 1,
      axisNames: ["x", "y"],
    })
      .curve(f.exp(a, baseValue, { k: asymptote }), {
        features: ["asymptotes", "yint"],
      })
      .scene({ title: "The graph of y = f(x) plus a shift" });
    const correct = expLabel(a, base, c);
    const choices: Choice[] = [
      { label: correct, correct: true },
      { label: expLabel(a, base, level.v), feedback: level.feedback },
      { label: expLabel(a, base, pair[0].v), feedback: pair[0].feedback },
      { label: expLabel(a, base, pair[1].v), feedback: pair[1].feedback },
    ];
    const recover =
      d > 0 ? `${asymptote} - ${d} = ${c}` : `${asymptote} + ${-d} = ${c}`;
    const crossing = `${a} ${plusConst(c)} ${plusConst(d)} = ${intercept}`;
    const undo = d > 0 ? `Subtract ${d} from` : `Add ${-d} to`;
    return {
      prompt: `The graph of $y = f(x) ${plusConst(d)}$ is shown. Which equation defines $f$?`,
      choices,
      scene,
      tags: ["recover-exponential"],
      hint: `The graph levels off at the constant of $f$ plus the shift. ${undo} that level. At $x = 0$ the power equals $1$, so the crossing height still includes the coefficient.`,
      explanation: [
        `The graph is $f$ moved ${d > 0 ? "up" : "down"} ${units(Math.abs(d))}. Its horizontal level is that shift added to the constant of $f$.`,
        `The level is $${asymptote}$, so the constant is $${recover}$.`,
        `Check at $x = 0$, where the power is $1$: the graph crosses at $${crossing}$, the marked point.`,
        `So ${correct}.`,
      ],
      hintCue: [
        step(
          "The curve levels off along this dashed line.",
          act.highlight("g.curve.0.asymptote.y"),
        ),
        step(
          "It meets the y-axis at this point.",
          act.highlight("g.curve.0.yint"),
        ),
      ],
      walkthrough: scene,
    };
  }
  throw new Error("recover-exponential: no instance");
}

/* -------------------------------------------- shifted polynomial table */

function factorTex(root: number): string {
  if (root === 0) return "x";
  return root > 0 ? `(x-${root})` : `(x+${-root})`;
}

function cubicTex(a: number, roots: readonly number[]): string {
  // A bare x factor leads, as tests write it: -4x(x-12)(x+2).
  const ordered = [...roots.filter((v) => v === 0), ...roots.filter((v) => v !== 0)];
  const body = ordered.map(factorTex).join("");
  if (a === 1) return body;
  if (a === -1) return `-${body}`;
  return a < 0 ? `-${-a}${body}` : `${a}${body}`;
}

function tableTex(xs: readonly number[], ys: readonly number[]): string {
  const body = xs.map((x, i) => `${x} & ${ys[i]}`).join(" \\\\ ");
  return `$\\begin{array}{c|c} x & y \\\\ \\hline ${body} \\end{array}$`;
}

/**
 * Tables for y = f(x) + k at the zeros of a factored cubic. The released
 * choices keep those inputs and use k, the opposite of k, or the input
 * with the shift added or subtracted.
 */
export function shiftedPolynomialTable(r: Random): Case {
  const zeros = new Set<number>();
  while (zeros.size < 3) zeros.add(r(-12, 12));
  const roots = shuffle(r, [...zeros]);
  const a = pick(r, [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5]);
  let k = r(-20, 20);
  if (k === 0) k = r(0, 1) === 0 ? -1 : 1;
  const xs = roots;
  const correctYs = xs.map(() => k);
  const opposite = xs.map(() => -k);
  const added = xs.map((x) => x + k);
  const subtracted = xs.map((x) => x - k);
  const cubic = cubicTex(a, roots);
  const shift = plusConst(k);
  const correct = tableTex(xs, correctYs);
  const outWord = k > 0 ? `adding ${k}` : `subtracting ${-k}`;
  const choices: Choice[] = [
    { label: correct, correct: true },
    {
      label: tableTex(xs, opposite),
      feedback:
        k > 0
          ? `These outputs subtract $${k}$. At each listed input $f$ is $0$, so the output is $${k}$, not $${-k}$.`
          : `These outputs add $${-k}$. At each listed input $f$ is $0$, so the output is $${k}$, not $${-k}$.`,
    },
    {
      label: tableTex(xs, added),
      feedback: `Each output is the input after ${outWord}. The shift acts on the output, not the input: $f$ is $0$ there, so the output is $${k}$.`,
    },
    {
      label: tableTex(xs, subtracted),
      feedback: `Each output is the input with the shift reversed. The shift acts on the output, not the input: $f$ is $0$ there, so the output is $${k}$.`,
    },
  ];
  const step =
    k > 0 ? `0 + ${k} = ${k}` : `0 - ${-k} = ${k}`;
  return {
    prompt: `The function $f$ is given by $f(x) = ${cubic}$. Which table shows values of $y = f(x) ${shift}$?`,
    choices,
    tags: ["shifted-table"],
    hint: `At each listed input a factor of $f(x) = ${cubic}$ is $0$, so $f$ is $0$. ${k > 0 ? `Add $${k}$ to` : `Subtract $${-k}$ from`} that output.`,
    explanation: [
      `Each listed input makes one factor of $f(x) = ${cubic}$ equal $0$, so $f$ is $0$ there.`,
      `Then $y = ${step}$ at every one of these inputs.`,
      `The matching table is ${correct}`,
    ],
  };
}

/* ----------------------------------------- geometric lists and nth terms */

export type SequenceDraw = {
  variant: 5 | 6;
  first: number;
  ratio: { p: number; q: number };
  spec: {
    prompt: string;
    hint: string;
    explanation: string[];
    correct: string;
    wrong: { label: string; feedback: string }[];
  };
};

const TENTH_RATIOS = [
  qq(7, 10),
  qq(9, 10),
  qq(11, 10),
  qq(11, 10),
  qq(11, 10),
  qq(12, 10),
  qq(13, 10),
];
const INT_RATIOS = [2, 3, 4, 5, -2, -3, -4, -5].map((n) => qq(n));
const FRAC_RATIOS = [qq(1, 2), qq(2, 3), qq(3, 2)];

function geoTerms(first: Q, ratio: Q, count: number): Q[] {
  const out = [first];
  for (let i = 1; i < count; i++) out.push(qMul(out[i - 1]!, ratio));
  return out;
}

function sameList(a: readonly Q[], b: readonly Q[]) {
  return a.every((v, i) => qEq(v, b[i]!));
}

function tooBig(terms: readonly Q[]) {
  return terms.some((v) => Math.abs(v.n) / v.d >= 1000);
}

function listTex(terms: readonly Q[], decimal: boolean): string {
  return `$${terms.map((v) => show(v, decimal)).join(", ")}$`;
}

function parensBase(v: Q, decimal: boolean): string {
  const text = show(v, decimal);
  if (!decimal && v.d !== 1)
    return `\\left(${text}\\right)`;
  return v.n < 0 ? `(${text})` : `(${text})`;
}

function coefTex(v: Q, decimal: boolean): string {
  const text = show(v, decimal);
  if (!decimal && v.d !== 1) return text;
  return text;
}

function powerExpr(coef: Q, base: Q, decimal: boolean): string {
  const lead = coefTex(coef, decimal);
  const body = `${parensBase(base, decimal)}^{n-1}`;
  if (qNeg(coef)) return `${lead}${body}`;
  return `${lead}${body}`;
}

function linearExpr(first: Q, step: Q, decimal: boolean): string {
  const a = show(first, decimal);
  const mag = show(qAbs(step), decimal);
  return step.n > 0 ? `${a} + ${mag}(n-1)` : `${a} - ${mag}(n-1)`;
}

function ratioPhrase(ratio: Q, decimal: boolean): string {
  return show(ratio, decimal);
}

export function sequenceListDraw(r: Random, task: "first-four" | "from-list"): SequenceDraw {
  for (let attempt = 0; attempt < 100; attempt++) {
    const kind = r(0, 4);
    const ratio =
      kind <= 1 ? pick(r, TENTH_RATIOS) : kind <= 3 ? pick(r, INT_RATIOS) : pick(r, FRAC_RATIOS);
    const tenth = task === "first-four" ? r(0, 2) === 0 : r(0, 1) === 0;
    let first: Q;
    if (tenth) {
      let n = r(-1200, 1200);
      if (n % 10 === 0) n += r(0, 1) === 0 ? 1 : -1;
      if (n === 0) n = 3;
      first = qq(n, 10);
    } else {
      let n = r(2, 120) * (r(0, 1) === 0 ? -1 : 1);
      if (task === "from-list" && Math.abs(n) === 1) n = 2 * Math.sign(n);
      first = qq(n);
    }
    if (first.n === 0 || qEq(first, ratio) || qEq(first, qq(-ratio.n, ratio.d)))
      continue;
    if (task === "from-list" && (Math.abs(first.n) === first.d)) continue;
    const correct = geoTerms(first, ratio, 4);
    const multipliedAndAdded = geoTerms(first, qAdd(ratio, qq(1)), 4);
    const minusOne: Q[] = [first];
    for (let i = 1; i < 4; i++)
      minusOne.push(qSub(qMul(minusOne[i - 1]!, ratio), qq(1)));
    const added = [0, 1, 2, 3].map((i) => qAdd(first, qMul(ratio, qq(i))));
    const lists = [correct, multipliedAndAdded, minusOne, added];
    if (lists.some(tooBig)) continue;
    const distinct = lists.every((list, i) =>
      lists.every((other, j) => j === i || !sameList(list, other)),
    );
    if (!distinct) continue;
    const second = correct[1]!;
    const difference = qSub(second, first);
    if (
      task === "from-list" &&
      (qEq(qAbs(difference), qq(1)) || qEq(qAbs(second), qq(1)))
    )
      continue;
    const numbers = task === "first-four" ? lists.flat() : [...correct, difference, second, ratio, first];
    const decimal = numbers.every((v) => decimalOf(v) != null);
    if (task === "first-four") {
      const shownRatio = ratioPhrase(ratio, decimal);
      const shownFirst = show(first, decimal);
      const recursive = `${shownRatio}a_{n-1}`;
      return {
        variant: 5,
        first: first.n / first.d,
        ratio: { p: ratio.n, q: ratio.d },
        spec: {
          prompt: `A sequence is defined by $a_1 = ${shownFirst}$ and $a_n = ${recursive}$ for every whole number $n$ greater than $1$. Which list gives the first four terms?`,
          hint: `The first term is $${shownFirst}$. Multiply it by $${shownRatio}$ to get the next term, then multiply that result by $${shownRatio}$ again, until there are four terms.`,
          explanation: termExplanation(correct, ratio, decimal, shownFirst, shownRatio),
          correct: listTex(correct, decimal),
          wrong: [
            {
              label: listTex(multipliedAndAdded, decimal),
              feedback:
                "Each step multiplied by the ratio and then added the previous term. The rule only multiplies by the ratio.",
            },
            {
              label: listTex(minusOne, decimal),
              feedback:
                "Each step multiplied by the ratio and then subtracted $1$. The rule only multiplies by the ratio, and that product is the next term.",
            },
            {
              label: listTex(added, decimal),
              feedback:
                "The ratio was added at each step. A geometric sequence multiplies by the ratio.",
            },
          ],
        },
      };
    }
    const expr = powerExpr(first, ratio, decimal);
    const swapped = powerExpr(ratio, first, decimal);
    const byDifference = linearExpr(first, difference, decimal);
    const bySecond = linearExpr(first, second, decimal);
    const exprs = [expr, swapped, byDifference, bySecond];
    if (new Set(exprs).size !== 4) continue;
    const shownTerms = correct.map((v) => `$${show(v, decimal)}$`).join(", ");
    return {
      variant: 6,
      first: first.n / first.d,
      ratio: { p: ratio.n, q: ratio.d },
      spec: {
        prompt: `The first four terms of a geometric sequence are ${shownTerms}. Which expression gives term $n$, where $n \\ge 1$?`,
        hint: `Divide the second term, $${show(second, decimal)}$, by the first term, $${show(first, decimal)}$, to find the common ratio. Term $n$ is $${show(first, decimal)}$ multiplied by that ratio $n - 1$ times.`,
        explanation: ruleExplanation(correct, ratio, decimal, expr),
        correct: `$${expr}$`,
        wrong: [
          {
            label: `$${swapped}$`,
            feedback:
              "The first term and the ratio are swapped. The first term is the starting value, and the ratio is the base of the power.",
          },
          {
            label: `$${byDifference}$`,
            feedback:
              "This adds the difference of the first two terms at every step. The terms multiply by the ratio, so the change is not constant.",
          },
          {
            label: `$${bySecond}$`,
            feedback:
              "This adds the second term at every step. The second term is a value in the sequence, not the amount added.",
          },
        ],
      },
    };
  }
  throw new Error("sequence list: no instance");
}

function termExplanation(
  terms: readonly Q[],
  ratio: Q,
  decimal: boolean,
  shownFirst: string,
  shownRatio: string,
): string[] {
  const factor = qNeg(ratio) ? `(${shownRatio})` : shownRatio;
  const steps = [1, 2, 3].map((i) => {
    const prev = show(terms[i - 1]!, decimal);
    const next = show(terms[i]!, decimal);
    return `$${prev} \\cdot ${factor} = ${next}$`;
  });
  return [
    `The first term is $${shownFirst}$, and each next term multiplies by $${shownRatio}$.`,
    steps.join(", ") + ".",
    `The first four terms are ${listTex(terms, decimal)}.`,
  ];
}

function ruleExplanation(
  terms: readonly Q[],
  ratio: Q,
  decimal: boolean,
  expr: string,
): string[] {
  const first = show(terms[0]!, decimal);
  const second = show(terms[1]!, decimal);
  const ratioText = show(ratio, decimal);
  const divisor = qNeg(terms[0]!) ? `(${first})` : first;
  const quotient =
    decimal && terms[0]!.d === 1 && terms[1]!.d === 1
      ? `$${second} \\div ${divisor} = ${ratioText}$`
      : `The second term divided by the first term is $${ratioText}$`;
  return [
    `The first term is $${first}$.`,
    `${quotient}. The same quotient relates the later terms, so the common ratio is $${ratioText}$.`,
    `Term $n$ multiplies the first term by that ratio $n - 1$ times: $${expr}$. At $n = 1$ the exponent is $0$, and the value is the first term.`,
  ];
}
