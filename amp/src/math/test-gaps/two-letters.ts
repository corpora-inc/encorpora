import { decimalText, pick } from "../chain-kit";
import type { Random } from "../variation/axes";
import { choiceTask, drawn, need, type TestGapEntry, type Wrong } from "./kit";

/**
 * Sums, differences and products with two letters (A-APR.A.1; TEKS A.10.B
 * and A.10.D): which terms are alike, and what happens to the ones that are
 * not. Coefficients are kept in tenths, so decimals stay exact.
 */
/** A term: its coefficient in tenths and its letters, such as "x^2y". */
type Term = [number, string];
const tex = (terms: readonly Term[]) => {
  const shown = terms.filter(([c]) => c !== 0);
  need(shown.length);
  return shown
    .map(([c, v], i) => {
      const size = Math.abs(c);
      const n = size === 10 && v ? "" : decimalText(size, 10);
      const sign = i === 0 ? (c < 0 ? "-" : "") : c < 0 ? " - " : " + ";
      return `${sign}${n}${v}`;
    })
    .join("");
};
const m = (terms: readonly Term[]) => `$${tex(terms)}$`;
const sum = (...lists: (readonly Term[])[]): Term[] => {
  const out = new Map<string, number>();
  for (const [c, v] of lists.flat()) out.set(v, (out.get(v) ?? 0) + c);
  return [...out].map(([v, c]) => [c, v]);
};
const times = (k: number, terms: readonly Term[]): Term[] =>
  terms.map(([c, v]) => [(k * c) / 10, v]);
const nz = (r: Random, hi: number, lo = 1) =>
  10 * r(lo, hi) * (r(0, 2) ? 1 : -1);
/** Replace the coefficient of one term. */
const put = (terms: readonly Term[], v: string, c: number): Term[] =>
  terms.map(([d, w]) => [w === v ? c : d, w]);
const at = (terms: readonly Term[], v: string) =>
  terms.find(([, w]) => w === v)?.[0] ?? 0;

const LETTERS = [
  ["x", "y"],
  ["a", "b"],
  ["m", "n"],
  ["p", "q"],
] as const;

function likeTerms(r: Random) {
  const [x, y] = pick(r, LETTERS);
  // Two kinds of term that look alike and are not.
  const [u, v] = pick(r, [
    [`${x}^2${y}`, `${x}${y}^2`],
    [`${x}^2${y}^2`, `${x}^2${y}`],
    [`${x}^2`, `${x}${y}`],
    [x, y],
  ] as const);
  const [a, b, c, d] = [nz(r, 9), nz(r, 9), nz(r, 9), nz(r, 9)];
  const list: Term[] = [
    [a, u],
    [b, v],
    [c, u],
    [d, v],
  ];
  const right = sum(list);
  need(
    a + b + c + d !== 0 &&
      at(right, u) !== 0 &&
      at(right, v) !== 0 &&
      at(right, u) !== at(right, v),
  );
  need(a > 0);
  const sign = (t: number) => (t < 0 ? "negative" : "positive");
  const wrong: Wrong[] = [
    {
      label: m([[a + b + c + d || 10, `${x}${y}`]]),
      feedback: `$${u}$ and $${v}$ have different letters or powers, so they cannot be put into one term.`,
    },
    {
      label: m(put(right, v, b - d || b)),
      feedback: `Watch the sign in front of each $${v}$ term. The last one is ${sign(d)}.`,
    },
    {
      label: m(put(right, u, a - c || a)),
      feedback: `Watch the sign in front of each $${u}$ term. The second one is ${sign(c)}.`,
    },
    {
      label: m([
        [a + d || a, u],
        [b + c || b, v],
      ]),
      feedback: `This adds a $${u}$ term to a $${v}$ term. Only terms with the same letters and powers combine.`,
    },
    {
      label: m([
        [at(right, v), u],
        [at(right, u), v],
      ]),
      feedback: `The two totals are in each other's place. Add the numbers in front of $${u}$ for the $${u}$ term.`,
    },
    {
      label: m([
        [a - c || a, u],
        [b - d || b, v],
      ]),
      feedback: "Each sign belongs to the term after it. Keep it when you add.",
    },
  ];
  return choiceTask(r, {
    prompt: `Which expression is equivalent to ${m(list)}?`,
    correct: m(right),
    wrong,
    hint: `Look at the letters and their powers, not at the numbers. Which term can join $${tex([[a, u]])}$?`,
    explanation: [
      `Terms are alike when they have the same letters with the same powers. Here the $${u}$ terms are alike, and the $${v}$ terms are alike.`,
      `Add the numbers in front of $${u}$: $${a / 10} ${c < 0 ? "-" : "+"} ${Math.abs(c) / 10} = ${(a + c) / 10}$.`,
      `Add the numbers in front of $${v}$: $${b / 10} ${d < 0 ? "-" : "+"} ${Math.abs(d) / 10} = ${(b + d) / 10}$.`,
      `The result is ${m(right)}. These two terms are not alike, so they stay apart.`,
    ],
  });
}

function scaledBinomials(r: Random) {
  const [x, y] = pick(r, LETTERS);
  // Decimal multipliers in tenths, chosen so every product stops at tenths.
  const h = pick(r, [2, 4, 5, 6, 8, 12, 15, 25]);
  const k = pick(r, [2, 4, 5, 6, 8, 12, 15, 25]) * (r(0, 1) ? 1 : -1);
  need(h !== Math.abs(k));
  const [a, b, c, d] = [nz(r, 12, 2), nz(r, 12, 2), nz(r, 12, 2), nz(r, 12, 2)];
  need(a > 0 && c > 0);
  const first: Term[] = [
    [a, x],
    [b, y],
  ];
  const second: Term[] = [
    [c, x],
    [d, y],
  ];
  const one = times(h, first);
  const two = times(k, second);
  need([...one, ...two].every(([v]) => Number.isInteger(v)));
  const right = sum(one, two);
  need(at(right, x) !== 0 && at(right, y) !== 0);
  const n = (t: number) => decimalText(Math.abs(t), 10);
  const wrong: Wrong[] = [
    {
      label: m([
        [at(one, x) + at(two, x), x],
        [at(one, y) + d, y],
      ]),
      feedback: `The number in front of the second parentheses multiplies both terms inside. The $${y}$ term was left out.`,
    },
    {
      label: m([
        [at(one, x) + at(two, x), x],
        [b + at(two, y), y],
      ]),
      feedback: `The number in front of the first parentheses multiplies both terms inside. The $${y}$ term was left out.`,
    },
    {
      label: m([
        [at(right, x), x],
        [at(one, y) - at(two, y), y],
      ]),
      feedback: `Check the sign of the last product: $${k < 0 ? "-" : ""}${n(k)}$ times $${d < 0 ? "-" : ""}${n(d)}$.`,
    },
    {
      label: m([
        [at(one, x) - at(two, x), x],
        [at(one, y) + at(two, y), y],
      ]),
      feedback: `Check the sign of $${k < 0 ? "-" : ""}${n(k)}$ times $${n(c)}${x}$.`,
    },
    {
      label: m([
        [at(right, y), x],
        [at(right, x), y],
      ]),
      feedback: `The two totals are in each other's place.`,
    },
    {
      label: m([
        [at(one, x) - at(two, x), x],
        [at(one, y) - at(two, y), y],
      ]),
      feedback:
        "The sign in front of the second parentheses goes with both of its products.",
    },
  ];
  const lead = `${n(h)}(${tex(first)}) ${k < 0 ? "-" : "+"} ${n(k)}(${tex(second)})`;
  return choiceTask(r, {
    prompt: `Which expression is equivalent to $${lead}$?`,
    correct: m(right),
    wrong,
    hint: `Multiply first. What is $${n(h)}$ times each term of $${tex(first)}$?`,
    explanation: [
      `The number in front multiplies every term inside its parentheses.`,
      `First: $${n(h)}(${tex(first)}) = ${tex(one)}$.`,
      `Second: $${k < 0 ? "-" : ""}${n(k)}(${tex(second)}) = ${tex(two)}$.`,
      `Now add the $${x}$ terms, then the $${y}$ terms: ${m(right)}.`,
    ],
  });
}

function difference(r: Random) {
  const [x, y] = pick(r, LETTERS);
  const kinds = r(0, 1)
    ? [`${x}^2`, `${x}${y}`, `${y}^2`]
    : r(0, 1)
      ? [x, y]
      : [x, y, ""];
  const first = kinds.map((v): Term => [nz(r, 9), v]);
  const second = kinds.map((v): Term => [nz(r, 9), v]);
  need(first[0]![0] > 0);
  const right = sum(first, times(-10, second));
  need(right.every(([c]) => c !== 0));
  const plus = sum(first, second);
  need(plus.every(([c]) => c !== 0));
  const wrong: Wrong[] = [];
  // Keep the second sign for some of the terms: the usual slip.
  for (let mask = 1; mask < 1 << kinds.length; mask++) {
    const label = m(
      kinds.map((v): Term => [
        mask & (1 << kinds.indexOf(v)) ? at(plus, v) : at(right, v),
        v,
      ]),
    );
    const off = kinds.filter((_, i) => mask & (1 << i));
    wrong.push({
      label,
      feedback:
        off.length === kinds.length
          ? "This adds the two expressions. The minus sign turns every sign in the second parentheses around."
          : `The minus sign belongs to every term in the second parentheses, ${off.map((v) => `$${tex([[at(second, v), v]])}$`).join(" and ")} too.`,
    });
  }
  return choiceTask(r, {
    prompt: `Which expression is equivalent to $(${tex(first)}) - (${tex(second)})$?`,
    correct: m(right),
    wrong,
    hint: `The minus sign changes every term of $${tex(second)}$. Write its opposite first, and then join terms with the same letters.`,
    explanation: [
      `Subtracting an expression is adding its opposite. The opposite of $${tex(second)}$ is $${tex(times(-10, second))}$.`,
      ...kinds.map(
        (v) =>
          `${v ? `The $${v}$ terms` : "The numbers"}: $${at(first, v) / 10} ${at(second, v) > 0 ? "-" : "+"} ${Math.abs(at(second, v)) / 10} = ${at(right, v) / 10}$.`,
      ),
      `The result is ${m(right)}.`,
    ],
  });
}

function product(r: Random) {
  const [x, y] = pick(r, LETTERS);
  const p = r(1, 2) === 1 ? `${x}^2` : x;
  const squared = p === x ? `${x}^2` : `${x}^4`;
  const mixed = `${p}${y}`;
  const [a, b, c, d] = [10 * r(1, 6), nz(r, 7), 10 * r(1, 6), nz(r, 7)];
  const first: Term[] = [
    [a, p],
    [b, y],
  ];
  const second: Term[] = [
    [c, p],
    [d, y],
  ];
  const [aa, outer, inner, bb] = [a * c, a * d, b * c, b * d].map(
    (v) => v / 10,
  ) as [number, number, number, number];
  need(outer + inner !== 0 && outer !== inner);
  const make = (h: number, mid: number, t: number): Term[] => [
    [h, squared],
    [mid, mixed],
    [t, `${y}^2`],
  ];
  const right = make(aa, outer + inner, bb);
  const wrong: Wrong[] = [
    {
      label: m([
        [aa, squared],
        [bb, `${y}^2`],
      ]),
      feedback:
        "This multiplies the first terms and the last terms only. Each term must also multiply the other term in the second parentheses.",
    },
    {
      label: m(make(aa, outer - inner, bb)),
      feedback: `Check the sign of $${tex([[b, y]])}$ times $${tex([[c, p]])}$.`,
    },
    {
      label: m(make(aa, outer + inner, -bb)),
      feedback: `Check the sign of $${tex([[b, y]])}$ times $${tex([[d, y]])}$.`,
    },
    {
      label: m(make(aa, outer, bb)),
      feedback: `The product of $${tex([[b, y]])}$ and $${tex([[c, p]])}$ was left out.`,
    },
    {
      label: m(make(a + c, outer + inner, bb)),
      feedback: `$${tex([[a, p]])}$ times $${tex([[c, p]])}$ multiplies the numbers. It does not add them.`,
    },
    {
      label: m(make(aa, inner - outer, -bb)),
      feedback: `Check the signs of the products with $${tex([[d, y]])}$.`,
    },
  ];
  return choiceTask(r, {
    prompt: `Which expression is equivalent to $(${tex(first)})(${tex(second)})$?`,
    correct: m(right),
    wrong,
    hint: `Each term of $${tex(first)}$ multiplies each term of $${tex(second)}$. That makes four products. Which two of them have both letters?`,
    explanation: [
      `Multiply each term of the first by each term of the second.`,
      `$${tex([[a, p]])}$ times each term gives $${tex([
        [aa, squared],
        [outer, mixed],
      ])}$.`,
      `$${tex([[b, y]])}$ times each term gives $${tex([
        [inner, mixed],
        [bb, `${y}^2`],
      ])}$.`,
      `The two $${mixed}$ terms are alike: $${outer / 10} ${inner < 0 ? "-" : "+"} ${Math.abs(inner) / 10} = ${(outer + inner) / 10}$. The product is ${m(right)}.`,
    ],
  });
}

export const twoLetterTasks: Record<string, TestGapEntry> = {
  "polynomial-addition": {
    since: 2,
    tasks: ["two-letter-like-terms", "two-letter-multipliers"],
    capabilities: ["single-choice-v1"],
    build: (r, task) =>
      drawn(r, task === "two-letter-like-terms" ? likeTerms : scaledBinomials),
  },
  "polynomial-subtraction": {
    since: 2,
    tasks: ["two-letter-difference"],
    capabilities: ["single-choice-v1"],
    build: (r) => drawn(r, difference),
  },
  "polynomial-multiplication": {
    since: 2,
    tasks: ["two-letter-product"],
    capabilities: ["single-choice-v1"],
    build: (r) => drawn(r, product),
  },
};
