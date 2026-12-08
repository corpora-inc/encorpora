import { createHash } from "node:crypto";
import type { GeneratedProblem } from "./contracts";
import {
  random as makeRandom,
  shuffle,
  type Random,
} from "./distribution-practice";
import { numberLine } from "./scene/author";
import { chooseAxes, defineAxis } from "./variation/axes";

/**
 * Coarse fraction lines (2, 3, 4 or 5 equal parts). The released item is one
 * choice among four pairs of fractions, so this task is single-choice.
 * A midpoint is left out: the spaces on the far side of the point would
 * repeat the point, and that pair would not be a real wrong answer.
 */
const COARSE_LINES: readonly (readonly [number, number])[] = [
  [3, 1],
  [3, 2],
  [4, 1],
  [4, 3],
  [5, 2],
  [5, 3],
];

const ticksAxis = defineAxis("ticks", ["legacy", "coarse"] as const, {
  legacy: "legacy",
  silentLegacy: true,
  since: 3,
  weights: [3, 1],
});

const frac = (n: number, d: number) => `\\frac{${n}}{${d}}`;
const pairLabel = (
  a: readonly [number, number],
  b: readonly [number, number],
) => {
  const [x, y] = [a, b].sort((p, q) => p[1] - q[1] || p[0] - q[0]);
  return `$${frac(x[0], x[1])}$ and $${frac(y[0], y[1])}$`;
};

type Pair = {
  label: string;
  correct?: true;
  feedback?: string;
};

/** The choice of two names for a point on a line cut into 2 to 5 parts, or
 * null when this seed stays on the stored select-all. */
export function coarseFractionPairs(seed: string): GeneratedProblem | null {
  if (typeof seed !== "string" || seed.length < 1 || seed.length > 128)
    throw new Error("Seed must contain 1–128 characters");
  if (
    chooseAxes("fraction-line-names-select", seed, { ticks: ticksAxis })
      .ticks !== "coarse"
  )
    return null;
  const r = makeRandom("fraction-line-names-select:coarse", seed);
  const [d, p] = COARSE_LINES[r(0, COARSE_LINES.length - 1)]!;
  const problem = coarsePairProblem(r, d, p, seed);
  return problem;
}

export function coarsePairProblem(
  r: Random,
  d: number,
  p: number,
  seed: string,
): GeneratedProblem {
  const doubled: [number, number] = [2 * p, 2 * d];
  const tick: [number, number] = [p + 1, d + 1];
  const tickDouble: [number, number] = [2 * (p + 1), 2 * (d + 1)];
  const far: [number, number] = [d - p, d];
  const farTicks: [number, number] = [d - p + 1, d + 1];
  const correct = pairLabel([p, d], doubled);
  const options: Pair[] = [
    { label: correct, correct: true },
    {
      label: pairLabel(tick, tickDouble),
      feedback: `Those fractions count the tick marks, including the mark at 0, then double both numbers. Point $P$ is ${p} of ${d} equal spaces.`,
    },
    {
      label: pairLabel([p, d], far),
      feedback: `One fraction names point $P$, and the other counts the spaces on the far side of it. Both fractions have to name point $P$.`,
    },
    {
      label: pairLabel(tick, farTicks),
      feedback: `Those fractions count tick marks on each side of point $P$. Count the equal spaces from 0 instead.`,
    },
  ];
  if (new Set(options.map((o) => o.label)).size !== 4)
    throw new Error(`Coarse pairs collided for ${p}/${d}`);
  const order = shuffle(r, [...options]);
  let answer = "";
  const choiceFeedback: Record<string, string> = {};
  const responseOptions = order.map((o, i) => {
    const id = `option-${"abcd"[i]}`;
    if (o.correct) answer = id;
    else choiceFeedback[id] = o.feedback!;
    return { id, label: o.label };
  });
  const piece =
    d === 3 ? "thirds" : d === 4 ? "fourths" : d === 5 ? "fifths" : "halves";
  return {
    public: {
      id: createHash("sha256")
        .update(JSON.stringify(["fraction-line-names-select", 1, seed]))
        .digest("hex"),
      templateId: "fraction-line-names-select",
      templateVersion: 1,
      skillId: "fractions-number-line",
      seed,
      prompt: `The number line from $0$ to $1$ is cut into ${d} equal parts. Point $P$ is marked. Which pair of fractions names point $P$?`,
      response: {
        kind: "choice",
        label: "Choose one pair",
        options: responseOptions,
      },
      figure: {
        kind: "scene",
        scene: numberLine({ min: 0, max: 1, denominator: d })
          .mark(p / d, { label: "P" })
          .scene(),
      },
    },
    answer,
    hint: `The line is cut into ${d} equal spaces. Count how many spaces lie between 0 and point $P$.`,
    explanation: [
      `The line from 0 to 1 is cut into ${d} equal spaces, so each space is $${frac(1, d)}$.`,
      `Count the spaces between the ticks, not the tick marks.`,
      `Point $P$ is ${p} ${p === 1 ? "space" : "spaces"} from 0, so one name is $${frac(p, d)}$.`,
      `${d} spaces are ${piece}. Cutting each space in half gives $${frac(2 * p, 2 * d)}$, the same point.`,
      `The other pairs count tick marks, or the spaces on the far side of point $P$.`,
    ],
    choiceFeedback,
    variant: { id: "coarse", axes: { task: "coarse" } },
  };
}
