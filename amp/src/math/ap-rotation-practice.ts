import { createHash } from "node:crypto";
import type {
  GeneratedProblem,
  SemanticFigure,
  TemplateMetadata,
} from "./contracts";
import {
  defineGenerate,
  entry,
  multiPartCapability,
  multiPartProblem,
  need,
  pick,
  type Random,
} from "./multi-part-support";
import { scene as sceneOf } from "./scene/author";
import type { Element } from "./scene/spec";
import { stepsWork, type WorkStep } from "./structured-work-kit";
import { piTex } from "./unit-circle-extension-kit";
import { defineAxis } from "./variation/axes";

/**
 * A point that goes round a circle at a constant rate, or moves up and down
 * on a string or a spring, read as a wave. Three types share one model (a
 * middle height, a distance from it, the time of one cycle, and one event
 * with its time):
 *
 * - `wave-arc-behavior` (multi-part choice): between two neighboring marked
 *   points, the sign of the height, its direction, the bend of the graph and
 *   what its rate of change is doing.
 * - `wave-five-points` (shown work): the coordinates of five marked points a
 *   quarter cycle apart.
 * - `wave-constants` (shown work on a printed formula): a, b, c and d in
 *   h(t) = a sin(b(t + c)) + d.
 *
 * Times are exact fractions. The figure is a wave with no axes and no scale,
 * so every number comes from the story.
 */

const band = "9–12" as const;
const skillId = "pcx-periodic-motion";
const scenes = { requiredFigureCapability: "scenes-v1" as const };
export const apRotationTemplates: readonly TemplateMetadata[] = [
  {
    id: "wave-arc-behavior",
    version: 1,
    title: "Sign, direction and bend of a wave between two points",
    skillId,
    gradeBand: band,
    difficultyOffset: 0.4,
    ...multiPartCapability,
    ...scenes,
    description:
      "For a turning or vibrating point whose height is graphed as a wave without a scale, choose on the interval between two neighboring marked points whether the height is positive or negative and increasing or decreasing, whether the graph is concave up or down, and whether the rate of change is increasing or decreasing.",
  },
  {
    id: "wave-five-points",
    version: 1,
    title: "Coordinates of five points on a wave",
    skillId,
    gradeBand: band,
    difficultyOffset: 0.5,
    requiredResponseCapability: "structured-work-v1",
    ...scenes,
    description:
      "From a story of a turning or vibrating point (its middle height, its distance from the middle, how fast it cycles and where it starts), enter the time and height of five marked points of its wave: a maximum or minimum and the next four quarter-cycle points.",
  },
  {
    id: "wave-constants",
    version: 1,
    title: "The four constants of a sine model",
    skillId,
    gradeBand: band,
    difficultyOffset: 0.7,
    requiredResponseCapability: "structured-work-v1",
    description:
      "From a story of a turning or vibrating point, enter the constants of its height written as a sine function with an amplitude, a multiple of pi in front of the time, a shift added to the time and a midline, with the sign of the amplitude and the least shift stated.",
  },
];

/* ------------------------------------------------------ exact fractions */

type Q = readonly [n: number, d: number];
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
const q = (n: number, d = 1): Q => {
  const s = d < 0 ? -1 : 1;
  const g = gcd(n, d) || 1;
  return [(s * n) / g, (s * d) / g];
};
const add = (x: Q, y: Q) => q(x[0] * y[1] + y[0] * x[1], x[1] * y[1]);
const sub = (x: Q, y: Q) => add(x, q(-y[0], y[1]));
const times = (x: Q, k: number, over = 1) => q(x[0] * k, x[1] * over);
const less = (x: Q, y: Q) => x[0] * y[1] < y[0] * x[1];
const isZero = (x: Q) => x[0] === 0;
/** x reduced into 0 ≤ x < period. */
function within(x: Q, period: Q): Q {
  let out = x;
  while (out[0] < 0) out = add(out, period);
  while (!less(out, period)) out = sub(out, period);
  return out;
}
/** The key's text: "5/12", "19", "-4". */
const keyText = (x: Q) => (x[1] === 1 ? String(x[0]) : `${x[0]}/${x[1]}`);
/** TeX: a short decimal for halves, quarters, fifths and tenths, a fraction
 * otherwise. */
const tex = (x: Q) =>
  x[1] === 1
    ? String(x[0])
    : [2, 4, 5, 10].includes(x[1])
      ? String(x[0] / x[1])
      : `${x[0] < 0 ? "-" : ""}\\frac{${Math.abs(x[0])}}{${x[1]}}`;
/** In a sentence: a bare number, or a typeset fraction. */
const say = (x: Q) =>
  x[1] === 1 || [2, 4, 5, 10].includes(x[1]) ? tex(x) : `$${tex(x)}$`;

/* ------------------------------------------------------------- stories */

type Midline = "zero" | "above" | "below";
interface Story {
  id: string;
  midline: Midline;
  /** What moves: "the tip". */
  thing: string;
  /** "turn" for a rotation, "cycle" for a vibration. */
  cycle: "turn" | "cycle";
  /** Sentences that give the distance from the middle and the middle height. */
  describe: (a: number, d: number) => string;
  /** "the height of the tip above the desk, in inches". */
  height: string;
  unit: string;
  /** "The fan makes 5 full turns each second, at a constant rate." */
  perSecond?: (n: number) => string;
  /** "The wheel makes one full turn every 12 seconds, at a constant rate." */
  every?: (period: string) => string;
  /** Said before two stated times of the same event. */
  steady: string;
  draw: (r: Random) => { a: number; d: number };
  /** Cycles each second. */
  fast: readonly number[];
  /** Seconds for one cycle. */
  slow: readonly number[];
}
const STORIES: readonly Story[] = [
  {
    id: "fan",
    midline: "above",
    thing: "the tip",
    cycle: "turn",
    describe: (a, d) =>
      `The tip of a fan blade is ${a} inches from the center of the fan. The center is ${d} inches above a desk.`,
    height: "the height of the tip above the desk, in inches",
    unit: "inches",
    perSecond: (n) =>
      `The fan makes ${n} full turns each second, at a constant rate.`,
    steady: "",
    draw: (r) => {
      const a = r(3, 9);
      return { a, d: a + r(6, 14) };
    },
    fast: [3, 5, 10, 20, 50],
    slow: [],
  },
  {
    id: "ferris",
    midline: "above",
    thing: "the seat",
    cycle: "turn",
    describe: (a, d) =>
      `A seat on a Ferris wheel is ${a} meters from the center of the wheel. The center is ${d} meters above the ground.`,
    height: "the height of the seat above the ground, in meters",
    unit: "meters",
    every: (p) =>
      `The wheel makes one full turn every ${p} seconds, at a constant rate.`,
    steady: "The wheel turns at a constant rate.",
    draw: (r) => {
      const a = r(8, 25);
      return { a, d: a + r(2, 5) };
    },
    fast: [],
    slow: [20, 40, 60],
  },
  {
    id: "winch",
    midline: "above",
    thing: "the end of the handle",
    cycle: "turn",
    describe: (a, d) =>
      `The end of a winch handle is ${a} centimeters from the axle. The axle is ${d} centimeters above the floor.`,
    height: "the height of the end of the handle above the floor, in centimeters",
    unit: "centimeters",
    every: (p) =>
      `The handle makes one full turn every ${p} seconds, at a constant rate.`,
    steady: "The handle turns at a constant rate.",
    draw: (r) => {
      const a = r(10, 30);
      return { a, d: a + 10 * r(4, 8) };
    },
    fast: [],
    slow: [2, 4, 8],
  },
  {
    id: "bike",
    midline: "above",
    thing: "the reflector",
    cycle: "turn",
    describe: (a, d) =>
      `A bicycle hangs on a repair stand. A reflector on its front wheel is ${a} centimeters from the axle, and the axle is ${d} centimeters above the floor.`,
    height: "the height of the reflector above the floor, in centimeters",
    unit: "centimeters",
    perSecond: (n) =>
      `The wheel makes ${n} full turns each second, at a constant rate.`,
    every: (p) =>
      `The wheel makes one full turn every ${p} seconds, at a constant rate.`,
    steady: "The wheel turns at a constant rate.",
    draw: (r) => ({ a: r(20, 30), d: 5 * r(16, 22) }),
    fast: [2, 3, 5],
    slow: [2, 4],
  },
  {
    id: "waterwheel",
    midline: "zero",
    thing: "the paddle",
    cycle: "turn",
    describe: (a) =>
      `A paddle on a water wheel is ${a} feet from the axle. The axle is level with the surface of the water.`,
    height:
      "the height of the paddle above the surface of the water, in feet (negative when the paddle is under water)",
    unit: "feet",
    every: (p) =>
      `The wheel makes one full turn every ${p} seconds, at a constant rate.`,
    steady: "The wheel turns at a constant rate.",
    draw: (r) => ({ a: r(3, 9), d: 0 }),
    fast: [],
    slow: [8, 10, 12, 20],
  },
  {
    id: "string",
    midline: "zero",
    thing: "the point",
    cycle: "cycle",
    describe: (a) =>
      `A point on a guitar string moves up and down, ${a} millimeters above and below its rest line.`,
    height:
      "the height of the point above the rest line, in millimeters (negative below the line)",
    unit: "millimeters",
    perSecond: (n) => `The string vibrates ${n} times each second.`,
    steady: "",
    draw: (r) => ({ a: r(2, 5), d: 0 }),
    fast: [50, 100, 200],
    slow: [],
  },
  {
    id: "spring-rest",
    midline: "zero",
    thing: "the weight",
    cycle: "cycle",
    describe: (a) =>
      `A weight on a spring moves up and down, ${a} centimeters above and below its rest position.`,
    height:
      "the height of the weight above its rest position, in centimeters (negative below it)",
    unit: "centimeters",
    perSecond: (n) => `The weight completes ${n} full cycles each second.`,
    every: (p) => `The weight completes one full cycle every ${p} seconds.`,
    steady: "",
    draw: (r) => ({ a: r(2, 9), d: 0 }),
    fast: [2, 5],
    slow: [2, 4],
  },
  {
    id: "spring-table",
    midline: "above",
    thing: "the weight",
    cycle: "cycle",
    describe: (a, d) =>
      `A weight on a spring moves up and down, ${a} centimeters above and below its rest position. The rest position is ${d} centimeters above a table.`,
    height: "the height of the weight above the table, in centimeters",
    unit: "centimeters",
    perSecond: (n) => `The weight completes ${n} full cycles each second.`,
    every: (p) => `The weight completes one full cycle every ${p} seconds.`,
    steady: "",
    draw: (r) => {
      const a = r(2, 9);
      return { a, d: a + r(10, 30) };
    },
    fast: [2, 5],
    slow: [2, 4],
  },
  {
    id: "spring-shelf",
    midline: "below",
    thing: "the weight",
    cycle: "cycle",
    describe: (a, d) =>
      `A weight hangs on a spring under a shelf. It moves up and down, ${a} centimeters above and below its rest position, which is ${-d} centimeters below the shelf.`,
    height:
      "the height of the weight compared with the shelf, in centimeters (negative, because the weight stays below the shelf)",
    unit: "centimeters",
    perSecond: (n) => `The weight completes ${n} full cycles each second.`,
    every: (p) => `The weight completes one full cycle every ${p} seconds.`,
    steady: "",
    draw: (r) => {
      const a = r(2, 9);
      return { a, d: -(a + r(10, 30)) };
    },
    fast: [2, 5],
    slow: [2, 4],
  },
];

type Rate = "per-second" | "period" | "two-times";
type Event = "top" | "bottom" | "rising" | "falling";
export interface Motion {
  story: Story;
  /** Distance from the middle height. */
  a: number;
  /** The middle height. */
  d: number;
  /** Time of one cycle, in seconds. */
  T: Q;
  rate: Rate;
  event: Event;
  /** When the event happens, 0 ≤ s < T. */
  s: Q;
}
const Cap = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}`;
const EVENT_WORDS: Record<Event, string> = {
  top: "at its highest point",
  bottom: "at its lowest point",
  rising: "at its middle height and moving up",
  falling: "at its middle height and moving down",
};

function drawMotion(
  r: Random,
  o: {
    rate: Rate;
    midline?: Midline;
    events: readonly Event[];
    /** The event happens after t = 0. */
    later: boolean;
  },
): Motion {
  const fits = STORIES.filter(
    (s) =>
      (!o.midline || s.midline === o.midline) &&
      (o.rate === "per-second"
        ? s.fast.length > 0 && s.perSecond
        : s.slow.length > 0 && (o.rate === "two-times" || s.every)),
  );
  need(fits.length > 0, "a story for this rate");
  const story = pick(r, fits);
  const { a, d } = story.draw(r);
  const T = o.rate === "per-second" ? q(1, pick(r, story.fast)) : q(pick(r, story.slow));
  const event = pick(r, o.events);
  let s = q(0);
  if (o.later)
    s =
      T[1] === 1 && T[0] >= 4 && r(0, 1) === 1
        ? q(r(1, T[0] - 1))
        : times(T, r(1, 3), 4);
  return { story, a, d, T, rate: o.rate, event, s };
}
/** The sentences that give the rate and the starting event. */
function telling(m: Motion): string {
  const { story } = m;
  const at = (x: Q) => `$t=${tex(x)}$`;
  if (m.rate === "two-times")
    return `${story.steady ? `${story.steady} ` : ""}${Cap(story.thing)} is ${EVENT_WORDS[m.event]} at time ${at(m.s)} and next at time ${at(add(m.s, m.T))}.`;
  const rate =
    m.rate === "per-second"
      ? story.perSecond!(m.T[1])
      : story.every!(tex(m.T));
  return `${rate} At time ${at(m.s)}, ${story.thing} is ${EVENT_WORDS[m.event]}.`;
}
const heightSentence = (m: Motion) =>
  `Let $h(t)$ be ${m.story.height}, $t$ seconds after a timer starts.`;
const quarter = (m: Motion) => times(m.T, 1, 4);
const cycleTime = (m: Motion) =>
  m.rate === "per-second"
    ? `${m.T[1]} full ${m.story.cycle}s each second means one full ${m.story.cycle} takes $\\frac{1}{${m.T[1]}}$ second.`
    : m.rate === "period"
      ? `One full ${m.story.cycle} takes ${say(m.T)} seconds.`
      : `${Cap(m.story.thing)} is ${EVENT_WORDS[m.event]} at $t=${tex(m.s)}$ and next at $t=${tex(add(m.s, m.T))}$, so one full ${m.story.cycle} takes $${tex(add(m.s, m.T))}-${tex(m.s)}=${tex(m.T)}$ seconds.`;
/** The number the hint may name for the rate. */
const rateClue = (m: Motion) =>
  m.rate === "per-second"
    ? `${Cap(m.story.thing)} makes ${m.T[1]} full ${m.story.cycle}s each second`
    : m.rate === "period"
      ? `One full ${m.story.cycle} takes ${say(m.T)} seconds`
      : `The times $t=${tex(m.s)}$ and $t=${tex(add(m.s, m.T))}$ are one full ${m.story.cycle} apart`;
const signed = (n: number) => (n < 0 ? `−${-n}` : String(n));

/* -------------------------------------------------------------- figure */

const NAMES = ["F", "G", "J", "K", "P"] as const;
/** A wave of two cycles with a dashed midline and the five points, a
 * quarter cycle apart. No axes and no numbers. */
function waveFigure(firstIsMax: boolean): SemanticFigure {
  const cycle = 2.4,
    amp = 0.62,
    xF = 0.6,
    sign = firstIsMax ? 1 : -1;
  const y = (x: number) =>
    Math.round(sign * amp * Math.cos((2 * Math.PI * (x - xF)) / cycle) * 1e4) /
    1e4;
  const curve: [number, number][] = Array.from({ length: 145 }, (_, i) => {
    const x = Math.round(((2 * cycle * i) / 144) * 1e4) / 1e4;
    return [x, y(x)];
  });
  const els: Element[] = [
    {
      type: "segment",
      id: "midline",
      from: [-0.12, 0],
      to: [2 * cycle + 0.12, 0],
      stroke: "muted",
      width: 1.5,
      dash: "dash",
    },
    {
      type: "polyline",
      id: "wave",
      points: curve,
      stroke: "accent",
      width: 2.25,
    },
  ];
  NAMES.forEach((name, i) => {
    const x = Math.round((xF + (i * cycle) / 4) * 1e4) / 1e4;
    const level = [1, 0, -1, 0, 1][i]! * sign;
    const at: [number, number] = [x, Math.round(level * amp * 1e4) / 1e4];
    // Falling through the midline when the next point is lower.
    const falling = i % 2 === 1 && [1, 0, -1, 0, 1][i + 1]! * sign < 0;
    els.push({ type: "point", id: name, at, r: 4.5, color: "warm" });
    els.push({
      type: "text",
      id: `${name}name`,
      at,
      text: name,
      font: "math",
      bold: true,
      halo: true,
      place:
        level > 0
          ? [
              [0, -10, 0, 1],
              [0, -16, 0, 1],
            ]
          : level < 0
            ? [
                [0, 10, 0, -1],
                [0, 16, 0, -1],
              ]
            : falling
              ? [
                  [9, -9, -1, 1],
                  [-9, 9, 1, -1],
                ]
              : [
                  [-9, -9, 1, 1],
                  [9, 9, -1, -1],
                ],
    });
  });
  const kinds = NAMES.map((name, i) => {
    const level = [1, 0, -1, 0, 1][i]! * sign;
    return `${name} is ${level > 0 ? "a maximum" : level < 0 ? "a minimum" : "on the midline"}`;
  });
  return {
    kind: "scene",
    scene: sceneOf(...els).build({
      width: 420,
      maxHeight: 190,
      title: `A wave of two cycles with a dashed midline, drawn without axes or a scale. Five points are marked in order, a quarter cycle apart: ${kinds.slice(0, -1).join(", ")} and ${kinds.at(-1)}.`,
    }),
  };
}

/* ------------------------------------------------- 1. behavior on an arc */

const arcAxes = {
  arc: defineAxis("arc", ["first", "second", "third", "fourth"] as const),
  midline: defineAxis("midline", ["zero", "above", "below"] as const, {
    weights: [4, 3, 1],
  }),
  blanks: defineAxis("blanks", ["three", "four"] as const),
};
const BEHAVIORS = [
  "positive and increasing",
  "positive and decreasing",
  "negative and increasing",
  "negative and decreasing",
] as const;

function arcProblem(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
  axes: {
    arc: "first" | "second" | "third" | "fourth";
    midline: Midline;
    blanks: "three" | "four";
  },
): GeneratedProblem {
  const rate = pick(r, ["per-second", "period"] as const);
  const m = drawMotion(r, {
    rate,
    midline: axes.midline,
    events: ["top"],
    later: false,
  });
  const firstIsMax = r(0, 2) > 0;
  const i = ["first", "second", "third", "fourth"].indexOf(axes.arc);
  const [from, to] = [NAMES[i]!, NAMES[i + 1]!];
  const levels = [1, 0, -1, 0, 1].map((v) => (firstIsMax ? v : -v));
  const [l0, l1] = [levels[i]!, levels[i + 1]!];
  const rising = l1 > l0;
  // The arc lies above the midline when its extreme point is a maximum.
  const upper = l0 + l1 > 0;
  const positive =
    m.story.midline === "above" || (m.story.midline === "zero" && upper);
  // A wave bends down above its midline and up below it.
  const concaveUp = !upper;
  // Toward an extreme the slope shrinks to 0; away from one it grows.
  const steeper = l0 !== 0;
  const { story } = m;
  const rateSentence =
    m.rate === "per-second"
      ? story.perSecond!(m.T[1])
      : story.every!(tex(m.T));
  const kind = (l: number) =>
    l > 0 ? "a maximum" : l < 0 ? "a minimum" : "a point on the midline";
  const signStep =
    story.midline === "zero"
      ? `Height is measured from the middle of the motion, so the midline is at height 0. The part of the wave from $${from}$ to $${to}$ is ${upper ? "above" : "below"} the midline, so $h$ is ${positive ? "positive" : "negative"} there.`
      : story.midline === "above"
        ? `The lowest height is $${m.d}-${m.a}=${m.d - m.a}$ ${story.unit}, which is above 0. So $h$ is positive at every time, below the midline as well.`
        : `The greatest height is $${m.d}+${m.a}=${m.d + m.a}$ ${story.unit}, which is below 0. So $h$ is negative at every time, above the midline as well.`;
  const slopeFrom = l0 === 0 ? (rising ? "its greatest" : "its most negative") : "0";
  const slopeTo = l1 === 0 ? (rising ? "its greatest" : "its most negative") : "0";
  const explanation = [
    signStep,
    `$${from}$ is ${kind(l0)} and $${to}$ is ${kind(l1)}, so from $${from}$ to $${to}$ the graph goes ${rising ? "up" : "down"}: $h$ is ${rising ? "increasing" : "decreasing"}.`,
    `This part of the wave is ${upper ? "above" : "below"} the midline, where a wave bends ${upper ? "downward, like a hill" : "upward, like a bowl"}. The graph is concave ${concaveUp ? "up" : "down"}.`,
    `The rate of change is the slope. It goes from ${slopeFrom} at $${from}$ to ${slopeTo} at $${to}$, so the rate of change is ${concaveUp ? "increasing" : "decreasing"}. Concave ${concaveUp ? "up" : "down"} always means ${concaveUp ? "an increasing" : "a decreasing"} rate of change, whether $h$ itself goes up or down.`,
    ...(axes.blanks === "four"
      ? [
          `The graph is steepest where it crosses the midline and flat at a maximum or minimum. Going from $${from}$ to $${to}$ it gets ${steeper ? "steeper" : "flatter"}.`,
        ]
      : []),
  ];
  const hint =
    story.midline === "zero"
      ? `First ask whether the height is above 0 here: $h$ is measured from the middle of the motion, and ${story.thing} moves ${m.a} ${story.unit} above and below it. Then compare the slope at $${from}$ with the slope at $${to}$.`
      : `First ask whether the height can be on the other side of 0: the middle height is ${signed(m.d)} ${story.unit} and ${story.thing} moves only ${m.a} ${story.unit} from it. Then compare the slope at $${from}$ with the slope at $${to}$.`;
  return multiPartProblem(meta, seed, r, {
    prompt: `${story.describe(m.a, m.d)} ${rateSentence} ${heightSentence(m)} The graph shows $h$ without a scale. Point $F$ is ${firstIsMax ? "a maximum" : "a minimum"}, and the points $F$, $G$, $J$, $K$ and $P$ are a quarter of a ${story.cycle} apart. Look at the interval from $t_1$ to $t_2$, where $t_1$ is the time at $${from}$ and $t_2$ is the time at $${to}$. The rate of change of $h$ is a signed rate: it is negative while $h$ decreases.`,
    layout: "slots",
    label: "Choose an answer for each part",
    slots: [
      {
        id: "behavior",
        label: "A. On this interval, $h$ is",
        correct: `${positive ? "positive" : "negative"} and ${rising ? "increasing" : "decreasing"}`,
        fixed: BEHAVIORS,
      },
      {
        id: "bend",
        label: "B. On this interval, the graph of $h$ is",
        correct: concaveUp ? "concave up" : "concave down",
        fixed: ["concave up", "concave down"],
      },
      {
        id: "rate",
        label: "C. On this interval, the rate of change of $h$ is",
        correct: concaveUp ? "increasing" : "decreasing",
        fixed: ["increasing", "decreasing"],
      },
      ...(axes.blanks === "four"
        ? [
            {
              id: "steepness",
              label: "D. Along this interval, the graph gets",
              correct: steeper ? "steeper" : "flatter",
              fixed: ["steeper", "flatter"],
            },
          ]
        : []),
    ],
    figure: waveFigure(firstIsMax),
    hint,
    explanation,
  });
}

/* ------------------------------------------------------- 2. five points */

const pointsAxes = {
  rate: defineAxis("rate", ["per-second", "period", "two-times"] as const),
  first: defineAxis("first", ["maximum", "minimum"] as const, {
    weights: [2, 1],
  }),
  midline: defineAxis("midline", ["above", "zero", "below"] as const, {
    weights: [5, 3, 1],
  }),
};

function structuredProblem(
  meta: TemplateMetadata,
  seed: string,
  built: {
    prompt: string;
    work: ReturnType<typeof stepsWork>;
    hint: string;
    explanation: string[];
    figure?: SemanticFigure;
  },
): GeneratedProblem {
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
      response: built.work.response,
      ...(built.figure ? { figure: built.figure } : {}),
    },
    answer: built.work.answer,
    workGrading: built.work.workGrading,
    hint: built.hint,
    explanation: built.explanation,
  };
}

function pointsProblem(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
  axes: { rate: Rate; first: "maximum" | "minimum"; midline: Midline },
): GeneratedProblem {
  const later = axes.rate !== "per-second" && r(0, 2) > 0;
  const m = drawMotion(r, {
    rate: axes.rate,
    midline: axes.midline,
    events: ["top", "bottom"],
    later,
  });
  const { story } = m;
  const firstIsMax = axes.first === "maximum";
  // The first maximum (or minimum) at or after t = 0.
  const eventIsFirstKind = (m.event === "top") === firstIsMax;
  const unreduced = eventIsFirstKind ? m.s : add(m.s, times(m.T, 1, 2));
  const tF = within(unreduced, m.T);
  const step = quarter(m);
  const levels = [1, 0, -1, 0, 1].map((v) => (firstIsMax ? v : -v));
  const points = NAMES.map((name, i) => ({
    name,
    t: add(tF, times(step, i)),
    h: m.d + levels[i]! * m.a,
  }));
  const rows: WorkStep[] = points.map((p) => ({
    label: `Point $${p.name}$`,
    fields: [
      { caption: "t", kind: "number", value: keyText(p.t), maxLength: 8 },
      { caption: "h(t)", kind: "number", value: String(p.h), maxLength: 8 },
    ],
  }));
  const work = stepsWork(
    rows,
    "build",
    r,
    "Enter $t$ and $h(t)$ for each point",
  );
  const kind = firstIsMax ? "maximum" : "minimum";
  const high = firstIsMax ? "highest" : "lowest";
  const locate = eventIsFirstKind
    ? isZero(m.s)
      ? `${Cap(story.thing)} is at its ${high} point at $t=0$, so the first ${kind} with $t\\ge 0$ is at $t=0$.`
      : `${Cap(story.thing)} is at its ${high} point at $t=${tex(m.s)}$. One full ${story.cycle} earlier would be before $t=0$, so the first ${kind} with $t\\ge 0$ is at $t=${tex(tF)}$.`
    : `${Cap(story.thing)} is ${EVENT_WORDS[m.event]} at $t=${tex(m.s)}$. Half a ${story.cycle} later it is at its ${high} point: $t=${tex(m.s)}+${tex(times(m.T, 1, 2))}=${tex(unreduced)}$.${
        less(unreduced, m.T)
          ? ` One full ${story.cycle} earlier would be before $t=0$, so`
          : ` It was also there one full ${story.cycle} earlier, at $t=${tex(unreduced)}-${tex(m.T)}=${tex(tF)}$, which is not before $t=0$. So`
      } the first ${kind} with $t\\ge 0$ is at $t=${tex(tF)}$.`;
  const heights =
    m.d === 0
      ? `Height is measured from the middle of the motion, so the midline is at height 0. The greatest height is ${m.a} and the least is $-${m.a}$.`
      : `The middle height is ${signed(m.d)}. The greatest height is $${m.d}+${m.a}=${m.d + m.a}$ and the least is $${m.d}-${m.a}=${m.d - m.a}$.`;
  const coords = points
    .map((p) => `$${p.name}\\left(${tex(p.t)},\\ ${p.h}\\right)$`)
    .join(", ");
  return structuredProblem(meta, seed, {
    prompt: `${story.describe(m.a, m.d)} ${telling(m)} ${heightSentence(m)} The graph shows $h$ without a scale. Point $F$ is the first ${kind} of $h$ with $t\\ge 0$, and the points $F$, $G$, $J$, $K$ and $P$ are a quarter of a ${story.cycle} apart. Find the coordinates $(t, h(t))$ of the five points.`,
    work,
    figure: waveFigure(firstIsMax),
    hint: `How long is one full ${story.cycle}? ${rateClue(m)}. The five points are a quarter of that time apart. Then find the first time, not before $t=0$, when ${story.thing} is at its ${high} point.`,
    explanation: [
      cycleTime(m),
      `The five points are a quarter of a ${story.cycle} apart: $${tex(m.T)}\\div 4=${tex(step)}$ seconds.`,
      locate,
      heights,
      `Start at $F$ and add $${tex(step)}$ for each next point. The heights follow the wave: ${firstIsMax ? "greatest, middle, least, middle, greatest" : "least, middle, greatest, middle, least"}. The points are ${coords}.`,
    ],
  });
}

/* ----------------------------------------------------- 3. the constants */

const constantsAxes = {
  sign: defineAxis("sign", ["positive", "negative"] as const, {
    weights: [3, 1],
  }),
  /** `extreme`: highest or lowest at t = 0. `middle`: the middle height at
   * t = 0, moving up or down. `later`: highest or lowest at a later time.
   * `two-times`: two times of the same highest or lowest point. */
  start: defineAxis(
    "start",
    ["extreme", "middle", "later", "two-times"] as const,
    { weights: [3, 2, 2, 2] },
  ),
};

function constantsProblem(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
  axes: {
    sign: "positive" | "negative";
    start: "extreme" | "middle" | "later" | "two-times";
  },
): GeneratedProblem {
  const m = drawMotion(r, {
    rate:
      axes.start === "two-times"
        ? "two-times"
        : pick(r, ["per-second", "period"] as const),
    midline: pick(r, [
      "above",
      "above",
      "above",
      "zero",
      "zero",
      "below",
    ] as const),
    events: axes.start === "middle" ? ["rising", "falling"] : ["top", "bottom"],
    later:
      axes.start === "later" || (axes.start === "two-times" && r(0, 1) === 1),
  });
  const { story } = m;
  const positive = axes.sign === "positive";
  const a = positive ? m.a : -m.a;
  const b = q(2 * m.T[1], m.T[0]);
  const crossing = positive ? "up" : "down";
  // With a > 0 the sine starts a cycle where the height passes the middle
  // going up; with a < 0, where it passes the middle going down. From the
  // event, that is this many quarter cycles away.
  const quarters = (
    positive
      ? { top: -1, bottom: 1, rising: 0, falling: 2 }
      : { top: 1, bottom: -1, rising: 2, falling: 0 }
  )[m.event];
  const begin = add(m.s, times(m.T, quarters, 4));
  const c = within(q(-begin[0], begin[1]), m.T);
  const number = (caption: string, value: string) =>
    ({ caption, kind: "number", value, maxLength: 8 }) as const;
  const rows: WorkStep[] = [
    { label: "The number $a$", fields: [number("a", String(a))] },
    {
      label: "The number in front of $\\pi$ in $b$",
      fields: [number("b", keyText(b))],
    },
    { label: "The number $c$", fields: [number("c", keyText(c))] },
    { label: "The number $d$", fields: [number("d", String(m.d))] },
  ];
  const work = stepsWork(rows, "build", r, "Fill in the four numbers", {
    lines: [
      [
        { text: "$h(t)$" },
        { text: "=" },
        { field: [0, 0] },
        { text: "$\\sin\\big($" },
        { field: [1, 0] },
        { text: "$\\pi\\,(t+$" },
        { field: [2, 0] },
        { text: "$)\\big)+$" },
        { field: [3, 0] },
      ],
    ],
  });
  const sayAt = (x: Q) => `$t=${tex(x)}$`;
  const shift = times(m.T, Math.abs(quarters), 4);
  const beginStep =
    quarters === 0
      ? `The story gives such a time: ${Cap(story.thing)} is ${EVENT_WORDS[m.event]} at ${sayAt(m.s)}.`
      : `${Cap(story.thing)} is ${EVENT_WORDS[m.event]} at ${sayAt(m.s)}. It passes its middle height going ${crossing} ${Math.abs(quarters) === 2 ? "half" : "a quarter of"} a ${story.cycle} ${quarters < 0 ? "earlier" : "later"}, at $t=${tex(m.s)}${quarters < 0 ? "-" : "+"}${tex(shift)}=${tex(begin)}$.`;
  const latest = q(-c[0], c[1]);
  const cStep =
    begin[0] === latest[0] && begin[1] === latest[1]
      ? `No later time of this kind comes at or before $t=0$, so $-c=${tex(latest)}$ and the least $c$ with $c\\ge 0$ is $c=${tex(c)}$.`
      : `Such times come one full ${story.cycle}, ${say(m.T)} seconds, apart. The latest one that is not after $t=0$ is ${sayAt(latest)}. So $-c=${tex(latest)}$, and the least $c$ with $c\\ge 0$ is $c=${tex(c)}$.`;
  // Check the model at the story's own time: there b(t + c) is a whole
  // number of quarter turns, so its sine is 0, 1 or −1.
  const turns = add(m.s, c);
  const n = (turns[0] * 4 * m.T[1]) / (turns[1] * m.T[0]);
  need(Number.isInteger(n), "a quarter-cycle check");
  const sine = [0, 1, 0, -1][n % 4]!;
  const bTex =
    b[1] === 1 ? (b[0] === 1 ? "" : String(b[0])) : `\\frac{${b[0]}}{${b[1]}}`;
  const dTail = m.d === 0 ? "" : m.d < 0 ? `-${-m.d}` : `+${m.d}`;
  const level = sine > 0 ? "greatest" : sine < 0 ? "least" : "middle";
  const check = `Check at ${sayAt(m.s)}: $b(t+c)=${bTex}\\pi\\cdot ${tex(turns)}=${piTex(n, 2)}$, and $\\sin ${piTex(n, 2)}=${sine}$. So $h(${tex(m.s)})=${a}\\cdot ${sine < 0 ? `(${sine})` : sine}${dTail}=${a * sine + m.d}$, the ${level} height, as the story says.`;
  return structuredProblem(meta, seed, {
    prompt: `${story.describe(m.a, m.d)} ${telling(m)} ${heightSentence(m)} The height can be written as $h(t)=a\\sin(b(t+c))+d$. Find the four constants. Use $a${positive ? ">" : "<"}0$ and the least $c$ with $c\\ge 0$. For $b$, enter the number that multiplies $\\pi$.`,
    work,
    hint: `Find $d$ and $a$ from the middle height and the distance from it. For $b$, find the time of one full ${story.cycle}: ${rateClue(m).replace(/^./, (ch) => ch.toLowerCase())}. Find $c$ last: with $a${positive ? ">" : "<"}0$, this sine starts a cycle at $t=-c$, at the middle height and going ${crossing}.`,
    explanation: [
      `$d$ is the middle height${m.d === 0 ? ", which is 0 because height is measured from the middle of the motion" : `, ${signed(m.d)}`}. The size of $a$ is the distance from the middle, ${m.a}. The problem asks for $a${positive ? ">" : "<"}0$, so $a=${a}$.`,
      `${cycleTime(m)} A sine with $b$ in front of the time repeats every $\\frac{2\\pi}{b}$ seconds, so $b=2\\pi\\div ${tex(m.T)}=${bTex}\\pi$. Enter ${say(b)}.`,
      `With $a${positive ? ">" : "<"}0$, $a\\sin(b(t+c))$ is 0 and going ${crossing} when $t+c=0$, which is at $t=-c$. So $-c$ is a time when ${story.thing} passes its middle height going ${crossing}.`,
      beginStep,
      cStep,
      check,
    ],
  });
}

export const apRotationGenerate = defineGenerate(apRotationTemplates, {
  "wave-arc-behavior": entry(arcAxes, ({ meta, seed, r, axes }) =>
    arcProblem(meta, seed, r, axes),
  ),
  "wave-five-points": entry(pointsAxes, ({ meta, seed, r, axes }) =>
    pointsProblem(meta, seed, r, axes),
  ),
  "wave-constants": entry(constantsAxes, ({ meta, seed, r, axes }) =>
    constantsProblem(meta, seed, r, axes),
  ),
});
