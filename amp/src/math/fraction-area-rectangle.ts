import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { random, shuffle, type Random } from "./distribution-practice";
import { scene } from "./scene/author";
import { chooseAxes, defineAxis } from "./variation/axes";

/**
 * Area of a rectangle with two fractional sides, as a choice of areas that
 * all use the product of the denominators. The legacy product stays on the
 * fraction-entry surface and does not call this file.
 */

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const need = (ok: boolean) => {
  if (!ok) throw new Error("Need three retries");
};
const pick = <T>(r: Random, items: readonly T[]): T =>
  items[r(0, items.length - 1)]!;

const DENS = [2, 3, 4, 5, 6, 8] as const;

const taskAxis = defineAxis("task", ["legacy", "area"], {
  legacy: "legacy",
  silentLegacy: true,
  since: 2,
  weights: [2, 1],
  needs: { area: "scenes-v1" },
});

function side(r: Random): { n: number; d: number } {
  const d = pick(r, DENS);
  return { n: r(1, d - 1), d };
}

type Slip = { num: number; why: string };

function slips(a: number, b: number, c: number, d: number, key: number, den: number): Slip[] {
  const sideValue = (n: number) => n === a * d || n === b * c;
  const add = (num: number, why: string, into: Slip[]) => {
    if (num === key || num < 1 || num > den * 2) return;
    if (sideValue(num)) return;
    if (into.some((s) => s.num === num)) return;
    into.push({ num, why });
  };
  const out: Slip[] = [];
  add(a, `used only the length's numerator, ${a}, instead of ${a} × ${c}`, out);
  add(c, `used only the width's numerator, ${c}, instead of ${a} × ${c}`, out);
  add(a + c, `added the numerators ${a} and ${c} instead of multiplying them`, out);
  add(
    a * d + b * c,
    `added the side lengths: ${a}/${b} + ${c}/${d} is ${a * d + b * c}/${den}`,
    out,
  );
  add(a * b, `multiplied the length ${a}/${b} by its own denominator`, out);
  add(c * d, `multiplied the width ${c}/${d} by its own denominator`, out);
  if (c > 1) add(a * (c - 1), `multiplied ${a} by ${c - 1} instead of by ${c}`, out);
  if (a > 1) add(c * (a - 1), `multiplied ${c} by ${a - 1} instead of by ${a}`, out);
  return out;
}

function chooseSlips(r: Random, pool: Slip[], key: number): Slip[] {
  const below = r(0, 3);
  const triples: Slip[][] = [];
  for (let i = 0; i < pool.length; i++)
    for (let j = i + 1; j < pool.length; j++)
      for (let k = j + 1; k < pool.length; k++) {
        const three = [pool[i]!, pool[j]!, pool[k]!];
        const under = three.filter((s) => s.num < key).length;
        if (under === below) triples.push(three);
      }
  need(triples.length > 0);
  return pick(r, triples);
}

function rectangle(length: string, width: string) {
  return scene(
    {
      type: "rect",
      id: "sheet",
      at: [1.4, 0.35],
      size: [4.2, 2.4],
      fill: "paper",
      stroke: "ink",
      width: 2,
    },
    {
      type: "segment",
      id: "top",
      from: [1.4, 3.05],
      to: [5.6, 3.05],
      stroke: "ink",
      width: 1.5,
    },
    {
      type: "segment",
      id: "side",
      from: [0.85, 0.35],
      to: [0.85, 2.75],
      stroke: "ink",
      width: 1.5,
    },
    {
      type: "text",
      id: "length",
      at: [3.5, 3.35],
      text: length,
      font: "sans",
      size: "sm",
      align: [0, -1],
      halo: true,
    },
    {
      type: "text",
      id: "width",
      at: [0.55, 1.55],
      text: width,
      font: "sans",
      size: "sm",
      align: [1, 0],
      halo: true,
    },
  ).build({ width: 320, maxHeight: 220 });
}

export function areaRectangleProblem(
  meta: TemplateMetadata,
  seed: string,
): GeneratedProblem | null {
  const task = chooseAxes(meta.id, seed, { task: taskAxis }).task;
  if (task !== "area") return null;
  const r = random(`${meta.id}:area`, seed);
  let last = "";
  for (let attempt = 0; attempt < 40; attempt++)
    try {
      return oneRectangle(meta, seed, r);
    } catch (error) {
      if (!(error instanceof Error) || !error.message.startsWith("Need"))
        throw error;
      last = error.message;
    }
  throw new Error(`multiply-fractions area: ${last}`);
}

function oneRectangle(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
): GeneratedProblem {
  let length = side(r);
  let width = side(r);
  if (r(0, 1) === 0) [length, width] = [width, length];
  const a = length.n;
  const b = length.d;
  const c = width.n;
  const d = width.d;
  const key = a * c;
  const den = b * d;
  const pool = slips(a, b, c, d, key, den);
  const chosen = chooseSlips(r, pool, key);
  const label = (num: number) => `$\\frac{${num}}{${den}}$ square inch`;
  const options: { label: string; correct?: true; feedback?: string }[] =
    shuffle(r, [
      { label: label(key), correct: true as const },
      ...chosen.map((s) => ({ label: label(s.num), feedback: s.why })),
    ]);
  need(new Set(options.map((o) => o.label)).size === 4);
  const letters = ["a", "b", "c", "d"];
  let answer = "";
  const choiceFeedback: Record<string, string> = {};
  const responseOptions = options.map((o, i) => {
    const id = `option-${letters[i]}`;
    if (o.correct) answer = id;
    else choiceFeedback[id] = o.feedback ?? "";
    return { id, label: o.label };
  });
  const lengthTex = `$\\frac{${a}}{${b}}$`;
  const widthTex = `$\\frac{${c}}{${d}}$`;
  const prompt = `A rectangle is ${lengthTex} inch long and ${widthTex} inch wide. What is its area in square inches?`;
  return {
    public: {
      id: createHash("sha256")
        .update(JSON.stringify([meta.id, 1, seed]))
        .digest("hex"),
      templateId: meta.id,
      templateVersion: 1,
      seed,
      skillId: meta.skillId,
      prompt,
      response: {
        kind: "choice",
        label: "Choose one answer",
        options: responseOptions,
      },
      figure: {
        kind: "scene",
        scene: rectangle(`${a}/${b} in.`, `${c}/${d} in.`),
      },
    },
    answer,
    hint: `The area is the length times the width. Multiply the numerators ${a} and ${c}, and multiply the denominators ${b} and ${d}.`,
    explanation: [
      `The area of a rectangle is its length times its width.`,
      `${lengthTex} × ${widthTex} multiplies the numerators and the denominators.`,
      `${a} × ${c} = ${key} and ${b} × ${d} = ${den}.`,
      `The area is $\\frac{${key}}{${den}}$ square inch.`,
    ],
    choiceFeedback,
    variant: { id: "area", axes: { task: "area" } },
  };
}
