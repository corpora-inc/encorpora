import { createHash } from "node:crypto";
import type { GeneratedProblem } from "./contracts";
import { random, shuffle, type Random } from "./distribution-practice";
import { defineAxis } from "./variation/axes";

/** Two-variable common-factor items. `one-variable` is the stored task. */
export const greatestMonomialTask = {
  task: defineAxis(
    "task",
    ["one-variable", "equivalent", "greatest"] as const,
    {
      legacy: "one-variable",
      weights: [4, 3, 2],
      silentLegacy: true,
      since: 2,
    },
  ),
} as const;

type Task = "equivalent" | "greatest";
type Mono = { c: number; x: number; y: number };
type Fact = { out: Mono; a: Mono; b: Mono };

const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};

const mul = (a: Mono, b: Mono): Mono => ({
  c: a.c * b.c,
  x: a.x + b.x,
  y: a.y + b.y,
});

/** Collected term bag. Zero terms drop out. Order does not matter. */
export function termBag(terms: Mono[]): string {
  const totals = new Map<string, number>();
  for (const term of terms) {
    if (!term.c) continue;
    const key = `${term.x},${term.y}`;
    totals.set(key, (totals.get(key) ?? 0) + term.c);
  }
  return [...totals.entries()]
    .filter(([, c]) => c !== 0)
    .sort(([p], [q]) => (p < q ? -1 : p > q ? 1 : 0))
    .map(([key, c]) => `${key}:${c}`)
    .join("|");
}

export function productBag(fact: Fact): string {
  return termBag([mul(fact.out, fact.a), mul(fact.out, fact.b)]);
}

const varTex = (name: string, exp: number) =>
  exp <= 0 ? "" : exp === 1 ? name : `${name}^{${exp}}`;

const termTex = (m: Mono): string => {
  const vars = varTex("x", m.x) + varTex("y", m.y);
  const n = Math.abs(m.c);
  if (n === 1 && vars) return vars;
  return `${n}${vars}`;
};

const binomialTex = (a: Mono, b: Mono): string => {
  const sign = b.c < 0 ? "-" : "+";
  return `(${termTex(a)} ${sign} ${termTex({ ...b, c: Math.abs(b.c) })})`;
};

export function factorTex(fact: Fact): string {
  return `$${termTex(fact.out)}${binomialTex(fact.a, fact.b)}$`;
}

function exprTex(t1: Mono, t2: Mono): string {
  const sign = t2.c < 0 ? "-" : "+";
  return `$${termTex(t1)} ${sign} ${termTex({ ...t2, c: Math.abs(t2.c) })}$`;
}

const sameMono = (p: Mono, q: Mono) =>
  p.c === q.c && p.x === q.x && p.y === q.y;

const sameFact = (p: Fact, q: Fact) =>
  sameMono(p.out, q.out) && sameMono(p.a, q.a) && sameMono(p.b, q.b);

function model(r: Random): { t1: Mono; t2: Mono; full: Fact } | null {
  const crossed = r(0, 1) === 1;
  let x1: number, y1: number, x2: number, y2: number;
  if (crossed) {
    const lowX = r(1, 4);
    const highX = r(lowX + 1, 6);
    const lowY = r(1, 4);
    const highY = r(lowY + 1, 6);
    if (r(0, 1) === 0) {
      x1 = lowX;
      x2 = highX;
      y1 = highY;
      y2 = lowY;
    } else {
      x1 = highX;
      x2 = lowX;
      y1 = lowY;
      y2 = highY;
    }
  } else {
    x1 = r(1, 6);
    y1 = r(1, 6);
    x2 = r(1, 6);
    y2 = r(1, 6);
    if (x1 === x2 && y1 === y2) return null;
  }
  const a1 = r(1, 12);
  const b1 = r(1, 12);
  if (gcd(a1, b1) !== 1) return null;
  const g = r(2, 15);
  if (g * a1 > 120 || g * b1 > 120) return null;
  const neg = r(0, 1) === 1;
  let t1: Mono = { c: g * a1, x: x1, y: y1 };
  let t2: Mono = { c: (neg ? -1 : 1) * g * b1, x: x2, y: y2 };
  if (r(0, 1) === 1) [t1, t2] = [t2, t1];
  if (t1.c < 0) [t1, t2] = [t2, t1];
  if (t1.c < 0) return null;
  const mx = Math.min(t1.x, t2.x);
  const my = Math.min(t1.y, t2.y);
  if (mx < 1 || my < 1) return null;
  if (gcd(t1.c, t2.c) !== g) return null;
  const full: Fact = {
    out: { c: g, x: mx, y: my },
    a: { c: t1.c / g, x: t1.x - mx, y: t1.y - my },
    b: { c: t2.c / g, x: t2.x - mx, y: t2.y - my },
  };
  if (!Number.isInteger(full.a.c) || !Number.isInteger(full.b.c)) return null;
  if (productBag(full) !== termBag([t1, t2])) return null;
  return { t1, t2, full };
}

/** A correct factorization that leaves a common factor inside. */
function partialOf(full: Fact): Fact | null {
  for (let d = 2; d <= full.out.c; d++) {
    if (full.out.c % d === 0 && full.out.c / d < full.out.c) {
      return {
        out: { c: full.out.c / d, x: full.out.x, y: full.out.y },
        a: { c: full.a.c * d, x: full.a.x, y: full.a.y },
        b: { c: full.b.c * d, x: full.b.x, y: full.b.y },
      };
    }
  }
  if (full.out.x >= 1)
    return {
      out: { ...full.out, x: full.out.x - 1 },
      a: { ...full.a, x: full.a.x + 1 },
      b: { ...full.b, x: full.b.x + 1 },
    };
  if (full.out.y >= 1)
    return {
      out: { ...full.out, y: full.out.y - 1 },
      a: { ...full.a, y: full.a.y + 1 },
      b: { ...full.b, y: full.b.y + 1 },
    };
  return null;
}

function bump(m: Mono, axis: "x" | "y"): Mono {
  return { ...m, [axis]: m[axis] + 1 };
}

/** Raise a power that is already in the factorization, so the slip is a
 * power left too high after dividing. */
function bumpPresent(
  fact: Fact,
  prefer: "x" | "y",
): (Fact & { axis: "x" | "y" }) | null {
  const order: ("x" | "y")[] = [prefer, prefer === "x" ? "y" : "x"];
  for (const axis of order) {
    if (fact.a[axis] > 0)
      return { ...fact, a: bump(fact.a, axis), axis };
    if (fact.b[axis] > 0)
      return { ...fact, b: bump(fact.b, axis), axis };
  }
  return null;
}

function stillCommon(fact: Fact): Mono {
  return {
    c: gcd(Math.abs(fact.a.c), Math.abs(fact.b.c)),
    x: Math.min(fact.a.x, fact.b.x),
    y: Math.min(fact.a.y, fact.b.y),
  };
}

function drop(m: Mono, axis: "x" | "y"): Mono | null {
  if (m[axis] < 1) return null;
  return { ...m, [axis]: m[axis] - 1 };
}

type Option = Fact & { correct?: true; feedback?: string };

function buildOptions(
  r: Random,
  task: Task,
  full: Fact,
  target: string,
): Option[] | null {
  const part = partialOf(full);
  if (!part || productBag(part) !== target || sameFact(part, full)) return null;
  const prefer = r(0, 1) === 0 ? "x" : "y";
  const usePartialKey = task === "equivalent" && r(0, 1) === 1;
  const key: Fact = usePartialKey ? part : full;
  const raised = bumpPresent(key, prefer);
  if (!raised) return null;
  const other = prefer === "x" ? "y" : "x";
  const droppedOut = drop(key.out, other) ?? drop(key.out, prefer);
  if (!droppedOut) return null;
  const droppedVar = droppedOut.x === key.out.x ? "y" : "x";
  const dropped: Fact = { out: droppedOut, a: key.a, b: key.b };
  const droppedBump: Fact = { out: droppedOut, a: raised.a, b: raised.b };
  const flipped: Fact = {
    out: full.out,
    a: full.a,
    b: { ...full.b, c: -full.b.c },
  };
  const leftover = stillCommon(part);
  if (leftover.c === 1 && leftover.x === 0 && leftover.y === 0) return null;
  const options: Option[] =
    task === "greatest"
      ? [
          {
            ...full,
            correct: true,
          },
          {
            ...part,
            feedback: `Multiplying gives the original expression, but $${termTex(leftover)}$ still divides both terms inside. The factor outside is not the greatest.`,
          },
          {
            ...flipped,
            feedback: `This product expands to ${exprOf(flipped)}. The sign between the terms is the opposite of the original expression.`,
          },
          {
            ...dropped,
            feedback: `This product expands to ${exprOf(dropped)}. The outside factor is missing a power of $${droppedVar}$, and that power was not put back inside.`,
          },
        ]
      : [
          { ...key, correct: true },
          {
            ...raised,
            feedback: `This product expands to ${exprOf(raised)}. The power of $${raised.axis}$ inside is higher than dividing by the common factor allows.`,
          },
          {
            ...dropped,
            feedback: `This product expands to ${exprOf(dropped)}. A power of $${droppedVar}$ was dropped from the common factor and not written inside.`,
          },
          {
            ...droppedBump,
            feedback: `This product expands to ${exprOf(droppedBump)}. The outside factor is missing a power of $${droppedVar}$, and the power of $${raised.axis}$ inside is too high.`,
          },
        ];
  if (options.length !== 4) return null;
  const labels = options.map(factorTex);
  if (new Set(labels).size !== 4) return null;
  const bags = options.map(productBag);
  if (task === "equivalent") {
    if (bags.filter((bag) => bag === target).length !== 1) return null;
    if (productBag(options[0]!) !== target) return null;
  } else {
    const matches = options.filter((option) => productBag(option) === target);
    if (matches.length < 1) return null;
    const greatest = matches.filter((option) => sameFact(option, full));
    if (greatest.length !== 1 || !greatest[0]!.correct) return null;
  }
  // The keyed product is not the only one with its sign, and not the only
  // one with its outside factor.
  const keySign = options[0]!.b.c < 0;
  const keyOut = termTex(options[0]!.out);
  const shareSign = options.filter((option) => (option.b.c < 0) === keySign);
  const shareOut = options.filter((option) => termTex(option.out) === keyOut);
  if (shareSign.length < 2 || shareOut.length < 2) return null;
  return options;
}

function exprOf(fact: Fact): string {
  const left = mul(fact.out, fact.a);
  const right = mul(fact.out, fact.b);
  const first = left.c < 0 ? right : left;
  const second = left.c < 0 ? left : right;
  if (first.c < 0) return exprTex(first, second);
  return exprTex(first, second);
}

function signedTex(m: Mono): string {
  return `${m.c < 0 ? "-" : ""}${termTex({ ...m, c: Math.abs(m.c) })}`;
}

function division(term: Mono, out: Mono, inside: Mono): string {
  return `$${signedTex(term)} \\div ${termTex(out)} = ${signedTex(inside)}$`;
}

function explain(
  task: Task,
  t1: Mono,
  t2: Mono,
  full: Fact,
  key: Fact,
): { prompt: string; hint: string; explanation: string[] } {
  const shown = exprTex(t1, t2);
  const coefs = `${t1.c} and ${Math.abs(t2.c)}`;
  const signWord = t2.c < 0 ? "subtracts" : "adds";
  const check = `Multiplying gives $${termTex(key.out)}${binomialTex(key.a, key.b)} = ${signedTex(t1)} ${t2.c < 0 ? "-" : "+"} ${termTex({ ...t2, c: Math.abs(t2.c) })}$.`;
  const explanation = [
    task === "greatest"
      ? "Factoring writes an expression as a product. The greatest common monomial factor is the largest number and the smaller power of each variable that divide every term."
      : "Two expressions are equivalent when multiplying one of them back out gives the other, term for term.",
    `The coefficients are ${coefs}. The greatest number that divides both is ${full.out.c}.`,
    `The powers of $x$ are ${t1.x} and ${t2.x}, so the smaller power is ${full.out.x}. The powers of $y$ are ${t1.y} and ${t2.y}, so the smaller power is ${full.out.y}.`,
    `The greatest common monomial factor is $${termTex(full.out)}$.`,
    ...(sameFact(key, full)
      ? [
          `Divide the first term by that factor: ${division(t1, key.out, key.a)}.`,
          `Divide the second term by that factor: ${division(t2, key.out, key.b)}.`,
          `The factorization is ${factorTex(key)}.`,
        ]
      : [
          `$${termTex(key.out)}$ also divides both terms.`,
          `Divide the first term by it: ${division(t1, key.out, key.a)}.`,
          `Divide the second term by it: ${division(t2, key.out, key.b)}.`,
          `${factorTex(key)} equals the original expression. A greater common factor still divides the terms inside.`,
        ]),
    check,
    `The original expression ${signWord}, and the product has that same sign.`,
  ];
  const hint =
    task === "greatest"
      ? `The coefficients in ${shown} are ${coefs}. The powers of $x$ are ${t1.x} and ${t2.x}, and the powers of $y$ are ${t1.y} and ${t2.y}. Use the largest number that divides both coefficients and the smaller power of each variable.`
      : `Multiply out each product. The equivalent one gives back both terms of ${shown}, with the same coefficients and the same powers of $x$ and $y$.`;
  return { prompt: "", hint, explanation };
}

export function twoVariableMonomialFactor(
  templateId: string,
  seed: string,
  task: Task,
): GeneratedProblem {
  const r = random(`${templateId}:two-variable`, seed);
  for (let attempt = 0; attempt < 80; attempt++) {
    const drawn = model(r);
    if (!drawn) continue;
    const target = termBag([drawn.t1, drawn.t2]);
    const options = buildOptions(r, task, drawn.full, target);
    if (!options) continue;
    const key = options.find((option) => option.correct)!;
    const shown = exprTex(drawn.t1, drawn.t2);
    const frames =
      task === "greatest"
        ? [
            `Factor out the greatest common monomial factor with positive coefficient: ${shown}`,
            `Which expression shows ${shown} with its greatest common monomial factor (positive coefficient) taken out?`,
            `Rewrite ${shown} as its greatest common monomial factor, with positive coefficient, times a polynomial.`,
          ]
        : [`Which expression is equivalent to ${shown}?`];
    const prompt = frames[r(0, frames.length - 1)]!;
    const written = explain(task, drawn.t1, drawn.t2, drawn.full, key);
    const ordered = shuffle(r, [...options]);
    let answer = "";
    const choiceFeedback: Record<string, string> = {};
    const choices = ordered.map((option, i) => {
      const id = `option-${"abcd"[i]}`;
      if (option.correct) answer = id;
      else choiceFeedback[id] = option.feedback!;
      return { id, label: factorTex(option) };
    });
    // Put a feedback that states an expansion first, so a corrupted
    // "expands to" phrase is the one a reviewer mutates.
    const wrongIds = Object.keys(choiceFeedback);
    const expandId = wrongIds.find((id) =>
      choiceFeedback[id]!.includes("expands to"),
    );
    if (!expandId) continue;
    const orderedFeedback: Record<string, string> = {
      [expandId]: choiceFeedback[expandId]!,
    };
    for (const id of wrongIds)
      if (id !== expandId) orderedFeedback[id] = choiceFeedback[id]!;
    return {
      public: {
        id: createHash("sha256")
          .update(JSON.stringify([templateId, 1, seed]))
          .digest("hex"),
        templateId,
        templateVersion: 2,
        seed,
        skillId: "factor-quadratics",
        prompt,
        response: {
          kind: "choice",
          label: "Choose the factored expression",
          options: choices,
        },
      },
      answer,
      hint: written.hint,
      explanation: written.explanation,
      choiceFeedback: orderedFeedback,
      variant: { id: task, axes: { task } },
    };
  }
  throw new Error("Could not build a two-variable monomial factor");
}
