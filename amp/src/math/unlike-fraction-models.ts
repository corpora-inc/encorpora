import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { random, type Random } from "./distribution-practice";
import { scene } from "./scene/author";
import type { Element } from "./scene/spec";
import { chooseAxes, defineAxis } from "./variation/axes";

/**
 * Two shaded bars with different denominators. `legacy` is the stored
 * bare subtraction. Version 1 keeps that sentence. A client without
 * scenes-v1 is also served the sentence.
 */
const sourceAxis = defineAxis("source", ["legacy", "two-models"] as const, {
  silentLegacy: true,
  since: 2,
  weights: [3, 2],
  needs: { "two-models": "scenes-v1" },
});

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;

/** Denominator pairs whose least common multiple is at most 24, including
 * pairs that are not multiples of each other. */
const DENOM_PAIRS: readonly (readonly [number, number])[] = [
  [2, 3],
  [2, 4],
  [2, 6],
  [2, 8],
  [2, 10],
  [2, 12],
  [3, 4],
  [3, 6],
  [3, 8],
  [3, 9],
  [3, 12],
  [4, 6],
  [4, 8],
  [4, 10],
  [4, 12],
  [5, 10],
  [6, 8],
  [6, 9],
  [6, 12],
  [8, 12],
];

export function reduced(n: number, d: number): string {
  const g = gcd(Math.abs(n), d) || 1;
  const a = n / g;
  const b = d / g;
  return b === 1 ? `${a}` : `${a}/${b}`;
}

const same = (n1: number, d1: number, n2: number, d2: number) =>
  n1 * d2 === n2 * d1;

/** Common wrong values for this subtraction. Each must differ from the key. */
export function wrongDifferences(
  a: number,
  b: number,
  c: number,
  d: number,
): [number, number][] {
  const L = lcm(b, d);
  const fb = L / b;
  const fd = L / d;
  // Replacing a numerator with the scale factor is a real slip only when
  // that numerator is not already 1. When it is 1, the factor is the
  // correct new numerator.
  const out: [number, number][] = [[a * fb + c * fd, L]];
  if (a !== 1) out.push([fb - c * fd, L], [fb + c * fd, L]);
  if (c !== 1) out.push([a * fb - fd, L], [a * fb + fd, L]);
  const hi = b >= d ? [a, b] : [c, d];
  const lo = b >= d ? [c, d] : [a, b];
  out.push([hi[0]! - lo[0]!, hi[1]!]);
  if (hi[1]! !== lo[1]!) out.push([hi[0]! - lo[0]!, hi[1]! - lo[1]!]);
  return out.filter((pair) => pair[1]! > 0);
}

function sound(a: number, b: number, c: number, d: number): boolean {
  if (a * d === c * b) return false;
  if (a < 1 || c < 1 || a >= b || c >= d) return false;
  const answerN = Math.abs(a * d - c * b);
  const answerD = b * d;
  if (
    wrongDifferences(a, b, c, d).some(([n, den]) =>
      same(Math.abs(n), den, answerN, answerD),
    )
  )
    return false;
  return true;
}

function explain(
  a: number,
  b: number,
  c: number,
  d: number,
  answer: string,
): string[] {
  const top = `${a} shaded ${a === 1 ? "part" : "parts"} out of ${b}`;
  const bottom = `${c} shaded ${c === 1 ? "part" : "parts"} out of ${d}`;
  const lines = [
    `The top bar has ${top}, so the shaded amount is ${a}/${b}.`,
    `The bottom bar has ${bottom}, so the shaded amount is ${c}/${d}.`,
  ];
  const L = lcm(b, d);
  const leftN = (a * L) / b;
  const rightN = (c * L) / d;
  const big = Math.max(leftN, rightN);
  const small = Math.min(leftN, rightN);
  if (b % d === 0 || d % b === 0) {
    const from = b % d === 0 ? [c, d] : [a, b];
    const into = L;
    lines.push(
      `Rename ${from[0]}/${from[1]} in pieces of size 1/${into}: ${from[0]}/${from[1]} = ${(from[0]! * into) / from[1]!}/${into}.`,
    );
  } else {
    lines.push(`A common denominator of ${b} and ${d} is ${L}.`);
    lines.push(
      `${a}/${b} = ${leftN}/${L} and ${c}/${d} = ${rightN}/${L}.`,
    );
  }
  const raw = `${big - small}/${L}`;
  lines.push(
    raw === answer
      ? `${big}/${L} − ${small}/${L} = ${answer}.`
      : `${big}/${L} − ${small}/${L} = ${raw} = ${answer}.`,
  );
  lines.push(`The difference between the shaded amounts is ${answer}.`);
  return lines;
}

/** Two bars of equal length. Parts meet edge to edge, so both bars start and
 * end at the same place; an ink edge keeps every part countable. */
function barScene(a: number, b: number, c: number, d: number) {
  const elements: Element[] = [];
  const row = (shaded: number, parts: number, y: number, fill: "accent-fill" | "warm-fill") => {
    const piece = 10 / parts;
    for (let i = 0; i < parts; i++) {
      elements.push({
        type: "rect",
        id: `y${y < 0 ? "b" : "t"}${i}`,
        at: [i * piece, y],
        size: [piece, 1.15],
        fill: i < shaded ? fill : "paper",
        stroke: "ink",
        width: 2,
      });
    }
  };
  row(a, b, 0, "accent-fill");
  row(c, d, -1.7, "warm-fill");
  return scene(...elements).build({
    width: 320,
    maxHeight: 180,
    title: `The top bar has ${a} of ${b} equal parts shaded. The bottom bar has ${c} of ${d} equal parts shaded.`,
  });
}

function draw(r: Random, meta: TemplateMetadata, seed: string): GeneratedProblem {
  for (let attempt = 0; attempt < 50; attempt++) {
    const pair = DENOM_PAIRS[r(0, DENOM_PAIRS.length - 1)]!;
    const flip = r(0, 1) === 1;
    const [b, d] = flip ? [pair[1], pair[0]] : [pair[0], pair[1]];
    const a = r(1, b - 1);
    const c = r(1, d - 1);
    if (!sound(a, b, c, d)) continue;
    const answer = reduced(Math.abs(a * d - c * b), b * d);
    const prompt =
      "The two bars are the same length. Each bar is one whole, cut into equal parts. What is the difference between the shaded amounts?";
    const hint = `The top bar is cut into ${b} equal parts and ${a} ${a === 1 ? "is" : "are"} shaded. Count the bottom bar the same way, then subtract the two fractions using a common denominator.`;
    return {
      variant: { id: "two-models", axes: { source: "two-models" } },
      public: {
        id: createHash("sha256")
          .update(JSON.stringify([meta.id, 1, seed]))
          .digest("hex"),
        templateId: meta.id,
        templateVersion: 1,
        seed,
        prompt,
        skillId: meta.skillId,
        response: { kind: "fraction", label: "Fraction or whole number" },
        figure: {
          kind: "scene",
          scene: barScene(a, b, c, d),
        },
      },
      answer,
      hint,
      explanation: explain(a, b, c, d, answer),
    };
  }
  throw new Error("Need a sound pair of bars");
}

export function unlikeModelsProblem(
  templateId: string,
  seed: string,
  meta: TemplateMetadata,
): GeneratedProblem | null {
  if (templateId !== "unlike-fraction-difference") return null;
  if (chooseAxes(templateId, seed, { source: sourceAxis }).source !== "two-models")
    return null;
  return draw(random(templateId, seed), meta, seed);
}
