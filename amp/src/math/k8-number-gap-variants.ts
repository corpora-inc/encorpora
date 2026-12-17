import { isAre } from "./agreement";
import type { Random } from "./distribution-practice";
import { defineAxis, wordingSince, type AxisSet } from "./variation/axes";

/**
 * Extra asks on divisibility and prime/composite sorts. Version 1 of those
 * templates never calls these builders, so stored problems stay put.
 */

export const divisibilityOnesAxes = {
  ones: defineAxis("ones", ["rules", "ones-2-5-10"] as const, {
    legacy: "rules",
    silentLegacy: true,
    weights: [2, 3],
    since: 2,
  }),
} as const satisfies AxisSet;

export const primeCountAxes = {
  ask: defineAxis("ask", ["which", "count-composite"] as const, {
    legacy: "which",
    silentLegacy: true,
    weights: [2, 3],
    since: 2,
  }),
} as const satisfies AxisSet;

type Choice = { label: string; correct?: true; feedback?: string };
export type GapBuilt = {
  variant: string;
  noLeakCheck?: true;
  prompt: string;
  hint: string;
  explanation: string[];
  answer: string;
  choices: Choice[];
};

const pick = <T>(r: Random, items: readonly T[]) =>
  items[r(0, items.length - 1)]!;

function shuffle<T>(r: Random, xs: readonly T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = r(0, i);
    const swap = out[i]!;
    out[i] = out[j]!;
    out[j] = swap;
  }
  return out;
}

export const isPrimeNumber = (n: number) => {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
};

const smallestFactor = (n: number) => {
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return d;
  return n;
};

const RULE: Record<number, string> = {
  2: "A number is divisible by 2 when its ones digit is 0, 2, 4, 6 or 8.",
  5: "A number is divisible by 5 when its ones digit is 0 or 5.",
  10: "A number is divisible by 10 when its ones digit is 0.",
};

export function missingOnesDigit(r: Random): GapBuilt {
  const d = pick(r, [2, 5, 10] as const);
  const length = r(3, 4);
  const head = Array.from({ length: length - 1 }, (_, i) =>
    r(i === 0 ? 1 : 0, 9),
  );
  const prefix = head.join("");
  let correct: number;
  let wrong: number[];
  if (d === 2) {
    correct = pick(r, [0, 2, 4, 6, 8]);
    wrong = shuffle(r, [1, 3, 5, 7, 9]).slice(0, 3);
  } else if (d === 5) {
    correct = pick(r, [0, 5]);
    wrong = shuffle(
      r,
      [1, 2, 3, 4, 6, 7, 8, 9].filter((n) => n !== (correct === 0 ? 5 : 0)),
    ).slice(0, 3);
  } else {
    correct = 0;
    const rest = shuffle(r, [1, 2, 3, 4, 6, 7, 8, 9]);
    wrong = [5, rest[0]!, rest[1]!];
  }
  const why = (digit: number) => {
    const n = Number(prefix + String(digit));
    if (d === 2)
      return `${n} ends in ${digit}, which is ${digit % 2 === 0 ? "even" : "odd"}`;
    if (d === 5)
      return `${n} ends in ${digit}${digit === 0 || digit === 5 ? "" : ", not 0 or 5"}`;
    return `${n} ends in ${digit}${digit === 0 ? "" : ", not 0"}`;
  };
  return {
    variant: "missing-ones-2-5-10",
    noLeakCheck: true,
    prompt: `${prefix}▢ is divisible by ${d}. Which digit could be in the ones place?`,
    hint: `${RULE[d]} Only the ones digit matters. Check each choice with that rule.`,
    explanation: [
      RULE[d]!,
      `With ${correct}, the number is ${prefix}${correct}: ${why(correct)}, so it is divisible by ${d}.`,
      `Each other choice fails: ${wrong.map((digit) => `${digit} (${why(digit)})`).join("; ")}.`,
      `The ones digit could be ${correct}.`,
    ],
    answer: "",
    choices: [
      { label: `${correct}`, correct: true },
      ...wrong.map((digit) => ({
        label: `${digit}`,
        feedback:
          d === 10 && digit === 5
            ? `Ending in 5 makes the number divisible by 5, not by 10. A multiple of 10 ends in 0.`
            : `${why(digit)}. So it is not divisible by ${d}.`,
      })),
    ],
  };
}

/** Wrong counts for a composite-count item. Distinct from the answer. */
export function compositeCountWrongs(numbers: readonly number[]): number[] {
  const composites = numbers.filter((n) => n > 1 && !isPrimeNumber(n));
  const answer = composites.length;
  const missed = composites.filter((n) => smallestFactor(n) > 5).length;
  const oddsAbove = numbers.filter((n) => n % 2 === 1 && n > 20).length;
  const evens = numbers.filter((n) => n % 2 === 0).length;
  const primes = numbers.filter((n) => isPrimeNumber(n)).length;
  const obvious = composites.filter((n) => n % 2 === 0 || n % 10 === 5).length;
  const pool = [
    answer - missed,
    oddsAbove,
    numbers.every((n) => n % 2 === 1) ? 0 : evens,
    primes,
    evens,
    obvious,
  ];
  const wrongs: number[] = [];
  for (const value of pool) {
    if (value === answer || value < 0 || wrongs.includes(value)) continue;
    wrongs.push(value);
  }
  return wrongs;
}

export function countComposites(r: Random): GapBuilt {
  const primes = [
    2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71,
    73, 79, 83, 89, 97,
  ];
  const composites = Array.from({ length: 97 }, (_, i) => i + 4).filter(
    (n) => !isPrimeNumber(n),
  );
  let numbers: number[];
  if (r(0, 2) === 0) {
    const start = r(20, 90);
    numbers = shuffle(
      r,
      Array.from({ length: 5 }, (_, i) => start + i),
    );
  } else {
    const target = r(1, 4);
    const square = pick(r, [4, 9, 25, 49]);
    const more = shuffle(
      r,
      composites.filter((n) => n !== square),
    ).slice(0, target - 1);
    const pris = shuffle(r, primes).slice(0, 5 - target);
    numbers = shuffle(r, [square, ...more, ...pris]);
  }
  if (new Set(numbers).size !== 5) throw new Error("Need three");
  const answer = numbers.filter((n) => n > 1 && !isPrimeNumber(n)).length;
  if (answer < 1 || answer > 4) throw new Error("Need three");
  if (numbers.includes(answer)) throw new Error("Need three");
  const wrongs = compositeCountWrongs(numbers);
  if (wrongs.length < 3) throw new Error("Need three");
  const chosen = shuffle(r, wrongs).slice(0, 3);
  const listed = numbers.join(", ");
  const line = (n: number) =>
    isPrimeNumber(n)
      ? `${n} is prime: its only factors are 1 and ${n}`
      : `${n} = ${smallestFactor(n)} × ${n / smallestFactor(n)}, so ${n} is composite`;
  return {
    variant: "count-composite",
    prompt: `How many of these numbers are composite: ${listed}?`,
    hint: `A composite number has a factor pair other than one and itself. Test ${numbers[0]} for a factor besides those two, then test the other numbers the same way.`,
    explanation: [
      "A composite number has a factor pair other than 1 and itself. A prime number has only 1 and itself.",
      ...numbers.map((n) => `${line(n)}.`),
      wordingSince(3)
        ? `${answer} of the numbers ${isAre(answer)} composite.`
        : `${answer} of the numbers are composite.`,
    ],
    answer: "",
    choices: [
      { label: `${answer}`, correct: true },
      ...chosen.map((value) => ({
        label: `${value}`,
        feedback:
          value === 0
            ? "Odd numbers can be composite. A number is composite when it has a factor pair other than 1 and itself."
            : value === numbers.filter((n) => isPrimeNumber(n)).length
              ? "That is how many of the numbers are prime. The question asks for composite numbers."
              : value === numbers.filter((n) => n % 2 === 0).length
                ? "That is how many of the numbers are even. An even number greater than 2 is composite, and some odd numbers are composite too."
                : value > answer
                  ? `That counts a prime as composite. ${numbers.filter((n) => isPrimeNumber(n)).at(-1)} has no factors other than 1 and itself.`
                  : "Check every number, including an odd number whose factors are not 2 or 5.",
      })),
    ],
  };
}
