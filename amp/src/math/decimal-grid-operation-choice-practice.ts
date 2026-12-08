import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { decimal, fixed } from "./decimal-models";
import { figureOptionIds } from "./figure-choice";
import {
  asScene,
  productElements,
  productSquares,
  groupedHundredths,
  type ProductKind,
} from "./decimal-grid-scenes";

const figures = {
  requiredResponseCapability: "figure-choice-v1",
  requiredFigureCapability: "scenes-v1",
} as const;

export const decimalGridOperationChoiceTemplates: readonly TemplateMetadata[] =
  [
    {
      id: "decimal-grid-operation-choice",
      version: 1,
      title: "Choose the model of a decimal product or quotient",
      skillId: "decimal-arithmetic",
      gradeBand: "3–5",
      ...figures,
      description:
        "Choose the hundredths model of a product of tenths, or of a decimal split into equal groups, among models that add, shift the decimal point, or keep only one factor.",
    },
  ];

function random(id: string, seed: string) {
  let counter = 0;
  return (low: number, high: number) => {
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

const tenths = (n: number) => decimal(n, 1);
const hundredths = (n: number) => decimal(n, 2);

export interface ProductModel {
  kind: ProductKind;
  squares: number;
  label: string;
  feedback: string;
}

/** The overlap is the product. The other models are distinct wrong readings. */
export function productModels(a: number, b: number): ProductModel[] {
  const overlap = a * b;
  const candidates: ProductModel[] = [
    {
      kind: "overlap",
      squares: overlap,
      label: `${a} columns tinted one color and ${b} rows tinted another. Their overlap is an outlined block of ${overlap} hundredths.`,
      feedback: "",
    },
    {
      kind: "union",
      squares: productSquares("union", a, b),
      label: `${a} columns and ${b} rows are shaded together, ${productSquares("union", a, b)} hundredths in all.`,
      feedback:
        "Those squares are the columns and the rows added together. A product is only the overlap, where the column tint and the row tint meet.",
    },
    {
      kind: "place",
      squares: productSquares("place", a, b),
      label:
        a * b % 10 === 0
          ? `${a * b / 10} full hundredths grids are shaded, ${a * b * 10} hundredths.`
          : `${Math.floor((a * b) / 10)} full hundredths grids and ${a * b % 10} columns are shaded, ${a * b * 10} hundredths.`,
      feedback: `Tenths times tenths make hundredths. ${tenths(a)} times ${tenths(b)} is ${hundredths(overlap)}, not ${tenths(overlap)}.`,
    },
    {
      kind: "columns",
      squares: 10 * a,
      label: `${a} columns are shaded, ${10 * a} hundredths.`,
      feedback: `That shows only ${tenths(a)}. The second factor tells how much of those columns to take.`,
    },
    {
      kind: "rows",
      squares: 10 * b,
      label: `${b} rows are shaded, ${10 * b} hundredths.`,
      feedback: `That shows only ${tenths(b)}. The first factor tells how much of those rows to take.`,
    },
    {
      kind: "added",
      squares: a + b,
      label: `${a + b} hundredths are shaded, the two factors counted one by one.`,
      feedback: `Adding the digits ${a} and ${b} is not the product. Tenths times tenths make ${overlap} hundredths.`,
    },
  ];
  const chosen: ProductModel[] = [candidates[0]!];
  const seen = new Set<number>([overlap]);
  for (const model of candidates.slice(1)) {
    if (seen.has(model.squares)) continue;
    seen.add(model.squares);
    chosen.push(model);
    if (chosen.length === 4) break;
  }
  if (chosen.length < 4) throw new Error(`Need 4 product models for ${a} by ${b}`);
  return chosen;
}

export interface QuotientModel {
  shaded: number;
  groupSize: number;
  groups: number;
  label: string;
  feedback: string;
  role: "answer" | "quotative" | "whole" | "tenths";
}

/** One equal group of the answer model is the quotient. The others are not. */
export function quotientModels(D: number, k: number): QuotientModel[] {
  const g = D / k;
  const dropped = D - 100;
  const tenths = Math.floor(D / 10) * 10;
  const models: QuotientModel[] = [
    {
      shaded: D,
      groupSize: g,
      groups: k,
      role: "answer",
      label: `${D} hundredths are shaded in ${k} equal groups of ${g}.`,
      feedback: "",
    },
    {
      shaded: D,
      groupSize: k,
      groups: g,
      role: "quotative",
      label: `${D} hundredths are shaded in ${g} equal groups of ${k}.`,
      feedback: `Those groups each hold ${k} hundredths. The ${k} in the division is the number of groups, and one group is the quotient.`,
    },
    {
      shaded: dropped,
      groupSize: dropped / k,
      groups: k,
      role: "whole",
      label: `${dropped} hundredths are shaded in ${k} equal groups of ${dropped / k}.`,
      feedback:
        "The full hundred of the whole is part of the dividend. Leaving it out keeps only the hundredths past 1.",
    },
    {
      shaded: tenths,
      groupSize: tenths / k,
      groups: k,
      role: "tenths",
      label: `${tenths} hundredths are shaded in ${k} equal groups of ${tenths / k}.`,
      feedback:
        "Rounding the dividend down to tenths drops hundredths that are really there. Keep every shaded square.",
    },
  ];
  return models;
}

export function quotientDrawIsLegal(D: number, k: number): boolean {
  if (k < 2 || k > 6 || D < 110 || D > 200 || D % k !== 0) return false;
  const g = D / k;
  if (g < 5 || g === k) return false;
  if ((D - 100) % k !== 0) return false;
  const dropped = (D - 100) / k;
  const T = Math.floor(D / 10) * 10;
  if (T % k !== 0 || T === D || T === D - 100) return false;
  const sizes = [g, k, dropped, T / k];
  return new Set(sizes).size === 4 && sizes.every((n) => n >= 1);
}

function card(elements: ReturnType<typeof productElements>, wide: boolean) {
  return asScene(elements, wide ? 270 : 240, wide ? 240 : 180);
}

function productProblem(
  r: (lo: number, hi: number) => number,
  templateId: string,
  seed: string,
  meta: TemplateMetadata,
): GeneratedProblem {
  const a = r(1, 9);
  const b = r(1, 9);
  const models = productModels(a, b);
  const order = [...models];
  for (let i = order.length - 1; i > 0; i--) {
    const j = r(0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const options = order.map((model, index) => ({
    id: figureOptionIds[index]!,
    label: model.label,
    scene: card(productElements(model.kind, a, b), model.kind === "place"),
  }));
  const answer = options[order.findIndex((model) => model.kind === "overlap")]!.id;
  return {
    public: {
      id: createHash("sha256")
        .update(JSON.stringify([templateId, 1, seed]))
        .digest("hex"),
      templateId,
      templateVersion: 1,
      seed,
      prompt: `Which model shows ${tenths(a)} × ${tenths(b)}?`,
      skillId: meta.skillId,
      response: {
        kind: "figure-choice",
        label: "Choose the model",
        noun: "Picture",
        options,
      },
    },
    answer,
    hint: `${tenths(a)} is ${a} columns of a hundredths grid. Take ${tenths(b)} of those columns. The overlap is the product.`,
    explanation: [
      `Tenths times tenths make hundredths. ${tenths(a)} is ${a} of 10 columns.`,
      `Taking ${tenths(b)} of those columns leaves a block ${a} across and ${b} down.`,
      `That block has ${a} × ${b} = ${a * b} hundredths, which is ${hundredths(a * b)}.`,
      `Shading every column square and every row square adds the factors. It is not the overlap.`,
    ],
    choiceFeedback: Object.fromEntries(
      order.flatMap((model, index) =>
        model.kind === "overlap"
          ? []
          : [[figureOptionIds[index]!, model.feedback] as const],
      ),
    ),
    variant: { id: "product", axes: { task: "product" } },
  };
}

function quotientProblem(
  r: (lo: number, hi: number) => number,
  templateId: string,
  seed: string,
  meta: TemplateMetadata,
): GeneratedProblem {
  let D = 0;
  let k = 0;
  for (let n = 0; n < 80 && !quotientDrawIsLegal(D, k); n++) {
    k = r(2, 6);
    const g = r(5, Math.floor(200 / k));
    D = g * k;
  }
  if (!quotientDrawIsLegal(D, k)) throw new Error("No legal quotient model");
  const models = quotientModels(D, k);
  const order = [...models];
  for (let i = order.length - 1; i > 0; i--) {
    const j = r(0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const options = order.map((model, index) => ({
    id: figureOptionIds[index]!,
    label: model.label,
    scene: asScene(
      groupedHundredths(model.shaded, model.groupSize),
      270,
      model.shaded > 200 ? 240 : 180,
    ),
  }));
  const answer = options[order.findIndex((model) => model.role === "answer")]!.id;
  const g = D / k;
  return {
    public: {
      id: createHash("sha256")
        .update(JSON.stringify([templateId, 1, seed]))
        .digest("hex"),
      templateId,
      templateVersion: 1,
      seed,
      prompt: `Which model shows ${fixed(D, 2)} ÷ ${k}?`,
      skillId: meta.skillId,
      response: {
        kind: "figure-choice",
        label: "Choose the model",
        noun: "Picture",
        options,
      },
    },
    answer,
    hint: `Shade ${hundredths(D)}, which is ${D} hundredths. Then split that shading into ${k} equal groups. One group is the quotient.`,
    explanation: [
      `${hundredths(D)} is ${D} hundredths. The model shades all ${D} of them.`,
      `Those squares are dealt into ${k} equal groups, so each group has ${D} ÷ ${k} = ${g} squares.`,
      `${g} hundredths is ${hundredths(g)}. One group is the quotient, so ${hundredths(D)} ÷ ${k} = ${hundredths(g)}.`,
      `A group of ${k} squares answers a different question: how many groups of ${k} fit in ${D}.`,
    ],
    choiceFeedback: Object.fromEntries(
      order.flatMap((model, index) =>
        model.role === "answer"
          ? []
          : [[figureOptionIds[index]!, model.feedback] as const],
      ),
    ),
    variant: { id: "quotient", axes: { task: "quotient" } },
  };
}

export function generateDecimalGridOperationChoice(
  templateId: string,
  seed: string,
): GeneratedProblem {
  const meta = decimalGridOperationChoiceTemplates.find((t) => t.id === templateId);
  if (!meta) throw new Error(`Unknown template ${templateId}`);
  if (typeof seed !== "string" || seed.length < 1 || seed.length > 128)
    throw new Error("Seed must contain 1–128 characters");
  const r = random(templateId, seed);
  return r(0, 1) === 0
    ? productProblem(r, templateId, seed, meta)
    : quotientProblem(r, templateId, seed, meta);
}
