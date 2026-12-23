import { createHash } from "node:crypto";
import type {
  GeneratedProblem,
  SemanticFigure,
  TemplateMetadata,
} from "./contracts";
import {
  defineGenerate,
  entry,
  need,
  pick,
  shuffle,
  type Random,
} from "./multi-part-support";
import { piTex, unitCircleScene } from "./unit-circle-extension-kit";
import { defineAxis } from "./variation/axes";

/**
 * Trigonometric inequalities on one turn: where a sine or cosine condition
 * holds, where two of them hold together, and when a periodic model is above
 * or below a level. One type, `trig-inequality-intervals` (single choice of
 * interval sentences).
 *
 * Every boundary is a special angle, so the model is exact: angles are whole
 * twelfths of π. A condition is an arc of the circle, found from the angle
 * of its boundary (the generator never evaluates a sine or cosine to decide
 * a key). A window of one turn is cut into the points k·π/12 and the gaps
 * between them; a solution set is the list of those pieces that lie on the
 * arc. The wrong choices are the sets a named mistake produces.
 */

export const trigInequalityTemplates: readonly TemplateMetadata[] = [
  {
    id: "trig-inequality-intervals",
    version: 1,
    title: "Where a trigonometric inequality holds",
    skillId: "trigonometric-equations",
    gradeBand: "9–12",
    difficultyOffset: 0.5,
    requiredResponseCapability: "single-choice-v1",
    requiredFigureCapability: "scenes-v1",
    description:
      "Choose the interval of angles in one turn where a sine or cosine inequality holds, where a cosine condition and a sine condition both hold, or the times when a periodic model is above or below a level. Every boundary is a special angle, and the ends are open or closed as the signs say.",
  },
];

/* --------------------------------------------------------------- model */

type Fn = "sin" | "cos";
type Op = ">" | "<" | ">=" | "<=";
/** fn(angle) op value, where the value is level −3…3: 0, ±1/2, ±√2/2, ±√3/2. */
export interface Condition {
  fn: Fn;
  level: number;
  op: Op;
}
interface Arc {
  /** Twelfths of π. */
  start: number;
  len: number;
  closed: boolean;
}
/** One turn, cut into atoms j = first…last: the point lo + j/2 twelfths for
 * an even j, the open gap around it for an odd j. */
interface Win {
  lo: number;
  first: number;
  last: number;
}
type Atoms = boolean[];

/** arcsin of the level's size, in twelfths of π. */
const REF = [0, 2, 3, 4] as const;
const VALUE_TEX = [
  "0",
  "\\frac{1}{2}",
  "\\frac{\\sqrt{2}}{2}",
  "\\frac{\\sqrt{3}}{2}",
] as const;
const DOUBLE_TEX = ["0", "1", "\\sqrt{2}", "\\sqrt{3}"] as const;
const OP_TEX: Record<Op, string> = {
  ">": ">",
  "<": "<",
  ">=": "\\ge ",
  "<=": "\\le ",
};
const REVERSED: Record<Op, Op> = { ">": "<", "<": ">", ">=": "<=", "<=": ">=" };
const STRICT_FLIP: Record<Op, Op> = {
  ">": ">=",
  ">=": ">",
  "<": "<=",
  "<=": "<",
};
const levelTex = (level: number, doubled = false) =>
  `${level < 0 ? "-" : ""}${(doubled ? DOUBLE_TEX : VALUE_TEX)[Math.abs(level)]}`;
const mod24 = (n: number) => ((n % 24) + 24) % 24;

/** The arc of the circle where the condition holds, from its boundary
 * angle: cos θ > v between −arccos v and arccos v, sin θ > v between
 * arcsin v and π − arcsin v, and the rest of the circle for "<". */
function arcOf(c: Condition): Arc {
  const b = Math.sign(c.level) * REF[Math.abs(c.level)]!;
  const closed = c.op.length === 2;
  const greater = c.op.startsWith(">");
  if (c.fn === "cos") {
    const a = 6 - b;
    return greater
      ? { start: -a, len: 2 * a, closed }
      : { start: a, len: 24 - 2 * a, closed };
  }
  return greater
    ? { start: b, len: 12 - 2 * b, closed }
    : { start: 12 - b, len: 12 + 2 * b, closed };
}
function atomsOf(c: Condition, w: Win): Atoms {
  const arc = arcOf(c);
  return Array.from({ length: 49 }, (_, j) => {
    if (j < w.first || j > w.last) return false;
    const d = mod24(w.lo + j / 2 - arc.start);
    return d === 0 || d === arc.len ? arc.closed : d < arc.len;
  });
}
/** The window's points where the two sides are equal, in twelfths. */
function boundariesOf(c: Condition, w: Win): number[] {
  const arc = arcOf(c);
  const out: number[] = [];
  for (let j = w.first; j <= w.last; j++) {
    if (j % 2) continue;
    const d = mod24(w.lo + j / 2 - arc.start);
    if (d === 0 || d === arc.len) out.push(w.lo + j / 2);
  }
  return out;
}
const both = (a: Atoms, b: Atoms) => a.map((x, j) => x && b[j]!);
const either = (a: Atoms, b: Atoms) => a.map((x, j) => x || b[j]!);
const same = (a: Atoms, b: Atoms) => a.every((x, j) => x === b[j]);
function runsOf(set: Atoms): [number, number][] {
  const runs: [number, number][] = [];
  for (let j = 0; j < set.length; j++) {
    if (!set[j]) continue;
    const last = runs.at(-1);
    if (last && last[1] === j - 1) last[1] = j;
    else runs.push([j, j]);
  }
  return runs;
}
/** One or two intervals, no lone point, and not the whole window. */
function proper(set: Atoms, w: Win): boolean {
  const runs = runsOf(set);
  if (runs.length < 1 || runs.length > 2) return false;
  if (runs.some(([a, b]) => a === b && a % 2 === 0)) return false;
  return !(runs.length === 1 && runs[0]![0] === w.first && runs[0]![1] === w.last);
}
/** The set as interval sentences: "$a<\theta\le b$ or $c\le\theta<d$". */
function sentence(
  set: Atoms,
  w: Win,
  name: string,
  at: (twelfths: number) => string,
): string {
  return runsOf(set)
    .map(([a, b]) => {
      const left =
        a % 2 === 0
          ? `${at(w.lo + a / 2)}\\le `
          : `${at(w.lo + (a - 1) / 2)}<`;
      const right =
        b % 2 === 0
          ? `\\le ${at(w.lo + b / 2)}`
          : `<${at(w.lo + (b + 1) / 2)}`;
      return `$${left}${name}${right}$`;
    })
    .join(" or ");
}

const ANGLE_WINDOWS = {
  zero: { lo: 0, first: 0, last: 47, tex: "0\\le\\theta<2\\pi" },
  centered: { lo: -12, first: 1, last: 48, tex: "-\\pi<\\theta\\le\\pi" },
} as const;
const angleAt = (k: number) => piTex(k, 12);
const condTex = (c: Condition, doubled: boolean, name = "\\theta") =>
  `${doubled && c.level !== 0 ? "2" : ""}\\${c.fn}${name}${OP_TEX[c.op]}${levelTex(c.level, doubled)}`;
const equationTex = (c: Condition, doubled: boolean, name = "\\theta") =>
  `${doubled && c.level !== 0 ? "2" : ""}\\${c.fn}${name}=${levelTex(c.level, doubled)}`;
const SWAP = [0, 3, 2, 1] as const;
/** The same condition with 1/2 and √3/2 exchanged: the slip of taking the
 * complementary special angle. */
const complementary = (c: Condition): Condition => ({
  ...c,
  level: Math.sign(c.level) * SWAP[Math.abs(c.level)]!,
});
const word = (fn: Fn) => (fn === "sin" ? "sine" : "cosine");
const listAnd = (items: string[]) =>
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

type Opt = { label: string; correct?: true; feedback?: string };
interface Wrong {
  set: Atoms;
  feedback: string;
}
/** Up to `n` more wrong sets from the pool: proper, not the key, all
 * different. */
function take(
  chosen: Wrong[],
  pool: readonly Wrong[],
  n: number,
  key: Atoms,
  w: Win,
) {
  let added = 0;
  for (const c of pool) {
    if (added === n) break;
    if (!proper(c.set, w) || same(c.set, key)) continue;
    if (chosen.some((x) => same(x.set, c.set))) continue;
    chosen.push(c);
    added++;
  }
}

function choiceProblem(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
  built: {
    prompt: string;
    options: Opt[];
    hint: string;
    explanation: string[];
    figure?: SemanticFigure;
  },
): GeneratedProblem {
  const options = shuffle(r, [...built.options]);
  need(
    options.length === 4 &&
      options.filter((o) => o.correct).length === 1 &&
      new Set(options.map((o) => o.label)).size === 4,
    "four distinct options",
  );
  let answer = "";
  const choiceFeedback: Record<string, string> = {};
  const shownOptions = options.map((o, i) => {
    const id = `option-${"abcd"[i]}`;
    if (o.correct) answer = id;
    else choiceFeedback[id] = o.feedback!;
    return { id, label: o.label };
  });
  return {
    public: {
      id: createHash("sha256")
        .update(JSON.stringify([meta.id, meta.version, seed]))
        .digest("hex"),
      templateId: meta.id,
      templateVersion: 1,
      seed,
      prompt: built.prompt,
      skillId: meta.skillId,
      response: {
        kind: "choice",
        label: "Choose one answer",
        options: shownOptions,
      },
      ...(built.figure ? { figure: built.figure } : {}),
    },
    answer,
    hint: built.hint,
    explanation: built.explanation,
    choiceFeedback,
  };
}

const circleFigure = (): SemanticFigure => ({
  kind: "scene",
  scene: unitCircleScene({
    title:
      "The unit circle: a circle of radius 1 centered at the origin, with the point (1, 0) marked. No angle is marked.",
  }),
});
const SPECIAL =
  "Recall that $\\sin\\frac{\\pi}{6}=\\cos\\frac{\\pi}{3}=\\frac{1}{2}$ and $\\sin\\frac{\\pi}{3}=\\cos\\frac{\\pi}{6}=\\frac{\\sqrt{3}}{2}$.";
/** "=0.5" for a value that two decimal places show exactly, "\approx0.71"
 * otherwise. */
const two = (x: number) => {
  const shown = Number(x.toFixed(2));
  return `${Math.abs(x - shown) < 1e-9 ? "=" : "\\approx"}${shown}`;
};
/** An angle inside the set, away from its ends where it can be: 24ths of π. */
function insideAngle(set: Atoms, w: Win): number {
  const [a, b] = runsOf(set)[0]!;
  const mid = (a + b) / 2;
  const inner = Array.from({ length: b - a + 1 }, (_, i) => a + i).filter(
    (j) => j % 2 === 1 || (j !== a && j !== b),
  );
  inner.sort(
    (x, y) => (x % 2) - (y % 2) || Math.abs(x - mid) - Math.abs(y - mid),
  );
  return 2 * w.lo + inner[0]!;
}

/* -------------------------------------------- 1 and 2. angles on a turn */

const drawCondition = (r: Random, fn: Fn): Condition => ({
  fn,
  level: r(-3, 3),
  op: pick(r, [">", "<", ">=", "<="] as const),
});
/** "On this interval, cos θ = 1/2 at θ = … . … So cos θ > 1/2 for …". */
function conditionStep(
  c: Condition,
  doubled: boolean,
  w: Win,
  windowTex: string,
): string {
  const lead =
    doubled && c.level !== 0
      ? `Divide both sides of $${condTex(c, true)}$ by 2 to get $${condTex(c, false)}$. `
      : "";
  const at = boundariesOf(c, w).map((k) => `$\\theta=${angleAt(k)}$`);
  const coordinate = c.fn === "cos" ? "$x$-coordinate" : "$y$-coordinate";
  const side = c.op.startsWith(">")
    ? c.fn === "cos"
      ? "to the right of"
      : "above"
    : c.fn === "cos"
      ? "to the left of"
      : "below";
  const ends = c.op.length === 2 ? "with" : "without";
  return `${lead}For $${windowTex}$, $${equationTex(c, false)}$ at ${listAnd(at)}. On the unit circle, $\\${c.fn}\\theta$ is the ${coordinate} of the point for the angle $\\theta$. So $${condTex(c, false)}$ on the part of the circle ${side} those two points, ${ends} the points themselves: ${sentence(atomsOf(c, w), w, "\\theta", angleAt)}.`;
}

function angleProblem(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
  form: "two-conditions" | "one-condition",
): GeneratedProblem {
  const window = pick(r, ["zero", "centered"] as const);
  const w = ANGLE_WINDOWS[window];
  const figure = r(0, 1) === 1 ? circleFigure() : undefined;
  const text = (set: Atoms) => sentence(set, w, "\\theta", angleAt);

  if (form === "one-condition") {
    const c = drawCondition(r, pick(r, ["sin", "cos"] as const));
    const doubled = r(0, 1) === 1;
    const key = atomsOf(c, w);
    need(proper(key, w), "a proper solution set");
    const other: Condition = { ...c, fn: c.fn === "sin" ? "cos" : "sin" };
    const pool: Wrong[] = shuffle(r, [
      {
        set: atomsOf({ ...c, op: REVERSED[c.op] }, w),
        feedback: `This is the other arc between the boundary angles. Test one angle inside this choice in $${condTex(c, doubled)}$: the condition is false there.`,
      },
      ...(Math.abs(c.level) % 2
        ? [
            {
              set: atomsOf(complementary(c), w),
              feedback: `These boundaries belong to $${equationTex(complementary(c), false)}$, not to $${equationTex(c, false)}$. ${SPECIAL}`,
            },
          ]
        : []),
      {
        set: atomsOf(other, w),
        feedback: `These boundaries belong to the ${word(other.fn)}: they solve $${equationTex(other, false)}$. The condition is about the ${word(c.fn)}.`,
      },
      ...(c.level !== 0
        ? [
            {
              set: atomsOf({ ...c, level: -c.level }, w),
              feedback: `These boundaries belong to $${equationTex({ ...c, level: -c.level }, false)}$. Keep the sign of the number on the right side.`,
            },
          ]
        : []),
      {
        set: atomsOf({ ...c, op: STRICT_FLIP[c.op] }, w),
        feedback:
          c.op.length === 2
            ? "At the boundary angles the two sides are equal, and this sign allows that. The ends are included."
            : "At the boundary angles the two sides are equal, and this sign does not allow that. The ends are not included.",
      },
    ]);
    const chosen: Wrong[] = [];
    take(chosen, pool, 3, key, w);
    take(
      chosen,
      [
        {
          set: atomsOf({ ...other, op: REVERSED[c.op] }, w),
          feedback: `These boundaries belong to the ${word(other.fn)}. The condition is about the ${word(c.fn)}.`,
        },
      ],
      3 - chosen.length,
      key,
      w,
    );
    need(chosen.length === 3, "three wrong sets");
    const probe = insideAngle(key, w);
    const value = Math[c.fn]((probe * Math.PI) / 24);
    return choiceProblem(meta, seed, r, {
      prompt: `Find all values of $\\theta$, with $${w.tex}$, for which $${condTex(c, doubled)}$.`,
      options: [
        { label: text(key), correct: true },
        ...chosen.map((x) => ({ label: text(x.set), feedback: x.feedback })),
      ],
      ...(figure ? { figure } : {}),
      hint: `Start with the boundary angles: solve $${equationTex(c, doubled)}$ as an equation for $${w.tex}$. Those two angles cut the circle into two arcs. Test one angle on each arc to see where the condition is true.`,
      explanation: [
        conditionStep(c, doubled, w, w.tex),
        `Check one angle from the answer, $\\theta=${piTex(probe, 24)}$: $\\${c.fn}\\theta${two(value)}$, so the condition is true there.`,
        c.op.length === 2
          ? "The sign allows the two sides to be equal, so the boundary angles belong to the answer."
          : "The sign does not allow the two sides to be equal, so the boundary angles are left out.",
      ],
    });
  }

  const cosC = drawCondition(r, "cos");
  const sinC = drawCondition(r, "sin");
  const [cosDoubled, sinDoubled] = [r(0, 1) === 1, r(0, 1) === 1];
  const cosSet = atomsOf(cosC, w);
  const sinSet = atomsOf(sinC, w);
  const key = both(cosSet, sinSet);
  need(runsOf(key).length === 1 && proper(key, w), "one unbroken overlap");
  // Neither arc contains the other, even up to its end points: otherwise
  // solving one condition alone would give the answer.
  const apart = (a: Atoms, b: Atoms) =>
    a.some((x, j) => j % 2 === 1 && x !== b[j]);
  need(
    apart(key, cosSet) && apart(key, sinSet),
    "conditions that do not contain each other",
  );
  const swapped = both(
    atomsOf(complementary(cosC), w),
    atomsOf(complementary(sinC), w),
  );
  const similar: Wrong[] = shuffle(r, [
    {
      set: swapped,
      feedback: `These boundaries come from the wrong special angle. ${SPECIAL}`,
    },
    {
      set: both(atomsOf({ ...cosC, op: REVERSED[cosC.op] }, w), sinSet),
      feedback: `On this arc the sine condition holds, but the cosine condition does not. Test one angle inside this choice in $${condTex(cosC, cosDoubled)}$.`,
    },
    {
      set: both(cosSet, atomsOf({ ...sinC, op: REVERSED[sinC.op] }, w)),
      feedback: `On this arc the cosine condition holds, but the sine condition does not. Test one angle inside this choice in $${condTex(sinC, sinDoubled)}$.`,
    },
  ]);
  const larger: Wrong[] = shuffle(r, [
    {
      set: cosSet,
      feedback: `This is everywhere the cosine condition holds. Keep only the part where $${condTex(sinC, sinDoubled)}$ is true as well.`,
    },
    {
      set: sinSet,
      feedback: `This is everywhere the sine condition holds. Keep only the part where $${condTex(cosC, cosDoubled)}$ is true as well.`,
    },
    {
      set: either(cosSet, sinSet),
      feedback:
        "This is where at least one condition holds. The word “and” asks for the angles where both hold at once.",
    },
  ]);
  const chosen: Wrong[] = [];
  take(chosen, similar, r(1, 2), key, w);
  take(chosen, larger, 3 - chosen.length, key, w);
  take(chosen, similar, 3 - chosen.length, key, w);
  need(chosen.length === 3, "three wrong sets");
  const probe = insideAngle(key, w);
  const angle = (probe * Math.PI) / 24;
  return choiceProblem(meta, seed, r, {
    prompt: `Find all values of $\\theta$, with $${w.tex}$, for which $${condTex(cosC, cosDoubled)}$ and $${condTex(sinC, sinDoubled)}$.`,
    options: [
      { label: text(key), correct: true },
      ...chosen.map((x) => ({ label: text(x.set), feedback: x.feedback })),
    ],
    ...(figure ? { figure } : {}),
    hint: `Start with the boundary angles: solve $${equationTex(cosC, cosDoubled)}$ and $${equationTex(sinC, sinDoubled)}$ as equations. Then mark, for each condition, the arc of the unit circle where it is true. Which angles lie on both arcs?`,
    explanation: [
      conditionStep(cosC, cosDoubled, w, w.tex),
      conditionStep(sinC, sinDoubled, w, w.tex),
      `Both conditions hold where the two parts overlap: ${text(key)}. An end of the overlap belongs to the answer only when both conditions are true at that angle.`,
      `Check one angle from the answer, $\\theta=${piTex(probe, 24)}$: $\\cos\\theta${two(Math.cos(angle))}$ and $\\sin\\theta${two(Math.sin(angle))}$, so both conditions are true there.`,
    ],
  });
}

/* ------------------------------------------------ 3. a model and a level */

type Form = "cos" | "neg-cos" | "sin";
interface Context {
  form: Form;
  name: string;
  /** The model sentence, up to its domain. */
  setting: (model: string, period: number) => string;
  /** "the depth". */
  noun: string;
  /** "11 feet". */
  amount: (value: string) => string;
  draw: (r: Random) => { A: number; D: number; P: number };
}
const CONTEXTS: readonly Context[] = [
  {
    form: "cos",
    name: "d",
    setting: (model, P) =>
      `The depth of the water at a pier, in feet, $t$ hours after a high tide is modeled by $${model}$ for $0\\le t\\le ${P}$.`,
    noun: "the depth",
    amount: (v) => `${v} feet`,
    draw: (r) => ({ A: 2 * r(1, 3), D: r(8, 14), P: 12 }),
  },
  {
    form: "neg-cos",
    name: "h",
    setting: (model, P) =>
      `A rider gets on a Ferris wheel at its lowest point. The rider's height above the ground, in meters, $t$ seconds later is modeled by $${model}$ for $0\\le t\\le ${P}$, which is one full turn.`,
    noun: "the rider's height",
    amount: (v) => `${v} meters`,
    draw: (r) => {
      const A = 2 * r(5, 12);
      return { A, D: A + r(2, 4), P: pick(r, [24, 36, 48, 60] as const) };
    },
  },
  {
    form: "sin",
    name: "y",
    setting: (model, P) =>
      `A buoy bobs on the waves. Its height above the calm water level, in centimeters, $t$ seconds after a timer starts is modeled by $${model}$ for $0\\le t\\le ${P}$.`,
    noun: "the buoy's height",
    amount: (v) => `${v} centimeters`,
    draw: (r) => ({ A: 10 * r(1, 4) + 2 * r(0, 4), D: 0, P: 12 }),
  },
  {
    form: "sin",
    name: "T",
    setting: (model, P) =>
      `The temperature in a greenhouse, in degrees Celsius, $t$ hours after 9 a.m. is modeled by $${model}$ for $0\\le t\\le ${P}$.`,
    noun: "the temperature",
    amount: (v) => `${v} °C`,
    draw: (r) => ({ A: 2 * r(2, 4), D: r(18, 24), P: 24 }),
  },
];
const COMPARE: Record<Op, string> = {
  ">": "greater than",
  "<": "less than",
  ">=": "at least",
  "<=": "at most",
};
const CONTEXT_WINDOW: Win = { lo: 0, first: 0, last: 48 };
const prose = (n: number) => (n < 0 ? `−${-n}` : String(n));

function contextProblem(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
): GeneratedProblem {
  const ctx = pick(r, CONTEXTS);
  const { A, D, P } = ctx.draw(r);
  const side = pick(r, [-1, -1, 0, 1, 1] as const);
  const ask = pick(r, [">", "<", ">=", "<="] as const);
  const k = D + (side * A) / 2;
  const w = CONTEXT_WINDOW;
  const inner = `\\frac{\\pi}{${P / 2}}t`;
  const fnTex = `\\${ctx.form === "sin" ? "sin" : "cos"}\\left(${inner}\\right)`;
  const model =
    ctx.form === "neg-cos"
      ? `${D}-${A}${fnTex}`
      : D === 0
        ? `${A}${fnTex}`
        : `${D}+${A}${fnTex}`;
  // The same condition about the angle u = (2π/P)t.
  const c: Condition =
    ctx.form === "neg-cos"
      ? { fn: "cos", level: -side, op: REVERSED[ask] }
      : { fn: ctx.form, level: side, op: ask };
  const timeAt = (twelfths: number) => {
    const t = (twelfths * P) / 24;
    need(Number.isInteger(t), "whole boundary times");
    return String(t);
  };
  const text = (set: Atoms) => sentence(set, w, "t", timeAt);
  const key = atomsOf(c, w);
  need(proper(key, w), "a proper solution set");
  const amount = ctx.amount(prose(k));
  const compare = COMPARE[ask];
  // A time strictly inside the answer and one strictly outside, at a
  // quarter turn, where the model's value is a whole number.
  const valueAt = (twelfths: number) => {
    const q = (twelfths / 6) % 4;
    const unit =
      ctx.form === "sin" ? [0, 1, 0, -1][q]! : [1, 0, -1, 0][q]!;
    return ctx.form === "neg-cos" ? D - A * unit : D + A * unit;
  };
  const edges = boundariesOf(c, w);
  const quarters = [0, 6, 12, 18].filter((q) => !edges.includes(q));
  const inside = quarters.find((q) => key[2 * q]);
  const outside = quarters.find((q) => !key[2 * q]);
  need(inside !== undefined && outside !== undefined, "two test times");
  const other: Condition = { ...c, fn: c.fn === "sin" ? "cos" : "sin" };
  const pool: Wrong[] = shuffle(r, [
    {
      set: atomsOf({ ...c, op: REVERSED[c.op] }, w),
      feedback: `Test a time from this choice. At $t=${timeAt(outside!)}$, ${ctx.noun} is ${ctx.amount(prose(valueAt(outside!)))}, which is not ${compare} ${amount}.`,
    },
    ...(c.level !== 0
      ? [
          {
            set: atomsOf(complementary(c), w),
            feedback: `These times come from the wrong special angle. ${SPECIAL}`,
          },
          {
            set: atomsOf({ ...c, level: -c.level }, w),
            feedback: `These times come from the angles where the ${word(c.fn)} is $${levelTex(-c.level)}$, not $${levelTex(c.level)}$. Keep the sign when you solve for the ${word(c.fn)}.`,
          },
        ]
      : []),
    {
      set: atomsOf(other, w),
      feedback: `These times come from the angles where the ${word(other.fn)} has that value. The model uses the ${word(c.fn)}.`,
    },
    {
      set: atomsOf({ ...c, op: STRICT_FLIP[c.op] }, w),
      feedback:
        ask.length === 2
          ? `At the end times ${ctx.noun} is exactly ${amount}, and “${compare}” includes that.`
          : `At the end times ${ctx.noun} is exactly ${amount}, which is not ${compare} ${amount}.`,
    },
  ]);
  const chosen: Wrong[] = [];
  take(chosen, pool, 3, key, w);
  take(
    chosen,
    [
      {
        set: atomsOf({ ...other, op: REVERSED[c.op] }, w),
        feedback: `These times come from the angles where the ${word(other.fn)} has that value. The model uses the ${word(c.fn)}.`,
      },
    ],
    3 - chosen.length,
    key,
    w,
  );
  need(chosen.length === 3, "three wrong sets");
  const isolate =
    ctx.form === "neg-cos"
      ? `Subtract ${D} and divide by $-${A}$`
      : D === 0
        ? `Divide by ${A}`
        : `Subtract ${D} and divide by ${A}`;
  const angles = edges.map((e) => `$${angleAt(e)}$`);
  const times = edges.map((e) => `$t=${timeAt(e)}$`);
  const Noun = `${ctx.noun[0]!.toUpperCase()}${ctx.noun.slice(1)}`;
  return choiceProblem(meta, seed, r, {
    prompt: `${ctx.setting(`${ctx.name}(t)=${model}`, P)} For which times $t$ is ${ctx.noun} ${compare} ${amount}?`,
    options: [
      { label: text(key), correct: true },
      ...chosen.map((x) => ({ label: text(x.set), feedback: x.feedback })),
    ],
    hint: `First find when ${ctx.noun} is exactly ${amount}: solve $${model}=${k}$. Those times split $0\\le t\\le ${P}$ into parts. Test one time in each part.`,
    explanation: [
      `${Noun} is exactly ${amount} when $${model}=${k}$. ${isolate}: $${fnTex}=${levelTex(c.level)}$.`,
      `In one turn, from 0 to $2\\pi$, the ${word(c.fn)} is $${levelTex(c.level)}$ at the angles ${listAnd(angles)}. Set $${inner}$ equal to each angle and solve: ${listAnd(times)}.`,
      `Those times split $0\\le t\\le ${P}$ into parts. Test one time in each part. At $t=${timeAt(inside!)}$, ${ctx.noun} is ${ctx.amount(prose(valueAt(inside!)))}. At $t=${timeAt(outside!)}$, it is ${ctx.amount(prose(valueAt(outside!)))}.`,
      `So ${ctx.noun} is ${compare} ${amount} for ${text(key)}. ${
        ask.length === 2
          ? `The end times are included, because “${compare}” allows exactly ${amount}.`
          : `The end times are left out, because there ${ctx.noun} is exactly ${amount}.`
      }`,
    ],
  });
}

const axes = {
  form: defineAxis(
    "form",
    ["two-conditions", "one-condition", "in-context"] as const,
    { weights: [3, 2, 2] },
  ),
};

export const trigInequalityGenerate = defineGenerate(trigInequalityTemplates, {
  "trig-inequality-intervals": entry(axes, ({ meta, seed, r, axes }) =>
    axes.form === "in-context"
      ? contextProblem(meta, seed, r)
      : angleProblem(meta, seed, r, axes.form),
  ),
});
