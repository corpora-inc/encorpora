import { createHash } from "node:crypto";
import type {
  GeneratedProblem,
  SemanticFigure,
  TemplateMetadata,
} from "./contracts";
import { need, pick, type Random } from "./multi-part-support";
import { f as fn, graph } from "./scene/author";
import type { Fn } from "./scene/spec";
import { defineAxis } from "./variation/axes";

/**
 * The calculator types of the function-concepts family: a rule with decimal
 * or several-digit constants whose equation is solved with a graph, to the
 * nearest thousandth.
 *
 * A typed decimal is graded as one exact value, while a learner may round or
 * cut off the calculator's digits. So every value a learner enters is drawn
 * with its fourth decimal from 0 to 4 (rounding and cutting off agree) and a
 * thousandths digit other than 0.
 */

/* ------------------------------------------------------------ decimals */

/** t × 1000 as its whole part and the part after the third decimal. */
const split = (t: number) => {
  const s = Math.abs(t) * 1000;
  const whole = Math.floor(s);
  return { whole, rest: s - whole };
};
/** Rounding and cutting off after three decimals give the same number, with
 * room to spare, and the third decimal is not 0. */
export const cleanThousandth = (t: number) => {
  const { whole, rest } = split(t);
  return rest >= 0.03 && rest <= 0.47 && whole % 10 !== 0;
};
/** The value to three decimals, as typed: 0.724, -1.909. */
export const thousandth = (t: number) => {
  const text = (split(t).whole / 1000).toFixed(3);
  return t < 0 ? `-${text}` : text;
};

/** The input where a rule that only rises (dir 1) or only falls (dir −1) on
 * [lo, hi] takes the value `level`. */
function crossing(
  f: (t: number) => number,
  lo: number,
  hi: number,
  level: number,
  dir: 1 | -1,
) {
  let a = lo,
    b = hi;
  for (let i = 0; i < 70; i++) {
    const mid = (a + b) / 2;
    if ((f(mid) - level) * dir < 0) a = mid;
    else b = mid;
  }
  return (a + b) / 2;
}

/* -------------------------------------------------------------- rules */

/** A polynomial as TeX in the variable v: 0.02t^3-0.3t^2+1.8t+25. The
 * coefficients run from the highest power down. */
export function polyTex(descending: readonly number[], v: string): string {
  const n = descending.length - 1;
  let out = "";
  descending.forEach((c, i) => {
    if (c === 0) return;
    const power = n - i;
    const size = Math.abs(c);
    const body =
      power === 0
        ? String(size)
        : `${size === 1 ? "" : size}${v}${power === 1 ? "" : `^${power}`}`;
    out += `${c < 0 ? "-" : out ? "+" : ""}${body}`;
  });
  return out || "0";
}
const horner = (descending: readonly number[], t: number) =>
  descending.reduce((acc, c) => acc * t + c, 0);
const hundredths = (n: number) => Math.round(n) / 100;

/** A rule of one variable: a polynomial, or a quotient of two. */
export interface Rule {
  num: number[];
  /** Absent for a polynomial. */
  den?: number[];
}
export const ruleValue = (rule: Rule, t: number) =>
  rule.den ? horner(rule.num, t) / horner(rule.den, t) : horner(rule.num, t);
export const ruleTex = (rule: Rule, v: string) =>
  rule.den
    ? `\\frac{${polyTex(rule.num, v)}}{${polyTex(rule.den, v)}}`
    : polyTex(rule.num, v);
const ruleFn = (rule: Rule): Fn =>
  rule.den ? fn.rational(rule.num, rule.den) : fn.poly(...rule.num);

function niceStep(raw: number) {
  for (const s of [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100])
    if (s >= raw) return s;
  return 100;
}
const tidy = (n: number) => Math.round(n * 1e6) / 1e6;
/** A number in prose: a true minus sign. */
const val = (n: number) => (n < 0 ? `−${tidy(-n)}` : String(tidy(n)));

const problemId = (meta: TemplateMetadata, seed: string) =>
  createHash("sha256")
    .update(JSON.stringify([meta.id, meta.reprintsFrom ?? meta.version, seed]))
    .digest("hex");

/* ---------------------------------- 2. how long between two outputs */

type Trend = "rise" | "fall";
interface Story {
  fnName: string;
  /** "The depth of water in a tank, in feet, $t$ hours after …". */
  quantity: (trend: Trend) => string;
  noun: string;
  /** "4 feet". */
  amount: (v: number) => string;
  timeUnit: string;
  axes: [string, string];
}
const STORIES = {
  tank: {
    fnName: "d",
    quantity: (trend) =>
      `The depth of water in a tank, in feet, $t$ hours after ${trend === "rise" ? "a pump starts to fill it" : "a drain is opened"}`,
    noun: "depth",
    amount: (v) => `${val(v)} feet`,
    timeUnit: "hours",
    axes: ["t (hours)", "depth (ft)"],
  },
  greenhouse: {
    fnName: "T",
    quantity: (trend) =>
      `The temperature in a greenhouse, in degrees Celsius, $t$ hours after its heater is switched ${trend === "rise" ? "on" : "off"}`,
    noun: "temperature",
    amount: (v) => `${val(v)} °C`,
    timeUnit: "hours",
    axes: ["t (hours)", "temperature (°C)"],
  },
  dose: {
    fnName: "C",
    quantity: () =>
      "The concentration of a medicine in the blood, in milligrams per liter, $t$ hours after a dose",
    noun: "concentration",
    amount: (v) => `${val(v)} milligrams per liter`,
    timeUnit: "hours",
    axes: ["t (hours)", "concentration (mg/L)"],
  },
} satisfies Record<string, Story>;

export interface DurationModel {
  story: keyof typeof STORIES;
  rule: Rule;
  trend: Trend;
  /** The stated interval. */
  lo: number;
  hi: number;
  /** The two output values, in the order the output reaches them. */
  from: number;
  to: number;
  /** The inputs where the model takes them. */
  t1: number;
  t2: number;
}

export const durationAxes = {
  model: defineAxis("model", [
    "rational-rise",
    "rational-fall",
    "cubic-rise",
    "cubic-fall",
  ] as const),
};
type DurationKind = (typeof durationAxes.model.values)[number];

function drawDurationRule(
  r: Random,
  kind: DurationKind,
): Pick<DurationModel, "story" | "rule" | "trend" | "lo" | "hi"> {
  if (kind === "rational-rise") {
    // (a t³ + b t + c) / (t² + d): a cubic over a quadratic with no zero below.
    const rule = {
      num: [r(1, 3), 0, r(1, 9), r(10, 60)],
      den: [1, 0, r(4, 20)],
    };
    return {
      story: pick(r, ["tank", "greenhouse"] as const),
      rule,
      trend: "rise",
      lo: 0,
      hi: r(6, 12),
    };
  }
  if (kind === "rational-fall") {
    // (a t + b) / (t² + c) falls after its one peak.
    const a = r(20, 90),
      b = r(0, 30),
      c = r(4, 25);
    const peak = (-b + Math.sqrt(b * b + a * a * c)) / a;
    const lo = Math.ceil(peak) + r(0, 1);
    return {
      story: "dose",
      rule: { num: [a, b], den: [1, 0, c] },
      trend: "fall",
      lo,
      hi: lo + r(6, 10),
    };
  }
  // a(t − p)³ + q t + s has slope 3a(t − p)² + q > 0. In hundredths:
  const a = pick(r, [1, 2, 5]),
    p = r(3, 6),
    q = r(2, 15) * 10;
  const rising = [
    hundredths(a),
    -hundredths(3 * a * p),
    hundredths(3 * a * p * p + q),
  ];
  const hi = p + r(3, 6);
  if (kind === "cubic-rise")
    return {
      story: pick(r, ["tank", "greenhouse"] as const),
      rule: { num: [...rising, r(2, 20)] },
      trend: "rise",
      lo: 0,
      hi,
    };
  const top = Math.ceil(horner([...rising, 0], hi)) + r(2, 10);
  return {
    story: pick(r, ["tank", "greenhouse"] as const),
    rule: { num: [...rising.map((c) => -c), top] },
    trend: "fall",
    lo: 0,
    hi,
  };
}

function drawDuration(r: Random, kind: DurationKind): DurationModel {
  const base = drawDurationRule(r, kind);
  const { rule, lo, hi } = base;
  const dir = base.trend === "rise" ? 1 : -1;
  const f = (t: number) => ruleValue(rule, t);
  // The model only rises or only falls on the whole interval.
  let before = f(lo);
  for (let k = 1; k <= 2000; k++) {
    const now = f(lo + ((hi - lo) * k) / 2000);
    need((now - before) * dir > 0, "a model with one trend on the interval");
    before = now;
  }
  const [low, high] = dir > 0 ? [f(lo), f(hi)] : [f(hi), f(lo)];
  need(low > 0 && high - low >= 2, "positive values over a clear range");
  // Round levels inside the range whose crossing times are safe to round.
  const step = niceStep((high - low) / 12);
  const levels: { level: number; t: number }[] = [];
  const margin = 0.06 * (high - low);
  for (
    let level = Math.ceil((low + margin) / step) * step;
    level <= high - margin;
    level = tidy(level + step)
  ) {
    const t = crossing(f, lo, hi, level, dir);
    if (cleanThousandth(t) && t - lo > 0.2 && hi - t > 0.2)
      levels.push({ level: tidy(level), t });
  }
  const pairs: [number, number][] = [];
  for (let i = 0; i < levels.length; i++)
    for (let j = 0; j < levels.length; j++) {
      const gap = levels[j]!.t - levels[i]!.t;
      if (gap >= 0.3 && cleanThousandth(gap)) pairs.push([i, j]);
    }
  need(pairs.length > 0, "two values with safe times");
  const [i, j] = pick(r, pairs);
  const m: DurationModel = {
    ...base,
    from: levels[i]!.level,
    to: levels[j]!.level,
    t1: levels[i]!.t,
    t2: levels[j]!.t,
  };
  // Subtracting the rounded times gives the same answer as rounding last.
  need(
    Math.round(Number(thousandth(m.t2)) * 1000) -
      Math.round(Number(thousandth(m.t1)) * 1000) ===
      Math.round(Number(thousandth(m.t2 - m.t1)) * 1000),
    "rounded times that subtract to the answer",
  );
  return m;
}

function durationFigure(m: DurationModel): SemanticFigure {
  const story: Story = STORIES[m.story];
  const f = (t: number) => ruleValue(m.rule, t);
  const [low, high] = [Math.min(f(m.lo), f(m.hi)), Math.max(f(m.lo), f(m.hi))];
  const ys = niceStep((high - low) / 6);
  const ylo = Math.max(0, Math.floor((low - 0.1 * (high - low)) / ys) * ys);
  const yhi = Math.ceil((high + 0.1 * (high - low)) / ys) * ys;
  const xs = niceStep((m.hi - m.lo) / 12);
  const g = graph({
    x: [m.lo, m.hi],
    y: [tidy(ylo), tidy(yhi)],
    grid: [xs, ys],
    tick: [2 * xs, 2 * ys],
    labels: "auto",
    axisNames: story.axes,
    frame: true,
  })
    .id("g")
    .curve(ruleFn(m.rule), {
      domain: [m.lo, m.hi],
      ends: ["closed", "closed"],
      color: "accent",
    });
  return {
    kind: "scene",
    scene: g.scene({
      title: `Graph of the ${story.noun} model on its interval`,
    }),
  };
}

export function durationProblem(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
  kind: DurationKind,
): GeneratedProblem {
  const m = drawDuration(r, kind);
  const story: Story = STORIES[m.story];
  const name = `${story.fnName}(t)`;
  const verb = m.trend === "rise" ? "rise" : "fall";
  const [a, b, d] = [
    thousandth(m.t1),
    thousandth(m.t2),
    thousandth(m.t2 - m.t1),
  ];
  const lines = `$y=${tidy(m.from)}$ and $y=${tidy(m.to)}$`;
  return {
    public: {
      id: problemId(meta, seed),
      templateId: meta.id,
      templateVersion: meta.version,
      seed,
      prompt: `${story.quantity(m.trend)} is modeled by $${name}=${ruleTex(m.rule, "t")}$ for $${m.lo}\\le t\\le ${m.hi}$. On this interval the ${story.noun} only ${verb}s. How many ${story.timeUnit} does the ${story.noun} take to ${verb} from ${story.amount(m.from)} to ${story.amount(m.to)}? Use a graphing calculator and keep its full values until the last step. Round your answer to the nearest thousandth.`,
      skillId: meta.skillId,
      response: {
        kind: "number",
        label: `Time in ${story.timeUnit}, to the nearest thousandth`,
      },
      figure: durationFigure(m),
    },
    answer: d,
    hint: `Graph $y=${name}$ on your calculator together with the horizontal lines ${lines}. Find the time where the graph meets each line. The question asks for the time between those two crossings.`,
    explanation: [
      `Graph $y=${name}$ for $${m.lo}\\le t\\le ${m.hi}$ with the lines ${lines}. The ${story.noun} only ${verb}s there, so the graph meets each line once.`,
      `Use the calculator's intersection tool. The ${story.noun} is ${story.amount(m.from)} at $t\\approx ${a}$ and ${story.amount(m.to)} at $t\\approx ${b}$.`,
      `Subtract the earlier time from the later one: $${b}-${a}=${d}$.`,
      `The ${story.noun} takes about ${d} ${story.timeUnit} to ${verb} from ${story.amount(m.from)} to ${story.amount(m.to)}. Neither crossing time alone is the answer: the question asks for the time between them.`,
    ],
  };
}
