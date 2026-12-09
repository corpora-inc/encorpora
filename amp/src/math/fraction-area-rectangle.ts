import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { random, shuffle, type Random } from "./distribution-practice";
import { scene } from "./scene/author";
import { chooseAxes, defineAxis } from "./variation/axes";

/**
 * Area of a rectangle with two fractional sides. Choices are in lowest
 * terms. Two of the wrong areas share a step with the product (the
 * multiplied numerators, or the multiplied denominators) and one crosses
 * both, so the product is not the choice the others agree with. The legacy
 * product stays on the fraction-entry surface and does not call this file.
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
  const n = r(1, d - 1);
  need(gcd(n, d) === 1);
  return { n, d };
}

type Fr = { n: number; d: number };
type Slip = Fr & { why: string };

const reduce = (n: number, d: number): Fr => {
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
};
const lessThan = (x: Fr, y: Fr) => x.n * y.d < y.n * x.d;

function slips(a: number, b: number, c: number, d: number, key: Fr): Slip[] {
  const den = b * d;
  const out: Slip[] = [];
  const add = (n: number, bottom: number, why: string) => {
    if (n < 1 || bottom < 1) return;
    const r = reduce(n, bottom);
    if (r.n === key.n && r.d === key.d) return;
    // Every area is less than one square inch, as the key is, so the
    // unit ("square inch") and size do not single the key out.
    if (r.n >= r.d) return;
    // A side length printed in the prompt is not offered as an area.
    if ((r.n === a && r.d === b) || (r.n === c && r.d === d)) return;
    if (out.some((s) => s.n === r.n && s.d === r.d)) return;
    out.push({ ...r, why });
  };
  add(a, den, `That uses only the length's numerator, ${a}, instead of ${a} × ${c}`);
  add(c, den, `That uses only the width's numerator, ${c}, instead of ${a} × ${c}`);
  add(a + c, den, `That adds the numerators ${a} and ${c} instead of multiplying them`);
  add(a * d + b * c, den, `That adds the side lengths instead of multiplying them`);
  add(a + c, b + d, `That adds the numerators and adds the denominators`);
  add(a * c, b + d, `That multiplies the numerators but adds the denominators`);
  return out;
}

function chooseSlips(r: Random, pool: Slip[], key: Fr): Slip[] {
  const byBelow: Slip[][][] = [[], [], [], []];
  for (let i = 0; i < pool.length; i++)
    for (let j = i + 1; j < pool.length; j++)
      for (let k = j + 1; k < pool.length; k++) {
        const three = [pool[i]!, pool[j]!, pool[k]!];
        // One wrong area keeps the product's denominator, so that denominator
        // is not a signal. One changes both numbers, so the product is not
        // the choice the other three agree with.
        if (!three.some((s) => s.d === key.d)) continue;
        if (!three.some((s) => s.n !== key.n && s.d !== key.d)) continue;
        byBelow[three.filter((s) => lessThan(s, key)).length]!.push(three);
      }
  // Choose how many wrong areas fall below the key among the counts these
  // sides allow, so the key's place in size order varies.
  const open = byBelow.filter((t) => t.length > 0);
  need(open.length > 0);
  return pick(r, pick(r, open));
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
  const rawN = a * c;
  const rawD = b * d;
  const g = gcd(rawN, rawD);
  const key = reduce(rawN, rawD);
  const pool = slips(a, b, c, d, key);
  const chosen = chooseSlips(r, pool, key);
  const label = (num: number, bottom: number) =>
    `$\\frac{${num}}{${bottom}}$ square inch`;
  const options: { label: string; correct?: true; feedback?: string }[] =
    shuffle(r, [
      { label: label(key.n, key.d), correct: true as const },
      ...chosen.map((s) => ({
        label: label(s.n, s.d),
        feedback: `${s.why}. That amount is ${lessThan(s, key) ? "less" : "greater"} than the area.`,
      })),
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
      g === 1
        ? `${a} × ${c} = ${rawN} and ${b} × ${d} = ${rawD}.`
        : `${a} × ${c} = ${rawN} and ${b} × ${d} = ${rawD}. Divide ${rawN} and ${rawD} by ${g}.`,
      `The area is $\\frac{${key.n}}{${key.d}}$ square inch.`,
    ],
    choiceFeedback,
    variant: { id: "area", axes: { task: "area" } },
  };
}
