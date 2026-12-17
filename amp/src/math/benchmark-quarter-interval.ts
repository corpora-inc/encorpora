import type { ChoiceOption } from "./chain-kit";
import type { Random } from "./variation/axes";

/** A positive fraction in lowest terms. */
export interface Part {
  n: number;
  d: number;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
const part = (n: number, d: number): Part => {
  const g = gcd(n, d) || 1;
  return { n: n / g, d: d / g };
};
/** Positive when a > b. */
const cmp = (a: Part, b: Part) => a.n * b.d - b.n * a.d;
const add = (a: Part, b: Part) => part(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: Part, b: Part) => part(a.n * b.d - b.n * a.d, a.d * b.d);
const ONE = part(1, 1);
const ZERO = part(0, 1);
const STEP = part(1, 4);
const QUARTERS = [ZERO, part(1, 4), part(1, 2), part(3, 4), ONE];

const tex = (f: Part) =>
  f.n === 0 ? "0" : f.d === 1 ? `${f.n}` : `$\\frac{${f.n}}{${f.d}}$`;

export interface Span {
  lo: Part;
  hi: Part;
  /** Which end the estimate sits next to. */
  near: "lo" | "hi";
}

/** The open quarter-step next to `bench` on `side` (+1 is above). */
function span(bench: Part, side: -1 | 1): Span | null {
  const lo = side === 1 ? bench : sub(bench, STEP);
  const hi = side === 1 ? add(bench, STEP) : bench;
  if (cmp(lo, ZERO) < 0 || cmp(hi, ONE) > 0) return null;
  if (cmp(lo, hi) >= 0) return null;
  return { lo, hi, near: side === 1 ? "lo" : "hi" };
}

export const intervalPhrase = (s: Span) =>
  s.near === "lo"
    ? `a little more than ${tex(s.lo)} but less than ${tex(s.hi)}`
    : `a little less than ${tex(s.hi)} but more than ${tex(s.lo)}`;

const inside = (value: Part, s: Span) =>
  cmp(value, s.lo) > 0 && cmp(value, s.hi) < 0;

interface Shown {
  /** Printed numerator and denominator, which may be unreduced. */
  show: Part;
  value: Part;
}

interface Drawn {
  exact: Shown;
  near: Shown;
  exactBench: Part;
  nearBench: Part;
  /** +1 when the second fraction is a little more than its benchmark. */
  nearSide: -1 | 1;
  correct: Span;
  givenAway: Span;
  flippedSum: Span;
  flippedLeft: Span;
}

function buildPairs(): Drawn[] {
  const exacts: { show: Part; value: Part; bench: Part }[] = [];
  const nears: { show: Part; value: Part; bench: Part; side: -1 | 1 }[] = [];
  for (let d = 2; d <= 12; d++) {
    for (let n = 1; n < d; n++) {
      const show = { n, d };
      const value = part(n, d);
      for (const bench of [part(1, 4), part(1, 2), part(3, 4)]) {
        if (cmp(value, bench) === 0) {
          exacts.push({ show, value, bench });
          break;
        }
      }
      let closest: { bench: Part; side: -1 | 1; dist: Part } | undefined;
      for (const bench of QUARTERS) {
        const delta = cmp(value, bench);
        if (delta === 0) continue;
        const dist = delta > 0 ? sub(value, bench) : sub(bench, value);
        if (cmp(dist, part(1, 12)) > 0) continue;
        if (!closest || cmp(dist, closest.dist) < 0)
          closest = { bench, side: delta > 0 ? 1 : -1, dist };
      }
      if (!closest) continue;
      // A fraction within 1/12 of two benchmarks is not clearly on one side.
      const ties = QUARTERS.filter((bench) => {
        const delta = cmp(value, bench);
        if (delta === 0) return false;
        const dist = delta > 0 ? sub(value, bench) : sub(bench, value);
        return cmp(dist, closest!.dist) === 0;
      });
      if (ties.length === 1)
        nears.push({ show, value, bench: closest.bench, side: closest.side });
    }
  }
  const out: Drawn[] = [];
  for (const exact of exacts) {
    for (const near of nears) {
      if (exact.show.n === near.show.n && exact.show.d === near.show.d) continue;
      const sumBench = add(exact.bench, near.bench);
      const leftBench = sub(ONE, sumBench);
      const leftSide: -1 | 1 = near.side === 1 ? -1 : 1;
      const correct = span(leftBench, leftSide);
      const givenAway = span(sumBench, near.side);
      const flippedSum = span(sumBench, near.side === 1 ? -1 : 1);
      const flippedLeft = span(leftBench, near.side);
      if (!correct || !givenAway || !flippedSum || !flippedLeft) continue;
      const phrases = [correct, givenAway, flippedSum, flippedLeft].map(intervalPhrase);
      if (new Set(phrases).size !== 4) continue;
      const left = sub(ONE, add(exact.value, near.value));
      if (cmp(left, ZERO) <= 0 || cmp(left, ONE) >= 0) continue;
      const hits = [correct, givenAway, flippedSum, flippedLeft].filter((s) =>
        inside(left, s),
      );
      if (hits.length !== 1 || hits[0] !== correct) continue;
      out.push({
        exact: { show: exact.show, value: exact.value },
        near: { show: near.show, value: near.value },
        exactBench: exact.bench,
        nearBench: near.bench,
        nearSide: near.side,
        correct,
        givenAway,
        flippedSum,
        flippedLeft,
      });
    }
  }
  if (out.length < 8) throw new Error("Quarter benchmark pool is too small");
  return out;
}

export const quarterPairs: readonly Drawn[] = buildPairs();

const contexts = [
  (x: string, y: string) =>
    `Of a tray of muffins, ${x} are given to one class and ${y} to another. Use benchmark fractions to estimate how much of the tray is left.`,
  (x: string, y: string) =>
    `Of a pack of stickers, ${x} are shared with one friend and ${y} with another. Use benchmark fractions to estimate how much of the pack is left.`,
  (x: string, y: string) =>
    `Of a box of tiles, ${x} are used on one wall and ${y} on another. Use benchmark fractions to estimate how much of the box is left.`,
  (x: string, y: string) =>
    `Of a roll of ribbon, ${x} is used for one bow and ${y} for another. Use benchmark fractions to estimate how much of the roll is left.`,
] as const;

const sideWord = (side: -1 | 1) => (side === 1 ? "more" : "less");

export interface QuarterInterval {
  prompt: string;
  options: ChoiceOption[];
  hint: string;
  explanation: string[];
  /** Reduced leftover, for tests. */
  left: Part;
}

/** Pairs grouped by the keyed interval. Drawn uniformly, most pairs leave a
 * little less than 1/4, so a group's weight is its size capped at three times
 * the smallest group: no interval dominates, and the few pairs that leave a
 * little less than 3/4 do not repeat in a third of all draws. */
const byCorrect: readonly { pairs: readonly Drawn[]; weight: number }[] = (() => {
  const groups = new Map<string, Drawn[]>();
  for (const pair of quarterPairs) {
    const key = intervalPhrase(pair.correct);
    groups.set(key, [...(groups.get(key) ?? []), pair]);
  }
  const smallest = Math.min(...[...groups.values()].map((g) => g.length));
  return [...groups.values()].map((pairs) => ({
    pairs,
    weight: Math.min(pairs.length, 3 * smallest),
  }));
})();
const totalWeight = byCorrect.reduce((s, g) => s + g.weight, 0);

export function drawQuarterInterval(r: Random): QuarterInterval {
  let ticket = r(0, totalWeight - 1);
  const group = byCorrect.find((g) => (ticket -= g.weight) < 0)!.pairs;
  const drawn = group[r(0, group.length - 1)]!;
  const exactFirst = r(0, 1) === 1;
  const wording = r(0, contexts.length - 1);
  const first = exactFirst ? drawn.exact.show : drawn.near.show;
  const second = exactFirst ? drawn.near.show : drawn.exact.show;
  const left = sub(ONE, add(drawn.exact.value, drawn.near.value));
  const sumSide = drawn.nearSide;
  const leftSide: -1 | 1 = sumSide === 1 ? -1 : 1;
  const correct = intervalPhrase(drawn.correct);
  return {
    prompt: contexts[wording]!(tex(first), tex(second)),
    left,
    hint: `${tex(drawn.exact.show)} matches a benchmark exactly. Decide whether ${tex(drawn.near.show)} is a little more or a little less than the nearest of 0, one fourth, one half and three fourths. Then estimate what is left of the whole.`,
    explanation: [
      drawn.exact.show.n === drawn.exactBench.n && drawn.exact.show.d === drawn.exactBench.d
        ? `${tex(drawn.exact.show)} is itself a benchmark.`
        : `${tex(drawn.exact.show)} is exactly ${tex(drawn.exactBench)}.`,
      `${tex(drawn.near.show)} is a little ${sideWord(drawn.nearSide)} than ${tex(drawn.nearBench)}.`,
      `Together the two parts are a little ${sideWord(sumSide)} than ${tex(add(drawn.exactBench, drawn.nearBench))}.`,
      `The whole is 1, so what is left is a little ${sideWord(leftSide)} than ${tex(sub(ONE, add(drawn.exactBench, drawn.nearBench)))}.`,
      `That estimate is ${correct}.`,
    ],
    options: [
      { label: correct, correct: true as const },
      {
        label: intervalPhrase(drawn.givenAway),
        feedback:
          "This estimates how much was given away. The question asks how much is left, so subtract that estimate from 1.",
      },
      {
        label: intervalPhrase(drawn.flippedSum),
        feedback: `${tex(drawn.near.show)} is a little ${sideWord(drawn.nearSide)} than ${tex(drawn.nearBench)}, not a little ${sideWord(drawn.nearSide === 1 ? -1 : 1)}. This also estimates the amount given away rather than the amount left.`,
      },
      {
        label: intervalPhrase(drawn.flippedLeft),
        feedback: `The amount left is on the other side of ${tex(sub(ONE, add(drawn.exactBench, drawn.nearBench)))}. ${tex(drawn.near.show)} is a little ${sideWord(drawn.nearSide)} than ${tex(drawn.nearBench)}.`,
      },
    ],
  };
}
