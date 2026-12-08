import { term as bare } from "./agreement";
import { pick, type ClauseExtension, type ClauseSurface } from "./clause-kit";
import { explainedChoice } from "./right-triangle-test-clauses";
import { wordingSince, type Random } from "./variation/axes";
import { shuffle } from "./distribution-practice";

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
const term = (n: number) => `${n === 1 ? "" : n === -1 ? "-" : n}x`;
const signed = (n: number, variable = false) =>
  `${n < 0 ? " - " : " + "}${variable ? term(Math.abs(n)) : Math.abs(n)}`;
const linear = (a: number, b: number) =>
  `${term(a)}${b === 0 ? "" : signed(b)}`;
const fraction = (n: number, d: number) =>
  `${n < 0 ? "-" : ""}\\frac{${Math.abs(n)}}{${d}}`;
export interface PairModel {
  numerator: number;
  denominator: number;
  xCoefficient: number;
  constant: number;
  likeTerms: number[];
  extraConstant?: number;
}

/** Exact coefficient maps: every operation here is integral after distribution. */
export function expandPair(m: PairModel) {
  const {
    numerator: n,
    denominator: d,
    xCoefficient: a,
    constant: b,
    likeTerms: terms,
  } = m;
  const coefficient = (n * a) / d + terms.reduce((s, t) => s + t, 0);
  const constant = (n * b) / d + (m.extraConstant ?? 0);
  return {
    coefficient,
    constant,
    expression: `${fraction(n, d)}(${linear(a, b)})${terms.map((t) => signed(t, true)).join("")}${m.extraConstant ? signed(m.extraConstant) : ""}`,
    simplified: linear(coefficient, constant),
  };
}

/** Sign, denominator and like-term count are the visible form. A wrong pair
 * copies them so none of those features belongs to the correct choice alone. */
function draw(
  r: Random,
  match?: { denominator: number; negative: boolean; likeCount: number },
) {
  for (;;) {
    const denominator = match?.denominator ?? pick(r, [2, 3, 4, 5, 8]);
    const sign = match ? (match.negative ? -1 : 1) : pick(r, [-1, 1]);
    const numerator = r(1, denominator - 1) * sign;
    if (gcd(numerator, denominator) !== 1) continue;
    const m: PairModel = {
      numerator,
      denominator,
      xCoefficient: denominator * r(1, Math.floor(40 / denominator)),
      constant:
        denominator * r(1, Math.floor(40 / denominator)) * pick(r, [-1, 1]),
      likeTerms: Array.from(
        { length: match?.likeCount ?? r(1, 4) },
        () => r(1, 8) * pick(r, [-1, 1]),
      ),
      extraConstant: r(1, 8) * pick(r, [-1, 1]),
    };
    const expanded = expandPair(m);
    if (
      expanded.coefficient === 0 ||
      expanded.constant === 0 ||
      Math.abs(expanded.coefficient) > 40 ||
      Math.abs(expanded.constant) > 40
    )
      continue;
    return { ...m, ...expanded, innerConstant: m.constant };
  }
}

export function fractionalExpressionPairs(r: Random): ClauseSurface {
  const correct = draw(r);
  const pair = (left: string, right: string) =>
    `${left}\\quad\\text{and}\\quad ${right}`;
  const correctLabel = pair(correct.expression, correct.simplified);
  const form = {
    denominator: correct.denominator,
    negative: correct.numerator < 0,
    likeCount: correct.likeTerms.length,
  };
  const wrong: [string, string][] = [];
  // Independent pairs keep the wrong answers from differing in only one place.
  // Each one still copies the correct pair's sign, denominator and term count.
  // Some named errors cannot produce that sign, so try the next error.
  for (const error of shuffle(r, [
    "partial-distribution",
    "multiply-like-terms",
    "unlike-terms",
    "cancel-sum",
  ])) {
    if (wrong.length === 3) break;
    for (let attempt = 0; attempt < 4000; attempt++) {
      const m = draw(r, form);
      let a = m.coefficient,
        b = m.constant,
        feedback: string;
      if (error === "partial-distribution") {
        b = m.innerConstant + m.extraConstant!;
        feedback = `In this pair, $${fraction(m.numerator, m.denominator)}$ must multiply the constant as well as the variable term.`;
      } else if (error === "multiply-like-terms") {
        a =
          ((m.numerator * m.xCoefficient) / m.denominator) *
          m.likeTerms.reduce((p, t) => p * t, 1);
        feedback =
          "Like terms are added by adding their coefficients, the numbers multiplying the variable. Multiplying those coefficients changes the expression.";
      } else if (error === "cancel-sum") {
        a =
          m.numerator * m.xCoefficient +
          m.likeTerms.reduce((sum, n) => sum + n, 0);
        feedback =
          "The denominator divides the entire sum in the parentheses. Canceling it from just the constant leaves the variable term too large in magnitude.";
      } else {
        a += (m.numerator * m.innerConstant) / m.denominator;
        b = m.extraConstant!;
        feedback =
          "A constant and a variable term are unlike terms. Adding the constant to the variable's coefficient changes the value.";
      }
      if (
        a === 0 ||
        b === 0 ||
        Math.sign(a) !== Math.sign(correct.coefficient) ||
        Math.abs(a) > 40 ||
        Math.abs(b) > 40 ||
        (a === m.coefficient && b === m.constant)
      )
        continue;
      const label = pair(m.expression, linear(a, b));
      if (label === correctLabel || wrong.some(([s]) => s === label)) continue;
      wrong.push([label, feedback]);
      break;
    }
  }
  if (wrong.length !== 3)
    throw new Error("Could not build three form-matched expression pairs");
  return explainedChoice(
    r,
    {
      prompt:
        "Which pair contains expressions that are equivalent for every real value of $x$?",
      hint: "For each pair, multiply the fraction by both terms inside its parentheses. Then combine terms containing $x$ separately from constants.",
      explanation: [
        "Equivalent expressions have the same value for every input. Distribute the fraction to both terms, then add the coefficients of like terms.",
        `For $${correct.expression}$, the variable coefficient is $${fraction(correct.numerator, correct.denominator)}\\cdot ${correct.xCoefficient}${correct.likeTerms.map((t) => signed(t)).join("")}=${correct.coefficient}$.`,
        `The constant is $${fraction(correct.numerator, correct.denominator)}\\cdot ${wordingSince(3) ? bare(correct.innerConstant) : `(${correct.innerConstant})`}${signed(correct.extraConstant!)}=${correct.constant}$. Thus the expression equals $${correct.simplified}$.`,
        "Compare both coefficients in every pair. Matching at just one input does not prove that two expressions are equivalent.",
      ],
    },
    pair(correct.expression, correct.simplified),
    wrong,
  );
}

export const fractionalExpressionPairExtensions: Record<
  string,
  ClauseExtension
> = {
  "equivalent-expressions-check": {
    variants: ["fractional-expression-pairs"],
    capability: "single-choice-v1",
    // Version 3 prints a positive factor bare. The variants arrived at 2.
    since: 2,
    wording: 1,
    build: fractionalExpressionPairs,
  },
};
