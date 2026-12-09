import type { Random } from "./distribution-practice";
import { choiceSurface, type ChoiceOption } from "./chain-kit";

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

type Rat = { n: number; d: number };
const rat = (n: number, d = 1): Rat => {
  const sign = d < 0 ? -1 : 1;
  n *= sign;
  d = Math.abs(d) || 1;
  const g = gcd(n, d) || 1;
  return { n: n / g, d: d / g };
};
const addR = (a: Rat, b: Rat): Rat => rat(a.n * b.d + b.n * a.d, a.d * b.d);
const mulR = (a: Rat, b: Rat): Rat => rat(a.n * b.n, a.d * b.d);
const eqR = (a: Rat, b: Rat) => a.n === b.n && a.d === b.d;

/** Sparse polynomial, low degree to high, rational coefficients. */
type Poly = Rat[];
const poly = (coefs: Rat[]): Poly => {
  const out = coefs.map((c) => rat(c.n, c.d));
  while (out.length > 1 && out[out.length - 1]!.n === 0) out.pop();
  return out;
};
const scale = (p: Poly, k: Rat): Poly => poly(p.map((c) => mulR(c, k)));
const shift = (p: Poly, exp: number): Poly =>
  poly([...Array.from({ length: exp }, () => rat(0)), ...p]);
function mulP(a: Poly, b: Poly): Poly {
  const out = Array.from({ length: a.length + b.length - 1 }, () => rat(0));
  a.forEach((c, i) =>
    b.forEach((d, j) => {
      out[i + j] = addR(out[i + j]!, mulR(c, d));
    }),
  );
  return poly(out);
}
const sameP = (a: Poly, b: Poly) =>
  a.length === b.length && a.every((c, i) => eqR(c, b[i]!));

const fracTex = (n: number, d: number) => {
  const f = rat(n, d);
  if (f.d === 1) return String(f.n);
  return f.n < 0
    ? `-\\frac{${-f.n}}{${f.d}}`
    : `\\frac{${f.n}}{${f.d}}`;
};

const coefBody = (c: number, body: string) =>
  c === 1 ? body : c === -1 ? `-${body}` : `${c}${body}`;

const lin = (a: number, b: number, sign: "+" | "-") => {
  const lead = a === 1 ? "x" : `${a}x`;
  return `(${lead} ${sign} ${b})`;
};

export type QuarticStatement = {
  tex: string;
  holds: boolean;
  value: Poly;
  /** Why a learner would accept or reject this form. */
  note: string;
};

export type QuarticSubset = {
  expr: string;
  target: Poly;
  statements: QuarticStatement[];
  trueIndex: number[];
};

const ROMAN = ["I", "II", "III", "IV"] as const;

export function subsetLabel(indexes: number[]): string {
  const names = [...indexes].sort((a, b) => a - b).map((i) => ROMAN[i]!);
  if (names.length === 1) return `${names[0]}, only`;
  if (names.length === 2) return `${names[0]} and ${names[1]}, only`;
  if (names.length === 3)
    return `${names[0]}, ${names[1]}, and ${names[2]}, only`;
  return "I, II, III, and IV";
}

/** Roman numerals in a sentence: "I and III", "I, II, and IV". */
function namesOf(indexes: number[]): string {
  const names = [...indexes].sort((a, b) => a - b).map((i) => ROMAN[i]!);
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

function shuffled<T>(r: Random, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = r(0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * A quartic binomial c x^2 ((a x)^2 - b^2) and four proposed factorizations,
 * two or three of them equivalent, one of them using fractional linear factors.
 */
export function drawQuarticSubset(r: Random): QuarticSubset | null {
  const a = r(2, 8);
  const b = r(1, 8);
  const c = r(1, 9);
  if (a === b || b % a === 0) return null;
  const lead = c * a * a;
  const rest = c * b * b;
  const target = poly([rat(0), rat(0), rat(-rest), rat(0), rat(lead)]);
  const xPow = (exp: number, coef: Rat = rat(1)): Poly => {
    const row = Array.from({ length: exp + 1 }, () => rat(0));
    row[exp] = coef;
    return row;
  };
  const sumP = (p: Poly, q: Poly): Poly =>
    poly(
      Array.from({ length: Math.max(p.length, q.length) }, (_, i) =>
        addR(p[i] ?? rat(0), q[i] ?? rat(0)),
      ),
    );
  const times = (k: number, p: Poly) => scale(p, rat(k));
  const pair = (left: Poly, right: Poly, k = 1, exp = 0) =>
    times(k, shift(mulP(left, right), exp));
  const ax = xPow(1, rat(a));
  const bx = xPow(1, rat(b));
  const ax2 = xPow(2, rat(a));
  const forms: (QuarticStatement & { value: Poly })[] = [
    {
      tex: `${coefBody(c, "x^{2}")}${lin(a, b, "-")}${lin(a, b, "+")}`,
      holds: true,
      value: pair(sumP(ax, xPow(0, rat(-b))), sumP(ax, xPow(0, rat(b))), c, 2),
      note: `$(${a === 1 ? "" : a}x)^{2} - ${b}^{2}$ is a difference of squares.`,
    },
    {
      tex: `${c === 1 ? "" : c}(${coefBody(a, "x^{2}")} - ${coefBody(b, "x")})(${coefBody(a, "x^{2}")} + ${coefBody(b, "x")})`,
      holds: true,
      value: pair(sumP(ax2, xPow(1, rat(-b))), sumP(ax2, bx), c),
      note: `Each binomial still has the common factor $x$.`,
    },
    {
      tex: `${coefBody(lead, "x^{2}")}(x - ${fracTex(b, a)})(x + ${fracTex(b, a)})`,
      holds: true,
      value: pair(
        sumP(xPow(1), xPow(0, rat(-b, a))),
        sumP(xPow(1), xPow(0, rat(b, a))),
        lead,
        2,
      ),
      note: `$${a === 1 ? "" : a}x - ${b} = ${a === 1 ? "" : a}(x - ${fracTex(b, a)})$, and both factors contribute that ${a}.`,
    },
    {
      tex: `${lead}(x^{2} - ${fracTex(b, a)})(x^{2} + ${fracTex(b, a)})`,
      holds: false,
      value: pair(
        sumP(xPow(2), xPow(0, rat(-b, a))),
        sumP(xPow(2), xPow(0, rat(b, a))),
        lead,
      ),
      note: `Multiplying gives $${lead}x^{4} - ${rest}$. The original second term is $${rest === 1 ? "" : rest}x^{2}$, not a constant.`,
    },
    {
      tex: `${coefBody(c, "x^{2}")}${lin(a, b, "-")}${lin(a, b, "-")}`,
      holds: false,
      value: pair(sumP(ax, xPow(0, rat(-b))), sumP(ax, xPow(0, rat(-b))), c, 2),
      note: `$(${a === 1 ? "" : a}x - ${b})^{2}$ is a square. It has a middle term, unlike the original.`,
    },
    {
      tex: `${coefBody(c, "x^{2}")}(x - ${fracTex(b, a)})(x + ${fracTex(b, a)})`,
      holds: false,
      value: pair(
        sumP(xPow(1), xPow(0, rat(-b, a))),
        sumP(xPow(1), xPow(0, rat(b, a))),
        c,
        2,
      ),
      note: `Taking ${a} out of each linear factor takes out $${a}\\cdot ${a} = ${a * a}$ in all, so the number in front must be ${lead}, not ${c}.`,
    },
  ];
  // The constant can also be multiplied into the linear factors, with no
  // number left in front: c = p q, x^2 (p a x - p b)(q a x + q b).
  if (c > 1) {
    const divisors = Array.from({ length: c }, (_, i) => i + 1).filter(
      (p) => p > 1 && c % p === 0,
    );
    const p = divisors[r(0, divisors.length - 1)]!;
    const q = c / p;
    const minusFactor = sumP(xPow(1, rat(p * a)), xPow(0, rat(-p * b)));
    const plusFactor = sumP(xPow(1, rat(q * a)), xPow(0, rat(q * b)));
    const plusFirst = r(0, 1) === 1;
    forms.push({
      tex: plusFirst
        ? `x^{2}${lin(q * a, q * b, "+")}${lin(p * a, p * b, "-")}`
        : `x^{2}${lin(p * a, p * b, "-")}${lin(q * a, q * b, "+")}`,
      holds: true,
      value: pair(minusFactor, plusFactor, 1, 2),
      note:
        q === 1
          ? `$${p * a}x - ${p * b} = ${c}(${a}x - ${b})$, so the ${c} is inside one factor instead of in front.`
          : `$${p}\\cdot ${q} = ${c}$, so multiplying ${p} into one factor and ${q} into the other keeps the ${c}.`,
    });
  }
  const trues = forms.filter((f) => f.holds);
  const falses = forms.filter((f) => !f.holds);
  const wantThree = r(0, 1) === 1;
  // Always keep the fractional linear form among the true statements.
  const fractional = forms[2]!;
  const others = shuffled(
    r,
    trues.filter((f) => f !== fractional),
  );
  const chosenTrue = [fractional, ...others.slice(0, wantThree ? 2 : 1)];
  const chosenFalse = shuffled(r, falses).slice(0, wantThree ? 1 : 2);
  if (chosenTrue.length + chosenFalse.length !== 4) return null;
  const statements = shuffled(r, [...chosenTrue, ...chosenFalse]);
  for (const statement of statements) {
    if (sameP(statement.value, target) !== statement.holds) return null;
  }
  const labels = new Set(statements.map((s) => s.tex));
  if (labels.size !== 4) return null;
  const trueIndex = statements
    .map((s, i) => (s.holds ? i : -1))
    .filter((i) => i >= 0);
  if (trueIndex.length < 2 || trueIndex.length > 3) return null;
  return {
    expr: `${coefBody(lead, "x^{4}")} - ${coefBody(rest, "x^{2}")}`,
    target,
    statements,
    trueIndex,
  };
}

/** Expand the factor forms this family prints. Returns null if unrecognized. */
export function expandTex(tex: string): Poly | null {
  const text = tex.replaceAll(" ", "");
  const bi = text.match(
    /^(-?\d+)?(x\^\{\d+\})?\((.+?)\)\((.+?)\)$/,
  );
  if (!bi) return null;
  const lead = bi[1] ? Number(bi[1]) : 1;
  const power = bi[2] ? Number(bi[2].replace(/\D/g, "")) : 0;
  const factor = (body: string): Poly | null => {
    const plus = body.match(
      /^(-?\d*)x\^\{(\d+)\}([+-])(-?\d*)x(?:\^\{(\d+)\})?$/,
    );
    const bare = body.match(/^(-?\d*)x([+-])(\d+)$/);
    const shifted = body.match(
      /^x\^\{2\}([+-])\\frac\{(\d+)\}\{(\d+)\}$/,
    );
    const half = body.match(/^x([+-])\\frac\{(\d+)\}\{(\d+)\}$/);
    if (plus) {
      const e1 = Number(plus[2]);
      const c1 = Number(plus[1] || "1");
      const e2 = plus[5] ? Number(plus[5]) : 1;
      const c2raw = plus[4] === "" || plus[4] === "-" ? `${plus[4] || ""}1` : plus[4]!;
      const c2 = Number(plus[3] === "-" ? `-${c2raw.replace("-", "")}` : c2raw);
      const p = Array.from({ length: Math.max(e1, e2) + 1 }, () => rat(0));
      p[e1] = addR(p[e1]!, rat(c1));
      p[e2] = addR(p[e2]!, rat(c2));
      return poly(p);
    }
    if (bare) {
      const c1 = Number(bare[1] || "1");
      const c2 = Number(bare[2] === "-" ? `-${bare[3]}` : bare[3]);
      return poly([rat(c2), rat(c1)]);
    }
    if (shifted) {
      const sign = shifted[1] === "-" ? -1 : 1;
      return poly([
        rat(sign * Number(shifted[2]), Number(shifted[3])),
        rat(0),
        rat(1),
      ]);
    }
    if (half) {
      const sign = half[1] === "-" ? -1 : 1;
      return poly([rat(sign * Number(half[2]), Number(half[3])), rat(1)]);
    }
    return null;
  };
  const left = factor(bi[3]!);
  const right = factor(bi[4]!);
  if (!left || !right) return null;
  return scale(shift(mulP(left, right), power), rat(lead));
}

export function quarticSubsetSurface(drawn: QuarticSubset, r: Random) {
  const correct = subsetLabel(drawn.trueIndex);
  const pool: number[][] = [];
  const trues = drawn.trueIndex;
  const falses = [0, 1, 2, 3].filter((i) => !trues.includes(i));
  if (trues.length >= 2)
    pool.push(trues.slice(0, trues.length - 1));
  if (falses.length)
    pool.push([...trues, falses[0]!].sort((a, b) => a - b));
  if (trues.length && falses.length)
    pool.push(
      [...trues.filter((_, n) => n !== 0), falses[0]!].sort((a, b) => a - b),
    );
  pool.push([0, 1, 2, 3]);
  if (falses.length >= 2) pool.push(falses.slice(0, 2));
  pool.push(falses.length ? [falses[0]!] : [trues[0]!]);
  const wrongs: string[] = [];
  for (const set of pool) {
    const label = subsetLabel(set);
    if (label === correct || wrongs.includes(label) || set.length === 0)
      continue;
    wrongs.push(label);
    if (wrongs.length === 3) break;
  }
  if (wrongs.length < 3) return null;
  const options: ChoiceOption[] = [
    { label: correct, correct: true },
    ...wrongs.map((label) => ({ label, feedback: feedbackFor(drawn, label) })),
  ];
  const named = namesOf(drawn.trueIndex);
  return choiceSurface(r, {
    prompt: `Which expressions are equivalent to $${drawn.expr}$?\nI. $${drawn.statements[0]!.tex}$\nII. $${drawn.statements[1]!.tex}$\nIII. $${drawn.statements[2]!.tex}$\nIV. $${drawn.statements[3]!.tex}$`,
    label: "Choose the equivalent expressions",
    options,
    hint: `The expression is $${drawn.expr}$. Multiply each product and keep every one that gives both of those terms. A product can be equivalent without being factored completely.`,
    explanation: [
      `Factoring rewrites an expression as a product. Two products are equivalent when they multiply back to the same terms.`,
      `$${drawn.expr}$ has a common factor of $x^{2}$. A difference of squares, $A^{2} - B^{2}$, is $(A - B)(A + B)$.`,
      ...drawn.statements.map(
        (statement, i) =>
          `${ROMAN[i]}. $${statement.tex}$ ${statement.holds ? "multiplies back to the original" : "does not"}. ${statement.note}`,
      ),
      `The equivalent expressions are ${named}.`,
    ],
  });
}

function romansOf(label: string): number[] {
  const found = label.match(/IV|III|II|I/g) ?? [];
  return found.map((name) => ROMAN.indexOf(name as (typeof ROMAN)[number]));
}

function feedbackFor(drawn: QuarticSubset, label: string): string {
  const picked = new Set(romansOf(label));
  const truth = new Set(drawn.trueIndex);
  const extra = [...picked].filter((i) => !truth.has(i));
  const missed = [...truth].filter((i) => !picked.has(i));
  if (extra.length) {
    const i = extra[0]!;
    return `${ROMAN[i]} is included, but $${drawn.statements[i]!.tex}$ does not equal the original. ${drawn.statements[i]!.note}`;
  }
  const i = missed[0]!;
  return `${ROMAN[i]} is left out, but $${drawn.statements[i]!.tex}$ multiplies back to the original. ${drawn.statements[i]!.note}`;
}
