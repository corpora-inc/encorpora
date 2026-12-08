import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { fixed } from "./decimal-models";
import { count } from "./agreement";
import { asScene, gridPath, productElements } from "./decimal-grid-scenes";
import { serializeSelection } from "./selection-response";
import type { Element } from "./scene/spec";

const figures = {
  requiredResponseCapability: "multi-select-v1",
  requiredFigureCapability: "scenes-v1",
} as const;

export const decimalProductModelsSelectTemplates: readonly TemplateMetadata[] =
  [
    {
      id: "decimal-product-models-select",
      version: 1,
      title: "Select the models of a decimal product",
      skillId: "decimal-arithmetic",
      gradeBand: "3–5",
      ...figures,
      description:
        "Select both hundredths models of a product of two different tenths, including the swapped rows and columns, and reject a same-size product of different tenths.",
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

/** Asked factors, then another pair with the same product. */
export const PRODUCT_PAIRS = [
  [3, 8, 4, 6],
  [8, 3, 6, 4],
  [2, 9, 3, 6],
  [9, 2, 6, 3],
  [2, 6, 3, 4],
  [6, 2, 4, 3],
  [4, 6, 8, 3],
  [6, 4, 3, 8],
  [3, 4, 2, 6],
  [4, 3, 6, 2],
  [3, 6, 2, 9],
  [6, 3, 9, 2],
] as const;

export interface SelectModel {
  letter: string;
  kind: "overlap" | "union" | "added";
  left: number;
  right: number;
  squares: number;
}

/** The two orientations of the asked product, then its wrong readings. In
 * an overlap model `left` columns and `right` rows are tinted. */
export function selectModels(
  a: number,
  b: number,
  c: number,
  d: number,
): Omit<SelectModel, "letter">[] {
  return [
    { kind: "overlap", left: a, right: b, squares: a * b },
    { kind: "overlap", left: b, right: a, squares: a * b },
    { kind: "union", left: a, right: b, squares: 10 * a + 10 * b - a * b },
    { kind: "overlap", left: c, right: d, squares: c * d },
    { kind: "added", left: a, right: b, squares: 10 * a + b },
  ];
}

/** What a screen reader hears for one model. */
function describe(model: SelectModel): string {
  const { letter, left, right } = model;
  if (model.kind === "overlap")
    return `${letter}: ${count(left, "column")} and ${count(right, "row")} tinted, overlap outlined.`;
  if (model.kind === "union")
    return `${letter}: ${count(left, "column")} and ${count(right, "row")} shaded in one color.`;
  return `${letter}: ${count(left, "column")} and ${count(right, "more square")} shaded.`;
}

/** One lettered hundredths grid. Ids start with the letter. */
function modelElements(model: SelectModel, x: number, y: number): Element[] {
  const { letter, left, right } = model;
  const label: Element = {
    type: "text",
    id: `${letter}name`,
    at: [x, y + 12.4],
    text: letter,
    font: "sans",
    bold: true,
    align: [-1, -1],
  };
  if (model.kind !== "added")
    return [
      label,
      ...productElements(
        model.kind === "overlap" ? "overlap" : "union",
        left,
        right,
        letter,
        x,
        y,
      ),
    ];
  return [
    label,
    {
      type: "rect",
      id: `${letter}cols`,
      at: [x, y],
      size: [left, 10],
      fill: "accent-fill",
    },
    {
      type: "rect",
      id: `${letter}more`,
      at: [x + left, y + 10 - right],
      size: [1, right],
      fill: "accent-fill",
    },
    gridPath(`${letter}lines`, x, y),
  ];
}

const OPTION = ["option-a", "option-b", "option-c", "option-d", "option-e"];
const LETTER = ["A", "B", "C", "D", "E"];

export function generateDecimalProductModelsSelect(
  templateId: string,
  seed: string,
): GeneratedProblem {
  const meta = decimalProductModelsSelectTemplates.find((t) => t.id === templateId);
  if (!meta) throw new Error(`Unknown template ${templateId}`);
  if (typeof seed !== "string" || seed.length < 1 || seed.length > 128)
    throw new Error("Seed must contain 1–128 characters");
  const r = random(templateId, seed);
  const [a, b, c, d] = PRODUCT_PAIRS[r(0, PRODUCT_PAIRS.length - 1)]!;
  const models = selectModels(a, b, c, d);
  for (let i = models.length - 1; i > 0; i--) {
    const j = r(0, i);
    [models[i], models[j]] = [models[j]!, models[i]!];
  }
  const labeled = models.map((model, index) => ({
    ...model,
    letter: LETTER[index]!,
  }));
  // Two grids across, so a square stays large enough to count on a phone.
  const elements = labeled.flatMap((model, index) =>
    modelElements(model, (index % 2) * 13, (2 - Math.floor(index / 2)) * 14.5),
  );
  const options = labeled.map((model, index) => ({
    id: OPTION[index]!,
    label: `Model ${model.letter}`,
  }));
  const correct = labeled
    .filter(
      (model) =>
        model.kind === "overlap" &&
        ((model.left === a && model.right === b) ||
          (model.left === b && model.right === a)),
    )
    .map((model) => options[LETTER.indexOf(model.letter)]!.id);
  return {
    public: {
      id: createHash("sha256")
        .update(JSON.stringify([templateId, 1, seed]))
        .digest("hex"),
      templateId,
      templateVersion: 1,
      seed,
      prompt: `Select the 2 models that show ${fixed(a, 1)} × ${fixed(b, 1)} = ${fixed(a * b, 2)}.`,
      skillId: meta.skillId,
      figure: {
        kind: "scene",
        scene: asScene(
          elements,
          300,
          560,
          `Five hundredths grids. ${labeled.map(describe).join(" ")}`,
        ),
      },
      response: {
        kind: "multi-select",
        label: "Choose 2",
        selectionCount: 2,
        options,
      },
    },
    answer: serializeSelection(correct),
    hint: `${fixed(a, 1)} by ${fixed(b, 1)} is the overlap of ${a} and ${b}. Turning the block swaps ${a} and ${b} and keeps the same product.`,
    explanation: [
      `${fixed(a, 1)} times ${fixed(b, 1)} is an overlap of ${a} by ${b}, which is ${a * b} hundredths, or ${fixed(a * b, 2)}.`,
      `An overlap of ${b} by ${a} is the same product turned the other way.`,
      `An overlap of ${c} by ${d} also has ${c * d} hundredths, but those are different factors.`,
      `Shading the columns and the rows together, or the columns plus ${b} extra squares, is not the overlap.`,
    ],
  };
}
