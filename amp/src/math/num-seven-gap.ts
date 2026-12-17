import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import {
  random as makeRandom,
  shuffle,
  type Random,
} from "./distribution-practice";
import { grouped, multiPartProblem } from "./multi-part-support";
import { snakeRegions } from "./part-whole-models";
import { scene, numberLine } from "./scene/author";
import { iso } from "./scene/components/iso-solid";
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
      // The prompt does not state the parts: counting spaces, not tick
      // marks, is what the tick-count pairs test.
      prompt: `Point $P$ is marked on the number line from $0$ to $1$. Which pair of fractions names point $P$?`,
      response: {
        kind: "choice",
        label: "Choose one pair",
        options: responseOptions,
      },
      figure: {
        kind: "scene",
        scene: numberLine({
          min: 0,
          max: 1,
          denominator: d,
          labels: "ends",
        })
          .mark(p / d, { label: "P" })
          .scene(),
      },
    },
    answer,
    hint: `Count the equal spaces between 0 and 1, not the tick marks. Then count the spaces between 0 and point $P$.`,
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
    else if ("feedback" in choice) choiceFeedback[id] = choice.feedback;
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

const claimAxis = defineAxis("claim", ["legacy", "claim"] as const, {
  legacy: "legacy",
  silentLegacy: true,
  since: 3,
  weights: [3, 1],
});

const BENT_GRIDS: readonly (readonly [number, number, readonly number[]])[] = [
  [4, 3, [2, 3, 4, 6]],
  [4, 4, [2, 4, 8]],
  [6, 2, [2, 3, 4, 6]],
  [6, 3, [2, 3, 6]],
  [6, 4, [2, 3, 4, 6, 8]],
  [8, 2, [2, 4, 8]],
  [8, 3, [2, 3, 4, 6, 8]],
  [5, 4, [2, 4]],
];

function regionBends(columns: number, regions: readonly number[]): boolean {
  const count = Math.max(...regions) + 1;
  return Array.from({ length: count }, (_, region) => {
    const cells = regions.flatMap((value, i) => (value === region ? [i] : []));
    const rows = new Set(cells.map((i) => Math.floor(i / columns))).size;
    const cols = new Set(cells.map((i) => i % columns)).size;
    return rows * cols !== cells.length;
  }).some(Boolean);
}

const BENT_PARTS = BENT_GRIDS.flatMap(([columns, rows, counts]) =>
  counts.flatMap((n) =>
    [false, true].flatMap((byColumn) => {
      const regions = snakeRegions(columns, rows, n, byColumn);
      return regionBends(columns, regions)
        ? [{ columns, rows, n, regions }]
        : [];
    }),
  ),
).filter((part) => part.n >= 3 && part.n <= 8);

type ShapeName = "rectangle" | "square" | "circle";
type CutName = "columns" | "rows" | "sectors";

function claimShape(r: Random, n: number): { shape: ShapeName; cut: CutName } {
  const roll = r(0, 2);
  if (roll === 0) return { shape: "circle", cut: "sectors" };
  const shape: ShapeName = r(0, 1) === 0 ? "square" : "rectangle";
  return { shape, cut: roll === 1 ? "columns" : "rows" };
}

/** One part is at least twice another, and the heavy part is not always first. */
function unequalSizes(r: Random, n: number): number[] {
  const sizes = Array<number>(n).fill(1);
  const heavy = r(0, n - 1);
  sizes[heavy] = r(0, 1) === 0 ? 2 : 3;
  if (n >= 4 && r(0, 1) === 0) {
    const other = (heavy + 1 + r(0, n - 2)) % n;
    sizes[other] = 2;
  }
  return sizes;
}

function claimWords(n: number, equal: boolean, areaNote: string): string[] {
  const fraction = `$\\frac{1}{${n}}$`;
  const definition = `${fraction} of a shape is 1 shaded part out of ${n} equal parts, not out of ${n} parts of any size.`;
  if (!equal)
    return [
      `The shape is cut into ${n} parts, and 1 of those parts is shaded.`,
      areaNote,
      `A shaded part is ${fraction} only when every part is the same size, so the claim is incorrect.`,
      definition,
    ];
  return [
    `The shape is cut into ${n} parts, and 1 of those parts is shaded.`,
    areaNote,
    `The parts have the same size, so the shaded part is ${fraction} and the claim is correct.`,
    definition,
  ];
}

/** Judge whether one shaded part is 1/n. Null on the stored shape-choice task. */
export function equalPartsClaim(
  meta: TemplateMetadata,
  seed: string,
): GeneratedProblem | null {
  if (meta.id !== "find-equal-shares") return null;
  if (chooseAxes(meta.id, seed, { claim: claimAxis }).claim !== "claim")
    return null;
  const r = makeRandom(`${meta.id}:claim`, seed);
  const mode = r(0, 3);
  const n = mode === 2 ? 0 : r(3, 8);
  let figure: GeneratedProblem["public"]["figure"];
  let equal = true;
  let areaNote = "";
  let parts = n;
  if (mode === 2) {
    const bent = BENT_PARTS[r(0, BENT_PARTS.length - 1)]!;
    parts = bent.n;
    const each = (bent.columns * bent.rows) / bent.n;
    figure = {
      kind: "area-partition",
      columns: bent.columns,
      rows: bent.rows,
      regions: bent.regions,
      shaded: [r(0, bent.n - 1)],
      units: true,
    };
    areaNote = `Count the squares in each part: every part has ${each} squares, so the parts have the same area even where their shapes differ.`;
  } else if (mode <= 1) {
    const { shape, cut } = claimShape(r, n);
    const sizes = unequalSizes(r, n);
    const max = Math.max(...sizes);
    const min = Math.min(...sizes);
    figure = {
      kind: "partitioned-shapes",
      shapes: [{ shape, cut, sizes, shaded: [r(0, n - 1)] }],
    };
    equal = false;
    areaNote =
      max === 2 * min
        ? "The largest part is twice the smallest, so the parts are not the same size."
        : "The largest part is three times the smallest, so the parts are not the same size.";
  } else {
    const { shape, cut } = claimShape(r, n);
    figure = {
      kind: "partitioned-shapes",
      shapes: [
        {
          shape,
          cut,
          sizes: Array<number>(n).fill(1),
          shaded: [r(0, n - 1)],
        },
      ],
    };
    areaNote = `Each of the ${n} parts is the same size.`;
  }
  const fraction = `$\\frac{1}{${parts}}$`;
  const problem = multiPartProblem(meta, seed, r, {
    prompt: `A student says the shaded part is ${fraction} of the shape. Complete the statement.`,
    layout: "inline",
    label: "Complete the statement",
    slots: [
      {
        id: "verdict",
        label: "The claim",
        correct: equal ? "correct" : "incorrect",
        wrong: [equal ? "incorrect" : "correct"],
      },
      {
        id: "reason",
        label: "One part",
        correct: `out of ${parts} equal parts`,
        // Within two characters of the correct phrase, and more than one
        // word apart, so the blank is not answered by the shorter line.
        wrong: [`of ${parts} parts of any size`],
      },
    ],
    sentence: [
      { text: "The claim is " },
      { blank: "verdict" },
      { text: ` because ${fraction} of a shape is 1 shaded part ` },
      { blank: "reason" },
      { text: "." },
    ],
    figure,
    hint:
      mode === 2
        ? `Count the squares in each of the ${parts} parts before you decide whether the claim is right.`
        : `Compare the sizes of the ${parts} parts before you decide whether the claim is right.`,
    explanation: claimWords(parts, equal, areaNote),
  });
  return { ...problem, variant: { id: "claim", axes: { task: "claim" } } };
}

const thousandsAxis = defineAxis("model", ["legacy", "thousands"] as const, {
  legacy: "legacy",
  silentLegacy: true,
  since: 2,
  weights: [3, 1],
  needs: { thousands: "scenes-v1" },
});

const ISO_C = Math.sqrt(3) / 2;

/** One cube of edge s, centred on [cx, cy] in the scene's own units. */
function cubeFaces(index: number, cx: number, cy: number, s: number) {
  const p = (dx: number, dy: number, dz: number): [number, number] => {
    const [x, y] = iso(dx - s / 2, dy - s / 2, dz - s / 2);
    return [cx + x, cy + y];
  };
  const face = (
    key: string,
    points: [number, number][],
    fill: "accent-strong" | "accent-fill" | "empty",
  ) => ({
    type: "polygon" as const,
    id: `thou${index}-${key}`,
    points,
    fill,
    stroke: "ink" as const,
    width: 1.25,
  });
  return [
    face(
      "top",
      [p(0, 0, s), p(s, 0, s), p(s, s, s), p(0, s, s)],
      "accent-strong",
    ),
    face(
      "left",
      [p(0, s, 0), p(s, s, 0), p(s, s, s), p(0, s, s)],
      "accent-fill",
    ),
    face("right", [p(s, 0, 0), p(s, s, 0), p(s, s, s), p(s, 0, s)], "empty"),
  ];
}

/** Cubes in rows of three, like the flats beside them, in a column left of
 * the base-ten group: a cube is 2·s·cos 30° wide and 2·s tall. The tops line
 * up with the flats (y = 0), so the figure stays compact and the rods and
 * units keep a countable size on a phone. */
function placeCubes(count: number, s: number) {
  const cols = Math.min(3, count);
  const gap = 1.5;
  const halfW = s * ISO_C;
  return Array.from({ length: count }, (_, i) => ({
    i,
    x: -4 - halfW - (cols - 1 - (i % cols)) * (2 * halfW + gap),
    y: -s - Math.floor(i / cols) * (2 * s + gap),
  }));
}

function piece(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function thousandsExplanation(
  cubes: number,
  flats: number,
  rods: number,
  units: number,
): string[] {
  const steps = [
    "Each large cube is 1,000, each flat is 100, each rod is 10 and each small cube is 1.",
    `The model has ${piece(cubes, "large cube", "large cubes")}, ${piece(flats, "flat", "flats")}, ${piece(rods, "rod", "rods")} and ${piece(units, "small cube", "small cubes")}.`,
  ];
  let thousands = cubes;
  let hundreds = flats;
  let tens = rods;
  let ones = units;
  if (ones >= 10) {
    const carry = Math.floor(ones / 10);
    const left = ones % 10;
    steps.push(
      left === 0
        ? `${ones} ones make ${piece(carry, "ten", "tens")}.`
        : `${ones} ones make ${piece(carry, "ten", "tens")} and ${piece(left, "one", "ones")}.`,
    );
    tens += carry;
    ones = left;
  }
  if (tens >= 10) {
    const carry = Math.floor(tens / 10);
    const left = tens % 10;
    steps.push(
      left === 0
        ? `${tens} tens make ${piece(carry, "hundred", "hundreds")}.`
        : `${tens} tens make ${piece(carry, "hundred", "hundreds")} and ${piece(left, "ten", "tens")}.`,
    );
    hundreds += carry;
    tens = left;
  }
  if (hundreds >= 10) {
    const carry = Math.floor(hundreds / 10);
    const left = hundreds % 10;
    steps.push(
      left === 0
        ? `${hundreds} hundreds make ${piece(carry, "thousand", "thousands")}.`
        : `${hundreds} hundreds make ${piece(carry, "thousand", "thousands")} and ${piece(left, "hundred", "hundreds")}.`,
    );
    thousands += carry;
    hundreds = left;
  }
  const total = cubes * 1000 + flats * 100 + rods * 10 + units;
  const parts = [thousands * 1000, hundreds * 100, tens * 10, ones].filter(
    (value) => value > 0,
  );
  steps.push(
    `Add the place values: ${parts.map((value) => grouped(value)).join(" + ")} = ${grouped(total)}.`,
  );
  return steps;
}

/** Thousands cubes beside a base-ten group, or null on the stored hundreds model. */
export function thousandsCubeModel(
  meta: TemplateMetadata,
  seed: string,
): GeneratedProblem | null {
  if (meta.id !== "hundreds-model") return null;
  if (chooseAxes(meta.id, seed, { model: thousandsAxis }).model !== "thousands")
    return null;
  const r = makeRandom(`${meta.id}:thousands`, seed);
  const cubes = r(1, 9);
  const flats = r(0, 9);
  const rods = r(0, 9);
  const units = r(0, 2) === 0 ? r(10, 19) : r(0, 9);
  const s = 6;
  const spots = placeCubes(cubes, s);
  const minX = Math.min(...spots.map((spot) => spot.x)) - s * ISO_C;
  const maxX = Math.max(...spots.map((spot) => spot.x)) + s * ISO_C;
  const faces = spots.flatMap((spot) => cubeFaces(spot.i, spot.x, spot.y, s));
  const drawn = scene(
    ...faces,
    {
      // Set like the base-ten group's own place labels, on the same line.
      type: "text" as const,
      id: "thousands-label",
      at: [(minX + maxX) / 2, 0] as [number, number],
      text: "Thousands",
      font: "sans" as const,
      size: "sm" as const,
      color: "muted" as const,
      bold: true,
      offset: [0, -8] as [number, number],
      align: [0, 1] as [0, 1],
    },
    {
      type: "baseTen" as const,
      id: "blocks",
      hundreds: flats,
      tens: rods,
      ones: units,
    },
  ).build({
    note: `${piece(cubes, "large cube", "large cubes")} in the thousands, beside the flats, rods and units.`,
  });
  const total = cubes * 1000 + flats * 100 + rods * 10 + units;
  return {
    public: {
      id: createHash("sha256")
        .update(JSON.stringify([meta.id, 1, seed]))
        .digest("hex"),
      templateId: meta.id,
      templateVersion: 1,
      skillId: meta.skillId,
      seed,
      prompt: "What number does this base-ten model show?",
      response: { kind: "number", label: "Answer" },
      figure: { kind: "scene", scene: drawn },
    },
    answer: String(total),
    hint:
      units >= 10
        ? `Count the large cubes, the flats, the rods and the small cubes. ${units} small cubes is more than 9, so trade 10 of them for 1 ten before you read the number.`
        : "Count the large cubes, then the flats, the rods and the small cubes. Each kind has its own place.",
    explanation: thousandsExplanation(cubes, flats, rods, units),
    variant: { id: "thousands", axes: { model: "thousands" } },
  };
}
