import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { chooseAxes, defineAxis } from "./variation/axes";

type Q = { n: number; d: number };
type Expression = Map<number, Q>;
type Random = (low: number, high: number) => number;
type Case = {
  prompt: string;
  value: Expression;
  explanation: string[];
  tags: string[];
  key: string;
};
const gcd = (a: number, b: number): number => {
  while (b) [a, b] = [b, a % b];
  return Math.abs(a);
};
function q(n: number, d = 1): Q {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || d === 0)
    throw new Error("Expected exact rational arithmetic");
  if (d < 0) [n, d] = [-n, -d];
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}
const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
const number = (a: Q) => (a.d === 1 ? String(a.n) : `\\frac{${a.n}}{${a.d}}`);
/** Prime exponents split into pairs outside the root and single factors inside. */
function root(n: number): [number, number] {
  if (!Number.isSafeInteger(n) || n < 0)
    throw new Error("Expected a nonnegative integer radicand");
  if (n === 0) return [0, 1];
  let outside = 1,
    inside = 1,
    remaining = n;
  for (let p = 2; p * p <= remaining; p++) {
    let exponent = 0;
    while (remaining % p === 0) {
      remaining /= p;
      exponent++;
    }
    outside *= p ** Math.floor(exponent / 2);
    if (exponent % 2) inside *= p;
  }
  return [outside, inside * remaining];
}
function term(coefficient: Q, radicand: number): Expression {
  const [outside, inside] = root(radicand);
  return coefficient.n === 0 || outside === 0
    ? new Map()
    : new Map([[inside, q(coefficient.n * outside, coefficient.d)]]);
}
function sum(a: Expression, b: Expression): Expression {
  const result = new Map(a);
  for (const [r, c] of b) {
    const value = add(result.get(r) ?? q(0), c);
    if (value.n) result.set(r, value);
    else result.delete(r);
  }
  return result;
}
function text(value: Expression): string {
  const terms = [...value].sort(([a], [b]) => a - b);
  if (!terms.length) return "0";
  return terms
    .map(([r, c], i) => {
      const sign = c.n < 0 ? (i ? " - " : "-") : i ? " + " : "";
      const magnitude = q(Math.abs(c.n), c.d);
      const coefficient =
        r !== 1 && magnitude.n === magnitude.d ? "" : number(magnitude);
      return sign + coefficient + (r === 1 ? "" : `\\sqrt{${r}}`);
    })
    .join("");
}
const rawTerm = (a: number, n: number) =>
  `${a === 1 ? "" : a === -1 ? "-" : a}\\sqrt{${n}}`;
const nonzero = (r: Random, maximum: number) => {
  const n = r(1, maximum);
  return r(0, 1) ? n : -n;
};
function random(id: string, seed: string): Random {
  let counter = 0;
  return (low, high) => {
    const span = high - low + 1,
      limit = Math.floor(0x100000000 / span) * span;
    let value: number;
    do {
      value = createHash("sha256")
        .update(JSON.stringify([id, 1, seed, counter++]))
        .digest()
        .readUInt32BE(0);
    } while (value >= limit);
    return low + (value % span);
  };
}
const descriptions = [
  [
    "simplify-square-root",
    "Simplify a square root",
    "Extract square factors and give an exact square-root expression.",
  ],
  [
    "combine-square-roots",
    "Add and subtract square roots",
    "Simplify radical terms, then combine terms with the same radical part.",
  ],
  [
    "multiply-square-roots",
    "Multiply square roots",
    "Multiply signed coefficients and nonnegative radicands, then simplify.",
  ],
  [
    "rationalize-radical-denominator",
    "Rationalize a denominator",
    "Remove a square root from a denominator using an equivalent fraction: a single root, or a whole number plus or minus a root.",
  ],
] as const;
export const radicalTemplates: readonly TemplateMetadata[] = descriptions.map(
  ([id, title, description]) => ({
    id,
    title,
    description,
    skillId: "rational-exponents",
    gradeBand: "9–12",
    requiredResponseCapability: "single-choice-v1",
    ...(id === "rationalize-radical-denominator"
      ? { version: 2, reprintsFrom: 1 }
      : { version: 1 }),
  }),
);
const hints: Record<string, string> = {
  "simplify-square-root":
    "A square root is the nonnegative number whose square is the radicand. Find a square factor of the radicand and take its square root outside the radical sign.",
  "combine-square-roots":
    "Simplify each square root first. Terms with the same remaining square root have like radical parts: add or subtract their coefficients, keeping that root. Unlike radical parts remain separate.",
  "multiply-square-roots":
    "Multiply the coefficients, including their signs. For nonnegative radicands, multiply the numbers under the roots. Extract every square factor from the resulting radicand.",
  "rationalize-radical-denominator":
    "Simplify the denominator's square root first. Multiply the numerator and denominator by its remaining square root. Their quotient stays unchanged because the multiplying fraction equals 1.",
};
/** The first move for these givens (the case key holds them). */
function instanceHint(id: string, key: number | number[]): string {
  const g = typeof key === "number" ? [key] : key;
  const show = (n: number) => (n < 0 ? `(−${-n})` : `${n}`);
  if (id === "simplify-square-root")
    return `Find the largest perfect square that divides ${g[0]}: try 4, 9, 16, 25 and so on. Its square root comes outside the radical sign.`;
  if (id === "combine-square-roots")
    return `Simplify √${g[1]} and √${g[3]} first, taking out every square factor. Then add or subtract only the terms left with the same root.`;
  if (id === "multiply-square-roots")
    return `Multiply the coefficients, ${show(g[0]!)} × ${show(g[2]!)}, and the numbers under the roots, ${g[1]} × ${g[3]}. Then take every square factor out of the new root.`;
  return `Simplify √${g[2]} in the denominator first. Then multiply the top and the bottom by the square root that is left.`;
}
function simplifyCase(r: Random, zero = false, given?: number): Case {
  const n = given ?? (zero ? 0 : r(0, 400)),
    [a, b] = root(n),
    value = term(q(1), n),
    answer = text(value);
  const explanation =
    n === 0
      ? [
          "The square root means the nonnegative number whose square is the radicand.",
          "$0 \\times 0 = 0$, so $\\sqrt{0} = 0$.",
        ]
      : a === 1
        ? [
            `The positive integer ${n} has no square factor greater than 1.`,
            n === 1
              ? "$\\sqrt{1} = 1$ because $1 \\times 1 = 1$."
              : `$\\sqrt{${n}}$ is already in simplest radical form.`,
            `Check: $${answer} \\times ${answer} = ${n}$. The root is nonnegative.`,
          ]
        : [
            `The square root of a number is the nonnegative number that, times itself, gives it. The number under the root sign is the radicand, here ${n}.`,
            `In simplest form, no perfect square greater than 1 (such as 4, 9, 16, 25) divides the number left under the root. Find the largest perfect square that divides ${n}: $${n} = ${a * a} \\times ${b}$.`,
            `For numbers that are 0 or more, the square root of a product is the product of the square roots, so the roots can be taken separately: $\\sqrt{${n}} = \\sqrt{${a * a}}\\sqrt{${b}} = ${answer}$.`,
            b === 1
              ? `$\\sqrt{${a * a}}$ is ${a} because ${a} × ${a} = ${a * a}, and $\\sqrt{1} = 1$, so no root is left.`
              : `$\\sqrt{${a * a}}$ is ${a} because ${a} × ${a} = ${a * a}. The ${b} has no square factor greater than 1, so it stays under the root.`,
            `Check: $${answer} \\times ${answer} = ${n}$. In simplest form, $\\sqrt{${n}}$ is $${answer}$.`,
          ];
  return {
    prompt: `Simplify $\\sqrt{${n}}$.`,
    value,
    explanation,
    tags: [
      n === 0
        ? "zero"
        : b === 1
          ? "perfect-square"
          : a === 1
            ? "square-free"
            : "extract-square",
      ...(a >= 3 && b !== 1 ? ["larger-square-factor"] : []),
    ],
    key: String(n),
  };
}
const bases = [1, 2, 3, 5, 6, 7, 10, 11];
function combineCase(
  r: Random,
  cancellation = false,
  given?: [number, number, number, number],
): Case {
  const mode = cancellation ? 0 : r(0, 3);
  let a: number, b: number, m: number, n: number;
  if (mode <= 1) {
    const base = bases[r(0, bases.length - 1)]!,
      maximum = Math.floor(Math.sqrt(200 / base));
    const u = r(1, Math.min(6, maximum)),
      v = r(1, Math.min(6, maximum));
    m = base * u * u;
    n = base * v * v;
    a = nonzero(r, 6);
    b = nonzero(r, 6);
    if (cancellation) {
      a = v / gcd(u, v);
      b = -u / gcd(u, v);
    }
  } else {
    a = nonzero(r, 6);
    b = nonzero(r, 6);
    m = r(1, 200);
    n = r(1, 200);
  }
  if (given) [a, m, b, n] = given;
  const first = term(q(a), m),
    second = term(q(b), n),
    value = sum(first, second);
  const [um, rm] = root(m),
    [un, rn] = root(n);
  const opening = `${rawTerm(a, m)} ${b < 0 ? "-" : "+"} ${rawTerm(Math.abs(b), n)}`;
  const explanation = [
    "Square roots combine like terms only when the numbers under the root, the radicands, match. Then add the numbers in front, as with $3x + 2x$.",
    "So first simplify each root: take every perfect square factor (4, 9, 16, …) out from under the root sign.",
    um === 1 && m > 1
      ? `First term: ${m} has no perfect square factor greater than 1, so $${rawTerm(a, m)}$ is already simplest.`
      : `First term: $${rawTerm(a, m)} = ${text(first)}$.`,
    un === 1 && n > 1
      ? `Second term, with its sign: ${n} has no perfect square factor greater than 1, so $${rawTerm(b, n)}$ is already simplest.`
      : `Second term, with its sign: $${rawTerm(b, n)} = ${text(second)}$.`,
    rm === rn
      ? `The radical parts match. Add the signed coefficients: $${a * um} ${b * un < 0 ? "-" : "+"} ${Math.abs(b * un)} = ${a * um + b * un}$. Thus $${opening} = ${text(value)}$.`
      : `The simplified terms have different radical parts, so they remain separate: $${opening} = ${text(value)}$.`,
    value.size === 0
      ? "Equal terms with opposite signs cancel. Their sum is 0."
      : rm === rn
        ? rm === 1
          ? "Both simplified terms are integers."
          : `The coefficient counts copies of $\\sqrt{${rm}}$; the radicand stays ${rm}.`
        : "Addition and subtraction do not combine different numbers under a square-root sign.",
  ];
  return {
    prompt: `Simplify $${opening}$.`,
    value,
    explanation,
    tags: [
      rm === rn ? "like-roots" : "unlike-roots",
      ...(value.size === 0 ? ["zero"] : []),
      ...(value.size === 1 && value.has(1) ? ["rational-result"] : []),
      ...(rm === 1 || rn === 1 ? ["perfect-square-term"] : []),
      ...(um > 1 || un > 1 ? ["extract-first"] : []),
      b < 0 ? "subtraction" : "addition",
      ...(a < 0 ? ["negative-leading"] : []),
    ],
    key: JSON.stringify([a, m, b, n]),
  };
}
function multiplyCase(
  r: Random,
  given?: [number, number, number, number],
): Case {
  const [a, m, b, n] = given ?? [
    nonzero(r, 6),
    r(1, 100),
    nonzero(r, 6),
    r(1, 100),
  ];
  const product = a * b;
  const [factor, remaining] = root(m * n),
    value = term(q(product), m * n),
    source = `(${rawTerm(a, m)})(${rawTerm(b, n)})`;
  const explanation = [
    "Each term is a coefficient, the number in front, times a square root. Multiply the coefficients together and the roots together.",
    `Multiply the coefficients, keeping their signs: $${a < 0 ? `(${a})` : a} \\times ${b < 0 ? `(${b})` : b} = ${product}$.`,
    `The root of one number times the root of another is the root of their product, so $\\sqrt{${m}}\\sqrt{${n}} = \\sqrt{${m * n}}$.`,
    factor === 1
      ? `Look for a perfect square factor (4, 9, 16, …) in ${m * n}. There is none, so the root stays as it is.`
      : `Take out the largest perfect square factor: $${m * n} = ${factor * factor} \\times ${remaining}$, and $\\sqrt{${factor * factor}} = ${factor}$. So $${rawTerm(product, m * n)} = ${text(value)}$.`,
    `The simplified product is $${source} = ${text(value)}$.`,
  ];
  return {
    prompt: `Simplify $${source}$.`,
    value,
    explanation,
    tags: [
      product < 0 ? "negative-product" : "positive-product",
      remaining === 1 ? "rational-product" : "irrational-product",
      ...(factor > 1 ? ["extract-product"] : []),
      ...(a < 0 && b < 0 ? ["two-negatives"] : []),
    ],
    key: JSON.stringify([a, m, b, n]),
  };
}
function rationalizeCase(r: Random, given?: [number, number, number]): Case {
  const a = given?.[0] ?? nonzero(r, 12),
    b = given?.[1] ?? r(1, 6);
  let n: number, factor: number, remaining: number;
  do {
    n = given?.[2] ?? r(2, 100);
    [factor, remaining] = root(n);
  } while (remaining === 1);
  const denominatorCoefficient = b * factor,
    value = term(q(a, denominatorCoefficient * remaining), remaining);
  const denominator = rawTerm(b, n),
    simplifiedDenominator = rawTerm(denominatorCoefficient, remaining);
  const source = `\\frac{${a}}{${denominator}}`;
  const coefficient = q(a, denominatorCoefficient * remaining);
  const explanation = [
    "Rationalizing the denominator means rewriting the fraction so no square root is left in its bottom, the denominator.",
    factor === 1
      ? `The root in the denominator, $\\sqrt{${n}}$, has no perfect square factor greater than 1 to take out, so it is already simple.`
      : `First simplify the root in the denominator: $\\sqrt{${n}} = ${text(term(q(1), n))}$. The denominator is $${denominator} = ${simplifiedDenominator}$.`,
    `Multiply the top and the bottom by $\\sqrt{${remaining}}$. That multiplies the fraction by $\\frac{\\sqrt{${remaining}}}{\\sqrt{${remaining}}} = 1$, so its value does not change.`,
    `In the bottom, $\\sqrt{${remaining}} \\times \\sqrt{${remaining}} = ${remaining}$, a whole number, so the root is gone.`,
    `$${source} = \\frac{${rawTerm(a, remaining)}}{${denominatorCoefficient * remaining}} = ${text(value)}$. The denominator is rational and the coefficient is reduced.`,
    `Check by multiplying by the original denominator: $(${text(value)})(${denominator}) = ${a}$.`,
  ];
  return {
    // No period after the closing math: the engine drops it from a current
    // version's prompt only, and version 1 must keep replaying without it.
    prompt: `Rationalize the denominator and simplify $${source}$`,
    value,
    explanation,
    tags: [
      a < 0 ? "negative-numerator" : "positive-numerator",
      factor > 1 ? "simplify-denominator" : "square-free-denominator",
      coefficient.d === 1 ? "integer-coefficient" : "fraction-coefficient",
      ...(gcd(Math.abs(a), denominatorCoefficient * remaining) > 1
        ? ["reduce-fraction"]
        : []),
    ],
    key: JSON.stringify([a, b, n]),
  };
}
/** From version 2 the denominator may be a whole number plus or minus a root. */
const denominatorAxes = {
  denominator: defineAxis("denominator", ["single-root", "binomial"] as const, {
    since: 2,
    weights: [2, 1],
  }),
};
/** k/(p ± √n) with p² > n, cleared by the conjugate p ∓ √n. */
function binomialCase(
  id: string,
  skillId: string,
  seed: string,
  r: Random,
): { problem: GeneratedProblem; tags: string[]; caseKey: string } {
  const expression = (whole: Q, onRoot: Q, n: number) =>
    sum(term(whole, 1), term(onRoot, n));
  let k: number, p: number, n: number, bottom: number;
  let s: number;
  let labels: { value: string; feedback?: string }[];
  do {
    k = r(1, 24);
    p = r(2, 7);
    n = r(2, 30);
    s = r(0, 1) ? 1 : -1;
    bottom = p * p - n;
    labels = [];
    if (bottom < 1 || root(n)[0] !== 1 || q(k, bottom).d > 3) continue;
    // A top equal to the cleared bottom leaves the conjugate itself as the
    // answer, and the hint names the conjugate.
    if (k === bottom) continue;
    const plusRoot = p * p + n;
    labels = [
      { value: text(expression(q(k * p, bottom), q(-s * k, bottom), n)) },
      {
        value: text(expression(q(k * p, plusRoot), q(-s * k, plusRoot), n)),
        feedback: `The bottom becomes $${p} \\times ${p} - ${n} = ${bottom}$. The root is squared with a minus sign, so ${n} is subtracted, not added.`,
      },
      {
        value: text(expression(q(k * p, bottom), q(s * k, bottom), n)),
        feedback: `The top is multiplied by $${p} ${s > 0 ? "-" : "+"} \\sqrt{${n}}$, the binomial with the opposite sign, so the root in the answer has that sign too.`,
      },
      {
        value: text(expression(q(k, p), q(s * k, n), n)),
        feedback:
          "A fraction cannot be split over the two terms of its bottom. Multiply the top and the bottom by the same binomial instead.",
      },
    ];
  } while (new Set(labels.map((c) => c.value)).size !== 4);
  const given = `${p} ${s > 0 ? "+" : "-"} \\sqrt{${n}}`,
    conjugate = `${p} ${s > 0 ? "-" : "+"} \\sqrt{${n}}`,
    source = `\\frac{${k}}{${given}}`,
    correct = labels[0]!.value;
  const options = shuffle([...labels], r).map((c, i) => ({
    ...c,
    id: `option-${"abcd"[i]}`,
    label: `$${c.value}$`,
  }));
  const answer = options.find((c) => c.value === correct)!.id;
  const problem: GeneratedProblem = {
    public: {
      id: createHash("sha256")
        .update(JSON.stringify([id, 1, seed]))
        .digest("hex"),
      templateId: id,
      templateVersion: 1,
      seed,
      skillId,
      prompt: `Rationalize the denominator and simplify $${source}$`,
      response: {
        kind: "choice",
        label: "Simplified expression",
        options: options.map(({ id, label }) => ({ id, label })),
      },
    },
    answer,
    hint: `Multiplying the bottom by $\\sqrt{${n}}$ alone would leave a root in the first term. Multiply the top and the bottom by $${conjugate}$ instead, so that the root terms in the bottom cancel.`,
    explanation: [
      "Rationalizing the denominator means rewriting the fraction so no square root is left in its bottom, the denominator.",
      `The conjugate of $${given}$ is $${conjugate}$: the same two terms with the opposite sign between them. Multiply the top and the bottom by it. That multiplies the fraction by 1, so its value does not change.`,
      `In the bottom, the two products with one root have opposite signs, so they cancel: $(${given})(${conjugate}) = ${p} \\times ${p} - ${n} = ${bottom}$.`,
      `$${source} = \\frac{${k}(${conjugate})}{${bottom}} = ${correct}$. The denominator is rational and the coefficients are reduced.`,
      `Check by multiplying by the original denominator: $(${correct})(${given}) = ${k}$.`,
    ],
    choiceFeedback: Object.fromEntries(
      options.filter((c) => c.feedback).map((c) => [c.id, c.feedback!]),
    ),
    variant: {
      id: "binomial-denominator",
      axes: { denominator: "binomial" },
    },
  };
  return {
    problem,
    tags: ["binomial-denominator", "positive-numerator"],
    caseKey: JSON.stringify([k, p, s, n]),
  };
}
function shuffle<T>(values: T[], r: Random): T[] {
  for (let i = values.length - 1; i > 0; i--) {
    const j = r(0, i);
    [values[i], values[j]] = [values[j]!, values[i]!];
  }
  return values;
}
export function radicalPrintCase(
  id: string,
  seed: string,
): { problem: GeneratedProblem; tags: string[]; caseKey: string } {
  const metadata = radicalTemplates.find((t) => t.id === id);
  if (!metadata) throw new Error(`Unknown radical template ${id}`);
  if (typeof seed !== "string" || !seed.length || seed.length > 128)
    throw new Error("Seed must contain 1–128 characters");
  const r = random(id, seed);
  if (
    id === "rationalize-radical-denominator" &&
    chooseAxes(id, seed, denominatorAxes).denominator === "binomial"
  )
    return binomialCase(id, metadata.skillId, seed, r);
  const create = (zero = false): Case =>
    id === "simplify-square-root"
      ? simplifyCase(r, zero)
      : id === "combine-square-roots"
        ? combineCase(r, zero)
        : id === "multiply-square-roots"
          ? multiplyCase(r)
          : rationalizeCase(r);
  // Each support/sign group contains multiple coefficients. Matching the radical
  // part or its sign cannot identify a nonzero answer without coefficient work.
  const support = (c: Case) =>
    [...c.value]
      .sort(([a], [b]) => a - b)
      .map(
        ([radicand, coefficient]) => `${radicand}:${Math.sign(coefficient.n)}`,
      )
      .join(",");
  const sibling = (first: Case): Case => {
    if (id === "simplify-square-root") {
      const [, inside] = root(Number(first.key));
      const coefficient = r(1, Math.floor(Math.sqrt(400 / inside)));
      return simplifyCase(r, false, coefficient * coefficient * inside);
    }
    const givens = JSON.parse(first.key) as number[];
    if (id === "combine-square-roots")
      return combineCase(r, false, [
        nonzero(r, 6),
        givens[1]!,
        nonzero(r, 6),
        givens[3]!,
      ]);
    if (id === "multiply-square-roots")
      return multiplyCase(r, [
        nonzero(r, 6),
        givens[1]!,
        nonzero(r, 6),
        givens[3]!,
      ]);
    return rationalizeCase(r, [nonzero(r, 12), r(1, 6), givens[2]!]);
  };
  const candidates: Case[] = [];
  const zeroCohort =
    (id === "simplify-square-root" || id === "combine-square-roots") &&
    r(0, 3) === 0;
  if (zeroCohort) candidates.push(create(true));
  const groupSize = zeroCohort ? 3 : 2;
  for (let attempts = 0; candidates.length < 4 && attempts < 256; attempts++) {
    const first = create();
    if (
      !first.value.size ||
      candidates.some((c) => support(c) === support(first))
    )
      continue;
    if (
      id === "simplify-square-root" &&
      root(Number(first.key))[1] * groupSize ** 2 > 400
    )
      continue;
    const group = [first];
    for (let trial = 0; group.length < groupSize && trial < 256; trial++) {
      const candidate = sibling(first);
      if (
        support(candidate) === support(first) &&
        group.every((c) => text(c.value) !== text(candidate.value))
      )
        group.push(candidate);
    }
    if (group.length === groupSize) candidates.push(...group);
  }
  if (candidates.length !== 4)
    throw new Error("Could not form distinct exact radical choices");
  // Select only after the entire answer cohort is fixed: every candidate is equally likely.
  const target = candidates[r(0, 3)]!,
    correct = text(target.value);
  const choices = shuffle(
    candidates.map((c) => text(c.value)),
    r,
  ).map((value, i) => ({
    id: `option-${"abcd"[i]}`,
    label: /^-?\d+$/.test(value) ? value : `$${value}$`,
  }));
  const answer = choices.find(
    (c) => c.label === (/^-?\d+$/.test(correct) ? correct : `$${correct}$`),
  )!.id;
  const problem: GeneratedProblem = {
    public: {
      id: createHash("sha256")
        .update(JSON.stringify([id, 1, seed]))
        .digest("hex"),
      templateId: id,
      templateVersion: 1,
      seed,
      skillId: metadata.skillId,
      prompt: target.prompt,
      response: {
        kind: "choice",
        label: "Simplified expression",
        options: choices,
      },
    },
    answer,
    hint: instanceHint(id, JSON.parse(target.key) as number | number[]),
    explanation: target.explanation,
    choiceFeedback: Object.fromEntries(
      choices
        .filter((c) => c.id !== answer)
        .map((c) => [
          c.id,
          `${hints[id]} For these givens, the exact simplified expression is $${correct}$.`,
        ]),
    ),
  };
  return {
    problem,
    tags: [
      ...target.tags,
      ...(candidates.some((c) => c.value.size === 0) ? ["zero-option"] : []),
    ],
    caseKey: target.key,
  };
}
export function generateRadicalProblem(
  id: string,
  seed: string,
): GeneratedProblem {
  return radicalPrintCase(id, seed).problem;
}
