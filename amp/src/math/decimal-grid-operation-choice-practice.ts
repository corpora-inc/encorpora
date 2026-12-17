import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { decimal, fixed } from "./decimal-models";
import { count } from "./agreement";
import { wordingSince } from "./variation/axes";
import { figureOptionIds } from "./figure-choice";
import {
  asScene,
  groupedHundredths,
  MAX_DRAWN_GROUPS,
  productElements,
  productSquares,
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
      version: 2,
      reprintsFrom: 1,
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
  const full = Math.floor(overlap / 10);
  const candidates: ProductModel[] = [
    {
      kind: "overlap",
      squares: overlap,
      label: `${count(a, "column")} tinted one color and ${count(b, "row")} tinted another. Their overlap is an outlined block of ${overlap} hundredths.`,
      feedback: "",
    },
    {
      kind: "union",
      squares: productSquares("union", a, b),
      label: `${count(a, "column")} and ${count(b, "row")} are shaded together, ${productSquares("union", a, b)} hundredths in all.`,
      feedback:
        "Those squares are the columns and the rows added together. A product is only the overlap, where the column tint and the row tint meet.",
    },
    // The product read as tenths fills up to four grids; past that it is
    // too small to read, and the other readings stand in.
    ...(overlap <= 40
      ? [
          {
            kind: "place" as const,
            squares: productSquares("place", a, b),
            label:
              full === 0
                ? `${count(overlap, "column")} ${overlap === 1 ? "is" : "are"} shaded, ${overlap * 10} hundredths.`
                : overlap % 10 === 0
                  ? `${wordingSince(2) ? `${full} ${full === 1 ? "grid" : "grids"} of hundredths` : count(full, "full hundredths grid")} ${full === 1 ? "is" : "are"} shaded, ${overlap * 10} hundredths.`
                  : `${wordingSince(2) ? `${full} ${full === 1 ? "grid" : "grids"} of hundredths` : count(full, "full hundredths grid")} and ${count(overlap % 10, "column")} are shaded, ${overlap * 10} hundredths.`,
            feedback: `Tenths times tenths make hundredths. ${tenths(a)} times ${tenths(b)} is ${hundredths(overlap)}, not ${tenths(overlap)}.`,
          },
        ]
      : []),
    {
      kind: "columns",
      squares: 10 * a,
      label: `${count(a, "column")} ${a === 1 ? "is" : "are"} shaded, ${10 * a} hundredths.`,
      feedback: `That shows only ${tenths(a)}. The second factor tells how much of those columns to take.`,
    },
    {
      kind: "rows",
      squares: 10 * b,
      label: `${count(b, "row")} ${b === 1 ? "is" : "are"} shaded, ${10 * b} hundredths.`,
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
  role: "answer" | "quotative" | "whole" | "tenths" | "place";
}

/** One equal group of the answer model is the quotient. The others are not.
 * A dividend in hundredths is misread by rounding it down to tenths; a
 * dividend in tenths, such as 1.20, by reading its tenths as hundredths. */
export function quotientModels(D: number, k: number): QuotientModel[] {
  const g = D / k;
  const dropped = D - 100;
  const third =
    D % 10 === 0
      ? {
          shaded: D / 10,
          role: "place" as const,
          feedback: `${fixed(D, 2)} is ${D / 10} tenths, which is ${D} hundredths. Reading the tenths as hundredths shades only ${D / 10} squares.`,
        }
      : {
          shaded: Math.floor(D / 10) * 10,
          role: "tenths" as const,
          feedback:
            "Rounding the dividend down to tenths drops hundredths that are really there. Keep every shaded square.",
        };
  const label = (shaded: number, groups: number, size: number) =>
    `${shaded} hundredths are shaded in ${groups} equal groups of ${size}.`;
  return [
    {
      shaded: D,
      groupSize: g,
      groups: k,
      role: "answer",
      label: label(D, k, g),
      feedback: "",
    },
    {
      shaded: D,
      groupSize: k,
      groups: g,
      role: "quotative",
      label: label(D, g, k),
      feedback: `Those groups each hold ${k} hundredths. The ${k} in the division is the number of groups, and one group is the quotient.`,
    },
    {
      shaded: dropped,
      groupSize: dropped / k,
      groups: k,
      role: "whole",
      label: label(dropped, k, dropped / k),
      feedback:
        "The full hundred of the whole is part of the dividend. Leaving it out keeps only the hundredths past 1.",
    },
    {
      ...third,
      groupSize: third.shaded / k,
      groups: k,
      label: label(third.shaded, k, third.shaded / k),
    },
  ];
}

/** A dividend from 1.10 to 2.00 whose four models are distinct and
 * drawable. Dropping the whole must leave equal groups, so the divisor
 * divides 100 (4 or 5; 2 would make the groups-of-k reading more groups
 * than one scene can outline). */
export function quotientDrawIsLegal(D: number, k: number): boolean {
  if (k < 2 || k > 6 || D < 110 || D > 200 || D % k !== 0) return false;
  const g = D / k;
  if (g < 5 || g === k || g > MAX_DRAWN_GROUPS) return false;
  if ((D - 100) % k !== 0) return false;
  const third = D % 10 === 0 ? D / 10 : Math.floor(D / 10) * 10;
  if (third % k !== 0 || third === D - 100) return false;
  const sizes = [g, k, (D - 100) / k, third / k];
  return new Set(sizes).size === 4 && sizes.every((n) => n >= 1);
}

function card(elements: ReturnType<typeof productElements>, wide: boolean) {
  return asScene(elements, wide ? 270 : 240, wide ? 260 : 220);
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
    hint: `${tenths(a)} is ${wordingSince(2) ? count(a, "column") : `${a} columns`} of a hundredths grid. Take ${tenths(b)} of those columns. The overlap is the product.`,
    explanation: [
      `Tenths times tenths make hundredths. ${tenths(a)} is ${a} of 10 columns.`,
      `Taking ${tenths(b)} of those columns leaves a block ${a} across and ${b} down.`,
      `That block has ${a} × ${b} = ${wordingSince(2) ? count(a * b, "hundredth") : `${a * b} hundredths`}, which is ${hundredths(a * b)}.`,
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
  for (let n = 0; n < 200 && !quotientDrawIsLegal(D, k); n++) {
    k = r(4, 5);
    const g = r(Math.ceil(110 / k), Math.floor(200 / k));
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
    // One grid is drawn at the size of each grid in a pair.
    scene: asScene(
      groupedHundredths(model.shaded, model.groupSize),
      model.shaded > 100 ? 270 : 160,
      model.shaded > 100 ? 160 : 130,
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
    hint: `Shade ${fixed(D, 2)}, which is ${wordingSince(2) ? count(D, "hundredth") : `${D} hundredths`}. Then split that shading into ${k} equal groups. One group is the quotient.`,
    explanation: [
      `${fixed(D, 2)} is ${wordingSince(2) ? count(D, "hundredth") : `${D} hundredths`}. The model shades all ${D} of them.`,
      `Those squares are dealt into ${k} equal groups, so each group has ${D} ÷ ${k} = ${g} squares.`,
      `${wordingSince(2) ? count(g, "hundredth") : `${g} hundredths`} is ${hundredths(g)}. One group is the quotient, so ${fixed(D, 2)} ÷ ${k} = ${hundredths(g)}.`,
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
