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
import { graph } from "./scene/author";
import { defineAxis } from "./variation/axes";

/**
 * Direction and trend of a rate, kept apart: is the quantity going up or
 * down (the sign of its rate), and is the rate itself going up or down (the
 * way the graph bends). One type, three tasks:
 *
 * - `intervals`: from a smooth graph of a quantity over time, every interval
 *   where it is increasing or decreasing at an increasing or decreasing rate.
 * - `wave`: a sine or cosine model with a shift and one input; which of the
 *   four descriptions fits there. No graph is shown.
 * - `inflection`: from the same graphs, the time when the rate's trend
 *   changes.
 *
 * A graph is built from cubic pieces between points on grid lines. The
 * points alternate between a flat point (slope 0: a high point, a low point
 * or an end of the window) and a bend point (where the bending changes, or
 * an end of the window). Each piece has slope 0 at its flat end and second
 * derivative 0 at its bend end, so it rises or falls throughout and bends one
 * way throughout. A bend point sits on the chord between the flat points
 * beside it, which makes the slopes of its two pieces agree.
 *
 * Every prompt says that the rate is signed, because "decreasing at a
 * decreasing rate" is read two ways in everyday speech.
 */

const skillId = "pcx-rate-patterns";
export const rateTrendTemplates: readonly TemplateMetadata[] = [
  {
    id: "rate-trend-intervals",
    version: 1,
    title: "Rising or falling, and how the rate changes",
    skillId,
    gradeBand: "9–12",
    difficultyOffset: 0.3,
    requiredResponseCapability: "single-choice-v1",
    requiredFigureCapability: "scenes-v1",
    description:
      "From a smooth graph of a quantity over time, choose every interval where the quantity is increasing or decreasing at an increasing or decreasing rate, or the time when the rate changes from increasing to decreasing or back. For a sine or cosine model with a shift, choose which of the four descriptions fits at one input. The rate is the signed rate of change.",
  },
];

const round = (n: number, places = 6) =>
  Math.round(n * 10 ** places) / 10 ** places;
/** A number as text, without float noise: 91.25, 3, -1.5. */
const num = (n: number) => String(round(n, 4));
const listOf = (items: readonly string[]) =>
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
const cap = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}`;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

/** The sentence every prompt carries. */
const SIGNED =
  "Rate means the signed rate of change, so a rate that goes from $-2$ to $-5$ is decreasing.";

type Trend = "increasing" | "decreasing";
/** What the quantity does, then what its rate does. */
type Behavior = { value: Trend; rate: Trend };
const BEHAVIORS: readonly Behavior[] = [
  { value: "increasing", rate: "increasing" },
  { value: "increasing", rate: "decreasing" },
  { value: "decreasing", rate: "increasing" },
  { value: "decreasing", rate: "decreasing" },
];
const words = (b: Behavior) => `${b.value} at ${b.rate === "increasing" ? "an" : "a"} ${b.rate} rate`;
const other = (t: Trend): Trend =>
  t === "increasing" ? "decreasing" : "increasing";
const bend = (rate: Trend) =>
  rate === "increasing" ? "upward (concave up)" : "downward (concave down)";
/** What a signed rate with this behavior looks like in numbers. */
const inNumbers = (b: Behavior) =>
  b.value === "increasing"
    ? b.rate === "increasing"
      ? "each rise is larger than the one before"
      : "each rise is smaller than the one before"
    : b.rate === "increasing"
      ? "each fall is gentler than the one before, like a rate going from $-5$ to $-2$"
      : "each fall is steeper than the one before, like a rate going from $-2$ to $-5$";

/* ------------------------------------------------------------- graphs */

interface Story {
  /** "the depth of water in a reservoir, in meters," */
  quantity: string;
  /** "the depth" */
  short: string;
  /** "months after a study began" */
  time: string;
  axes: [string, string];
  /** The time window, its grid step and its label step. */
  windows: readonly (readonly [number, number, number])[];
  /** The value of one grid cell on the vertical axis. */
  steps: readonly number[];
  /** The least and greatest number of cells below the window's bottom. */
  base: readonly [number, number];
}
const STORIES: readonly Story[] = [
  {
    quantity: "the depth of water in a reservoir, in meters,",
    short: "the depth",
    time: "months after a study began",
    axes: ["t (months)", "depth (m)"],
    windows: [
      [12, 1, 2],
      [16, 1, 2],
      [36, 3, 6],
    ],
    steps: [1, 2],
    base: [0, 4],
  },
  {
    quantity: "the temperature in a greenhouse, in degrees Celsius,",
    short: "the temperature",
    time: "hours after a heater test began",
    axes: ["t (hours)", "temperature (°C)"],
    windows: [
      [24, 2, 4],
      [32, 2, 4],
      [48, 4, 8],
    ],
    steps: [1, 2],
    base: [2, 10],
  },
  {
    quantity: "the height of a drone above the ground, in meters,",
    short: "the height",
    time: "seconds after a camera started recording",
    axes: ["t (seconds)", "height (m)"],
    windows: [
      [30, 2, 6],
      [48, 3, 6],
      [60, 5, 10],
    ],
    steps: [2, 5, 10],
    base: [0, 3],
  },
  {
    quantity: "the charge in a battery, as a percent of a full charge,",
    short: "the charge",
    time: "hours after a trip began",
    axes: ["t (hours)", "charge (%)"],
    windows: [
      [12, 1, 2],
      [16, 1, 2],
      [24, 2, 4],
    ],
    steps: [10],
    base: [0, 0],
  },
  {
    quantity: "the number of fish in a lake, in hundreds,",
    short: "the number of fish",
    time: "months after a count began",
    axes: ["t (months)", "fish (hundreds)"],
    windows: [
      [12, 1, 2],
      [24, 2, 4],
      [36, 3, 6],
    ],
    steps: [1, 2, 5],
    base: [1, 6],
  },
  {
    quantity: "the price of a share of a company, in dollars,",
    short: "the price",
    time: "days after it was first sold",
    axes: ["t (days)", "price (dollars)"],
    windows: [
      [16, 1, 2],
      [30, 2, 6],
      [60, 5, 10],
    ],
    steps: [1, 2, 5],
    base: [2, 10],
  },
  {
    quantity: "the volume of water in a tank, in liters,",
    short: "the volume",
    time: "minutes after a pump started",
    axes: ["t (minutes)", "volume (L)"],
    windows: [
      [24, 2, 4],
      [30, 2, 6],
      [60, 5, 10],
    ],
    steps: [5, 10, 20],
    base: [0, 4],
  },
];

interface Piece {
  from: number;
  to: number;
  rising: boolean;
  /** The rate is increasing on the piece: the graph bends upward. */
  rateRising: boolean;
  /** c[0] + c[1]t + c[2]t² + c[3]t³ */
  c: number[];
}
interface Curve {
  story: Story;
  T: number;
  grid: [number, number];
  tick: [number, number];
  y: [number, number];
  pieces: Piece[];
  /** High and low points inside the window. */
  turns: { t: number; kind: "maximum" | "minimum" }[];
  /** Times inside the window where the rate's trend changes; `from` is the
   * trend before. */
  bends: { t: number; from: Trend }[];
}
type Span = [number, number];

/** Vertical levels are counted in grid cells above the window's bottom, 0 to
 * 10. A piece changes by at least this many cells, so its bend shows. */
const LEAST_CHANGE = 1.2;

function drawCurve(r: Random): Curve {
  const story = pick(r, STORIES);
  const [T, gx, tx] = pick(r, story.windows);
  const cells = T / gx;
  const maxFirst = r(0, 1) === 1;
  // An end of the window is flat (slope 0) or a bend point. Both ends as
  // bend points would leave one change of bending only.
  const [left, right] = pick(r, [
    ["flat", "flat"],
    ["flat", "bend"],
    ["bend", "flat"],
  ] as const);
  const count = 5 + (left === "flat" ? 1 : 0) + (right === "flat" ? 1 : 0);
  const flat = Array.from(
    { length: count },
    (_, i) => (i % 2 === 0) === (left === "flat"),
  );
  // Gaps of at least two cells, at most five.
  const gaps = Array.from({ length: count - 1 }, () => 2);
  const spare = cells - 2 * gaps.length;
  need(spare >= 0, "room for every piece");
  for (let k = 0; k < spare; k++) {
    let i = r(0, gaps.length - 1);
    for (let tries = 0; gaps[i]! >= 5 && tries < gaps.length; tries++)
      i = (i + 1) % gaps.length;
    gaps[i]! += 1;
  }
  const t = [0];
  for (const g of gaps) t.push(t.at(-1)! + g * gx);

  // Levels of the flat points: the two inside the window are the high and
  // the low point; one at an end lies on the far side of its neighbor.
  const hi = r(7, 9),
    lo = r(1, 3);
  const level: number[] = new Array(count).fill(NaN);
  const flats = flat.flatMap((f, i) => (f ? [i] : []));
  const inner = flats.filter((i) => i > 0 && i < count - 1);
  need(inner.length === 2, "one high point and one low point");
  const below = () => r(1, hi - 3),
    above = () => r(lo + 3, 9);
  level[inner[0]!] = maxFirst ? hi : lo;
  level[inner[1]!] = maxFirst ? lo : hi;
  if (flat[0]) level[0] = maxFirst ? below() : above();
  else level[0] = maxFirst ? r(1, hi - 2) : r(lo + 2, 9);
  if (flat[count - 1]) level[count - 1] = maxFirst ? above() : below();
  else level[count - 1] = maxFirst ? r(lo + 2, 9) : r(1, hi - 2);
  // A bend point between two flat points lies on their chord.
  for (let i = 1; i < count - 1; i++)
    if (!flat[i]) {
      const [a, b] = [i - 1, i + 1];
      level[i] =
        level[a]! +
        ((level[b]! - level[a]!) * (t[i]! - t[a]!)) / (t[b]! - t[a]!);
    }
  for (let i = 0; i + 1 < count; i++)
    need(
      Math.abs(level[i + 1]! - level[i]!) >= LEAST_CHANGE,
      "a piece that visibly bends",
    );

  const step = pick(r, story.steps);
  const bottom = r(story.base[0], story.base[1]) * step;
  const value = level.map((l) => bottom + l * step);
  const pieces: Piece[] = [];
  for (let i = 0; i + 1 < count; i++) {
    // From the flat end E: y = yE + a s² + b s³ with s = t − tE, and the
    // second derivative 0 at the bend end.
    const [e, b] = flat[i] ? [i, i + 1] : [i + 1, i];
    const h = t[b]! - t[e]!,
      d = value[b]! - value[e]!;
    const a2 = (3 * d) / (2 * h * h),
      a3 = -d / (2 * h * h * h),
      tE = t[e]!;
    pieces.push({
      from: t[i]!,
      to: t[i + 1]!,
      rising: value[i + 1]! > value[i]!,
      rateRising: d > 0,
      c: [
        value[e]! + a2 * tE * tE - a3 * tE * tE * tE,
        -2 * a2 * tE + 3 * a3 * tE * tE,
        a2 - 3 * a3 * tE,
        a3,
      ].map((v) => Number(v.toPrecision(12))),
    });
  }
  const turns: Curve["turns"] = [];
  const bends: Curve["bends"] = [];
  for (let i = 1; i < count - 1; i++)
    if (flat[i])
      turns.push({
        t: t[i]!,
        kind: value[i]! > value[i - 1]! ? "maximum" : "minimum",
      });
    else
      bends.push({
        t: t[i]!,
        from: pieces[i - 1]!.rateRising ? "increasing" : "decreasing",
      });
  return {
    story,
    T,
    grid: [gx, step],
    tick: [tx, 2 * step],
    y: [bottom, bottom + 10 * step],
    pieces,
    turns,
    bends,
  };
}

function curveFigure(c: Curve): SemanticFigure {
  let g = graph({
    x: [0, c.T],
    y: c.y,
    grid: c.grid,
    tick: c.tick,
    labels: "auto",
    axisNames: c.story.axes,
    frame: true,
  }).id("g");
  for (const p of c.pieces)
    g = g.curve(
      { f: "poly", c: p.c },
      { domain: [p.from, p.to], ends: ["none", "none"], color: "accent" },
    );
  return {
    kind: "scene",
    scene: g.scene({
      title: `Graph of ${c.story.short} against time: a smooth curve that rises and falls`,
    }),
  };
}

/** The pieces that pass the test, with neighbors joined into one span. */
function spans(c: Curve, test: (p: Piece) => boolean): Span[] {
  const out: Span[] = [];
  for (const p of c.pieces) {
    if (!test(p)) continue;
    const last = out.at(-1);
    if (last && last[1] === p.from) last[1] = p.to;
    else out.push([p.from, p.to]);
  }
  return out;
}
const spanText = (list: readonly Span[]) =>
  listOf(list.map(([a, b]) => `$${a}<t<${b}$`));
const matches = (p: Piece, b: Behavior) =>
  p.rising === (b.value === "increasing") &&
  p.rateRising === (b.rate === "increasing");

const setting = (c: Curve) =>
  `The graph shows ${c.story.quantity} for $0\\le t\\le ${c.T}$, where $t$ is the time in ${c.story.time}. ${SIGNED}`;

type Opt = { label: string; correct?: true; feedback?: string };
function choiceProblem(
  meta: TemplateMetadata,
  seed: string,
  built: {
    prompt: string;
    options: Opt[];
    hint: string;
    explanation: string[];
    figure?: SemanticFigure;
  },
): GeneratedProblem {
  const { options } = built;
  need(
    options.length === 4 &&
      options.filter((o) => o.correct).length === 1 &&
      new Set(options.map((o) => o.label)).size === 4,
    "four distinct options",
  );
  let answer = "";
  const choiceFeedback: Record<string, string> = {};
  const shown = options.map((o, i) => {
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
        options: shown,
      },
      ...(built.figure ? { figure: built.figure } : {}),
    },
    answer,
    hint: built.hint,
    explanation: built.explanation,
    choiceFeedback,
  };
}

/* ------------------------------------ 1. every interval, from a graph */

function intervalsProblem(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
): GeneratedProblem {
  const c = drawCurve(r);
  const ask = pick(r, BEHAVIORS);
  const { short } = c.story;
  const key = spans(c, (p) => matches(p, ask));
  const sameValue = spans(c, (p) => p.rising === (ask.value === "increasing"));
  const sameRate = spans(
    c,
    (p) => p.rateRising === (ask.rate === "increasing"),
  );
  const otherBend: Behavior = { value: ask.value, rate: other(ask.rate) };
  const wrongBend = spans(c, (p) => matches(p, otherBend));
  const otherWay = spans(c, (p) =>
    matches(p, { value: other(ask.value), rate: ask.rate }),
  );
  need(
    [key, wrongBend, otherWay].every((s) => s.length > 0),
    "every behavior on the graph",
  );
  const rises = spans(c, (p) => p.rising),
    falls = spans(c, (p) => !p.rising),
    up = spans(c, (p) => p.rateRising),
    down = spans(c, (p) => !p.rateRising);
  const signedNote =
    ask.value === "decreasing"
      ? ` There the slopes are negative, and ${inNumbers(ask)}.`
      : "";
  return choiceProblem(meta, seed, {
    prompt: `${setting(c)} On which intervals is ${short} ${words(ask)}?`,
    options: shuffle(r, [
      { label: spanText(key), correct: true as const },
      {
        label: spanText(sameValue),
        feedback: `${cap(short)} is ${ask.value} on all of these. Its rate is ${ask.rate} only where the graph bends ${bend(ask.rate)}. On ${spanText(wrongBend)} the graph bends the other way, so the rate is ${other(ask.rate)}.`,
      },
      {
        label: spanText(sameRate),
        feedback: `The rate is ${ask.rate} on all of these, because the graph bends ${bend(ask.rate)}. But on ${spanText(otherWay)} ${short} is ${other(ask.value)}, not ${ask.value}.`,
      },
      {
        label: spanText(wrongBend),
        feedback: `${cap(short)} is ${ask.value} here, but the graph bends ${bend(otherBend.rate)}: the signed rate is ${otherBend.rate}. In numbers, ${inNumbers(otherBend)}.`,
      },
    ]),
    figure: curveFigure(c),
    hint: `Read the graph from $t=0$ to $t=${c.T}$ in two passes. First mark where it goes ${ask.value === "increasing" ? "up" : "down"} as $t$ increases. Then, on those parts only, look at how the slope changes: is the graph bending upward or bending downward?`,
    explanation: [
      `${cap(short)} is increasing where the graph rises as $t$ increases: on ${spanText(rises)}. It is decreasing on ${spanText(falls)}.`,
      `The rate is the slope of the graph. The slope is increasing where the graph bends upward (concave up): on ${spanText(up)}. It is decreasing where the graph bends downward (concave down): on ${spanText(down)}.`,
      `${cap(short)} is ${ask.value} and the rate is ${ask.rate} on ${spanText(key)}.${signedNote}`,
    ],
  });
}

/* ------------------------------------------- 3. where the trend changes */

function inflectionProblem(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
): GeneratedProblem {
  const c = drawCurve(r);
  const { short } = c.story;
  // Ask for a change that happens once on this graph.
  const once = c.bends.filter(
    (b) => c.bends.filter((x) => x.from === b.from).length === 1,
  );
  need(once.length > 0, "a change that happens once");
  const asked = pick(r, once);
  const others = c.bends.filter((b) => b.from !== asked.from);
  need(others.length > 0 && c.turns.length === 2, "three other marked times");
  const reverse = pick(r, others);
  const at = (t: number) => `$t=${t}$`;
  const options: (Opt & { t: number })[] = [
    { t: asked.t, label: at(asked.t), correct: true },
    {
      t: reverse.t,
      label: at(reverse.t),
      feedback: `At ${at(reverse.t)} the graph changes from bending ${bend(reverse.from)} to bending ${bend(other(reverse.from))}. So the rate changes from ${reverse.from} to ${other(reverse.from)}: the opposite change.`,
    },
    ...c.turns.map((z) => {
      const before = z.kind === "maximum" ? "increasing" : "decreasing";
      const rate = z.kind === "maximum" ? "decreasing" : "increasing";
      return {
        t: z.t,
        label: at(z.t),
        feedback: `At ${at(z.t)} ${short} itself changes from ${before} to ${other(before)}: that is its ${z.kind}. The graph bends ${bend(rate)} on both sides of it, so the rate is ${rate} before and after.`,
      };
    }),
  ];
  options.sort((a, b) => a.t - b.t);
  const up = spans(c, (p) => p.rateRising),
    down = spans(c, (p) => !p.rateRising);
  const turn = c.turns.find((z) => z.kind === "maximum")!;
  return choiceProblem(meta, seed, {
    prompt: `${setting(c)} At what time does the rate of change of ${short} change from ${asked.from} to ${other(asked.from)}?`,
    options: options.map(({ label, correct, feedback }) =>
      correct ? { label, correct } : { label, feedback },
    ),
    figure: curveFigure(c),
    hint: `The rate is the slope of the graph. Follow the graph from $t=0$ to $t=${c.T}$ and watch how it bends, not how high it is. Where does it stop bending ${asked.from === "increasing" ? "upward" : "downward"} and start bending the other way?`,
    explanation: [
      "The rate is the slope of the graph. The slope is increasing while the graph bends upward (concave up) and decreasing while it bends downward (concave down).",
      `The graph bends upward on ${spanText(up)} and downward on ${spanText(down)}.`,
      `At ${at(asked.t)} the bending changes from ${bend(asked.from)} to ${bend(other(asked.from))}. So the rate changes from ${asked.from} to ${other(asked.from)} there.`,
      `A high or low point is a different event. At ${at(turn.t)} ${short} stops increasing and starts decreasing, but the graph bends downward on both sides, so the rate keeps decreasing through that point.`,
    ],
  });
}

/* ------------------------------------------------ 2. a wave at an input */

interface Wave {
  letter: string;
  /** "The temperature in a greenhouse, in degrees Celsius," */
  quantity: string;
  units: string;
  unit: string;
  since: string;
  period: number;
  amplitude: (r: Random) => number;
  midline: (r: Random, amplitude: number) => number;
  /** The least and greatest shift. */
  shift: readonly [number, number];
}
const WAVES: readonly Wave[] = [
  {
    letter: "T",
    quantity: "The temperature in a greenhouse, in degrees Celsius,",
    units: "hours",
    unit: "hour",
    since: "after midnight",
    period: 24,
    amplitude: (r) => r(3, 9),
    midline: (r) => r(18, 26),
    shift: [1, 23],
  },
  {
    letter: "d",
    quantity: "The depth of water at a dock, in meters,",
    units: "hours",
    unit: "hour",
    since: "after noon",
    period: 12,
    amplitude: (r) => 0.5 * r(2, 6),
    midline: (r) => r(4, 9),
    shift: [1, 11],
  },
  {
    letter: "h",
    quantity: "The height of a seat on a turning wheel, in meters,",
    units: "seconds",
    unit: "second",
    since: "after a ride starts",
    period: 60,
    amplitude: (r) => r(8, 20),
    midline: (r, a) => a + r(2, 5),
    shift: [1, 59],
  },
  {
    letter: "L",
    quantity: "The number of hours of daylight in a town",
    units: "days",
    unit: "day",
    since: "after the start of a year",
    period: 365,
    amplitude: (r) => 0.5 * r(3, 9),
    midline: () => 12,
    shift: [40, 330],
  },
  {
    letter: "E",
    quantity: "The electric power a town uses, in megawatts,",
    units: "hours",
    unit: "hour",
    since: "after midnight",
    period: 24,
    amplitude: (r) => r(8, 25),
    midline: (r) => r(40, 90),
    shift: [1, 23],
  },
  {
    letter: "M",
    quantity:
      "The average daily high temperature in a city, in degrees Celsius,",
    units: "months",
    unit: "month",
    since: "after the start of a year",
    period: 12,
    amplitude: (r) => r(6, 14),
    midline: (r) => r(8, 20),
    shift: [1, 11],
  },
];

/** n/d times pi as TeX: \frac{\pi}{12}, -\frac{2\pi}{3}, 2\pi. */
function piTimes(n: number, d: number): string {
  if (n === 0) return "0";
  const g = gcd(n, d);
  const p = Math.abs(n) / g,
    q = d / g;
  const top = p === 1 ? "\\pi" : `${p}\\pi`;
  return `${n < 0 ? "-" : ""}${q === 1 ? top : `\\frac{${top}}{${q}}`}`;
}

type Event = "maximum" | "minimum" | "up" | "down";
/** The events a quarter cycle apart, starting where the angle is 0. */
const EVENTS: Record<"cos" | "sin", readonly Event[]> = {
  cos: ["maximum", "down", "minimum", "up"],
  sin: ["up", "maximum", "down", "minimum"],
};

function waveProblem(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
): GeneratedProblem {
  const w = pick(r, WAVES);
  const form = pick(r, ["cos", "sin"] as const);
  const P = w.period;
  const A = w.amplitude(r);
  const D = w.midline(r, A);
  const h = r(w.shift[0], w.shift[1]);
  // The input is at least a twelfth of a period from every maximum,
  // minimum and midline crossing.
  const offsets = Array.from({ length: P - 1 }, (_, i) => i + 1).filter(
    (o) => {
      const part = ((4 * o) / P) % 1;
      return part >= 1 / 3 - 1e-9 && part <= 2 / 3 + 1e-9;
    },
  );
  const t = (h + pick(r, offsets)) % P;
  need(t >= 1, "an input after the start");
  const k = Math.floor((4 * (t - h)) / P);
  const ts = h + (k * P) / 4,
    te = ts + P / 4;
  need(ts >= 0 && te <= P, "a quarter cycle inside the first period");
  const events = EVENTS[form];
  const first = events[((k % 4) + 4) % 4]!,
    second = events[(((k + 1) % 4) + 4) % 4]!;
  const rising = second === "maximum" || first === "minimum";
  const above = first === "maximum" || second === "maximum";
  const truth: Behavior = {
    value: rising ? "increasing" : "decreasing",
    rate: above ? "decreasing" : "increasing",
  };
  const f = (x: number) =>
    A * (form === "cos" ? Math.cos : Math.sin)(((2 * Math.PI) / P) * (x - h)) +
    D;
  const hiText = num(D + A),
    loText = num(D - A);
  const name = `$${w.letter}$`;
  const b = piTimes(2, P);
  const model = `${w.letter}(t)=${num(A)}\\${form}\\left(${b}(t-${h})\\right)+${num(D)}`;
  const happens = (e: Event) =>
    e === "maximum"
      ? `has its maximum, ${hiText},`
      : e === "minimum"
        ? `has its minimum, ${loText},`
        : `crosses its midline, ${num(D)}, on the way ${e}`;
  const short = (e: Event) =>
    e === "maximum" || e === "minimum" ? `its ${e}` : "its midline";
  // A check with three values a twelfth of a period apart.
  const gap = Math.floor(P / 12);
  const v = [t - gap, t, t + gap].map((x) => round(f(x), 2));
  const d1 = round(v[1]! - v[0]!, 2),
    d2 = round(v[2]! - v[1]!, 2);
  need(
    (rising ? d1 > 0 && d2 > 0 : d1 < 0 && d2 < 0) &&
      (truth.rate === "increasing" ? d2 - d1 >= 0.02 : d1 - d2 >= 0.02),
    "a check that shows the trend",
  );
  const changes = rising
    ? `positive and getting ${truth.rate === "increasing" ? "larger" : "smaller"}`
    : `negative and getting ${truth.rate === "increasing" ? "closer to 0, so the signed rate is increasing" : "more negative, so the signed rate is decreasing"}`;
  const direction = `From $t=${num(ts)}$ to $t=${num(te)}$ the model goes from ${short(first)} to ${short(second)}, so at $t=${t}$ it is ${truth.value}.`;
  const trend = `At $t=${t}$ the model is ${above ? "above" : "below"} its midline, ${num(D)}, where a wave bends ${above ? "downward" : "upward"}. The signed rate is ${truth.rate}: ${inNumbers(truth)}.`;
  return choiceProblem(meta, seed, {
    prompt: `${w.quantity} $t$ ${w.units} ${w.since} is modeled by $${model}$, with the angle in radians. ${SIGNED} Which describes ${name} at $t=${t}$?`,
    options: BEHAVIORS.map((o) =>
      o.value === truth.value && o.rate === truth.rate
        ? { label: cap(words(o)), correct: true as const }
        : {
            label: cap(words(o)),
            feedback: [
              ...(o.value === truth.value ? [] : [direction]),
              ...(o.rate === truth.rate ? [] : [trend]),
            ].join(" "),
          },
    ),
    hint: `Find where $t=${t}$ sits in the cycle. ${form === "cos" ? "The cosine is greatest" : "The sine is 0 and rising"} when the angle $${b}(t-${h})$ is 0, at $t=${h}$. Maximums, midline crossings and minimums follow a quarter cycle apart, every ${num(P / 4)} ${w.units}. Which two of them is $t=${t}$ between?`,
    explanation: [
      `At $t=${t}$ the angle is $${b}(${t}-${h})=${piTimes(2 * (t - h), P)}$.`,
      `A full cycle takes ${P} ${w.units}, so a quarter cycle takes ${num(P / 4)}. ${form === "cos" ? `The cosine is greatest when its angle is 0, so ${name} has a maximum at $t=${h}$.` : `The sine is 0 and rising when its angle is 0, so ${name} crosses its midline on the way up at $t=${h}$.`}`,
      `Step by quarter cycles from $t=${h}$: ${name} ${happens(first)} at $t=${num(ts)}$ and ${happens(second)} at $t=${num(te)}$. The input $t=${t}$ lies between them.`,
      `Between those two times the model is ${rising ? "rising" : "falling"} and stays ${above ? "above" : "below"} its midline. A wave ${above ? "above its midline bends downward, so its signed rate is decreasing" : "below its midline bends upward, so its signed rate is increasing"}.`,
      `Check with values ${gap} ${gap === 1 ? w.unit : w.units} apart: $${w.letter}(${t - gap})\\approx${v[0]!.toFixed(2)}$, $${w.letter}(${t})\\approx${v[1]!.toFixed(2)}$ and $${w.letter}(${t + gap})\\approx${v[2]!.toFixed(2)}$. The changes are about $${d1.toFixed(2)}$ and then $${d2.toFixed(2)}$: ${changes}.`,
      `So at $t=${t}$, ${name} is ${words(truth)}.`,
    ],
  });
}

const axes = {
  task: defineAxis("task", ["intervals", "wave", "inflection"] as const, {
    weights: [5, 4, 3],
  }),
};

export const rateTrendGenerate = defineGenerate(rateTrendTemplates, {
  "rate-trend-intervals": entry(axes, ({ meta, seed, r, axes: chosen }) =>
    chosen.task === "intervals"
      ? intervalsProblem(meta, seed, r)
      : chosen.task === "wave"
        ? waveProblem(meta, seed, r)
        : inflectionProblem(meta, seed, r),
  ),
});
