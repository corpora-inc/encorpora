import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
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

const commonAxis = defineAxis("task", ["legacy", "common-of-three"] as const, {
  legacy: "legacy",
  silentLegacy: true,
  since: 2,
  weights: [3, 1],
});

type Slip = { d: number; hits: number };

function factorSlips(nums: readonly number[], key: number): Slip[] {
  const slips: Slip[] = [];
  for (let d = 2; d <= 40; d++) {
    if (d === key || nums.includes(d)) continue;
    const hits = nums.filter((n) => n % d === 0).length;
    if (hits === 1 || hits === 2) slips.push({ d, hits });
  }
  return slips;
}

function slipText(d: number, nums: readonly number[]): string {
  const hits = nums.filter((n) => n % d === 0);
  const misses = nums.filter((n) => n % d !== 0);
  if (hits.length === 2)
    return `${d} divides ${hits[0]} and ${hits[1]}, but it does not divide ${misses[0]}.`;
  return `${d} divides ${hits[0]} only. It does not divide ${misses[0]} or ${misses[1]}.`;
}

/** The worked division, not a copy of the choice feedback. */
function explainSlip(d: number, nums: readonly number[]): string {
  const hits = nums.filter((n) => n % d === 0);
  const misses = nums.filter((n) => n % d !== 0);
  if (hits.length === 2) {
    const [h0, h1] = hits;
    const [miss] = misses;
    return `${d} divides ${h0} and ${h1}: ${h0} ÷ ${d} = ${h0! / d}, and ${h1} ÷ ${d} = ${h1! / d}. ${miss} ÷ ${d} is not a whole number, so ${d} is not a factor of all three.`;
  }
  const [h0] = hits;
  const [m0, m1] = misses;
  return `${d} divides ${h0}: ${h0} ÷ ${d} = ${h0! / d}. ${m0} ÷ ${d} and ${m1} ÷ ${d} are not whole numbers, so ${d} is not a factor of all three.`;
}

/** A common factor of three numbers, or null on the stored two-number task. */
export function commonFactorOfThree(
  meta: TemplateMetadata,
  seed: string,
): GeneratedProblem | null {
  if (
    chooseAxes(meta.id, seed, { task: commonAxis }).task !== "common-of-three"
  )
    return null;
  const r = makeRandom(`${meta.id}:common-of-three`, seed);
  const bucket = r(0, 2);
  for (let attempt = 0; attempt < 40; attempt++) {
    const built = drawCommonFactor(r, bucket);
    if (built) return commonFactorProblem(meta, seed, r, built);
  }
  throw new Error("Could not build a common factor of three numbers");
}

const SLIP_PRIMES = [5, 7, 11, 13, 17, 19] as const;

function rankedSlips(
  r: Random,
  pool: Slip[],
  key: number,
  below: number,
): Slip[] | null {
  const low = pool.filter((slip) => slip.d < key);
  const high = pool.filter((slip) => slip.d > key);
  if (low.length < below || high.length < 3 - below) return null;
  for (let i = 0; i < 16; i++) {
    const chosen: Slip[] = [];
    const take = (source: Slip[], count: number) => {
      const rest = [...source];
      for (let k = 0; k < count; k++)
        chosen.push(rest.splice(r(0, rest.length - 1), 1)[0]!);
    };
    take(low, below);
    take(high, 3 - below);
    const kinds = new Set(chosen.map((slip) => slip.hits));
    if (
      kinds.has(1) &&
      kinds.has(2) &&
      new Set(chosen.map((slip) => slip.d)).size === 3
    )
      return chosen;
  }
  return null;
}

/** The rank is chosen first. A failed draw retries that same rank, so the
 * key is not pushed toward whichever rank is easiest to satisfy. */
function drawCommonFactor(
  r: Random,
  bucket: number,
): { nums: number[]; key: number; wrongs: Slip[] } | null {
  if (bucket === 0) return keyIsSmallest(r);
  if (bucket === 2) return keyIsLargest(r);
  return keyIsMiddle(r);
}

function keyIsSmallest(r: Random) {
  const key = r(0, 1) === 0 ? 2 : 3;
  const primes = SLIP_PRIMES.filter((p) => key * p >= 12 && key * p * 2 <= 100);
  if (primes.length < 2) return null;
  const pair = primes[r(0, primes.length - 1)]!;
  const alonePool = primes.filter((p) => p !== pair);
  const alone = alonePool[r(0, alonePool.length - 1)]!;
  const nums = [key * pair, key * pair * 2, key * alone];
  const pool = factorSlips(nums, key).filter((slip) => slip.d > key);
  const forced = pool.filter((slip) => slip.d === pair || slip.d === alone);
  const extras = pool.filter((slip) => slip.d !== pair && slip.d !== alone);
  if (forced.length !== 2 || !extras.length) return null;
  return { nums, key, wrongs: [...forced, extras[r(0, extras.length - 1)]!] };
}

const MIDDLE_KEYS = [6, 8, 9, 10, 12, 14, 15] as const;
const LARGEST_KEYS = [8, 10, 12, 14, 15, 16, 18, 20] as const;

function multiplesOf(key: number): number[] {
  const out: number[] = [];
  for (let n = key * 2; n <= 100; n += key) out.push(n);
  return out;
}

function pick3(r: Random, pool: readonly number[]): number[] | null {
  if (pool.length < 3) return null;
  const rest = [...pool];
  const out: number[] = [];
  for (let i = 0; i < 3; i++)
    out.push(rest.splice(r(0, rest.length - 1), 1)[0]!);
  return out;
}

/** Three multiples of the key, with wrong factors on the chosen side of it. */
function searchTriple(
  r: Random,
  keys: readonly number[],
  below: number,
): { nums: number[]; key: number; wrongs: Slip[] } | null {
  const key = keys[r(0, keys.length - 1)]!;
  const pool = multiplesOf(key);
  for (let t = 0; t < 8; t++) {
    const nums = pick3(r, pool);
    if (!nums) return null;
    const slips = factorSlips(nums, key);
    const side = below === 3 ? slips.filter((slip) => slip.d < key) : slips;
    const wrongs = rankedSlips(r, side, key, below);
    if (wrongs) return { nums, key, wrongs };
  }
  return null;
}

function keyIsLargest(r: Random) {
  return searchTriple(r, LARGEST_KEYS, 3);
}

function keyIsMiddle(r: Random) {
  return searchTriple(r, MIDDLE_KEYS, r(0, 1) + 1);
}

function commonFactorProblem(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
  built: { nums: number[]; key: number; wrongs: Slip[] },
): GeneratedProblem {
  const { nums, key, wrongs } = built;
  const shown = shuffle(r, [...nums]);
  const choices = shuffle(r, [
    { label: String(key), correct: true as const },
    ...wrongs.map((slip) => ({
      label: String(slip.d),
      feedback: slipText(slip.d, nums),
    })),
  ]);
  let answer = "";
  const choiceFeedback: Record<string, string> = {};
  const options = choices.map((choice, i) => {
    const id = `option-${"abcd"[i]}`;
    if ("correct" in choice && choice.correct) answer = id;
    else choiceFeedback[id] = choice.feedback!;
    return { id, label: choice.label };
  });
  const [a, b, c] = shown;
  return {
    public: {
      id: createHash("sha256")
        .update(JSON.stringify([meta.id, 1, seed]))
        .digest("hex"),
      templateId: meta.id,
      templateVersion: 1,
      skillId: meta.skillId,
      seed,
      prompt: `Which number is a factor of $${shown[0]}$, $${shown[1]}$, and $${shown[2]}$?`,
      response: { kind: "choice", label: "Choose one number", options },
    },
    answer,
    hint: `A factor of $${shown[0]}$, $${shown[1]}$, and $${shown[2]}$ has to divide every one of them. Test each choice on all three numbers.`,
    explanation: [
      `A factor of a number divides it with nothing left over.`,
      `$${key}$ divides $${a}$, $${b}$, and $${c}$: ${a} ÷ ${key} = ${a! / key}, ${b} ÷ ${key} = ${b! / key}, and ${c} ÷ ${key} = ${c! / key}.`,
      ...wrongs.map((slip) => explainSlip(slip.d, shown)),
      `So $${key}$ is a factor of all three.`,
    ],
    choiceFeedback,
    variant: { id: "common-of-three", axes: { task: "common-of-three" } },
  };
}
