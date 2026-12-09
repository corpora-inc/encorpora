import { plural } from "./agreement";
import type { Random } from "./distribution-practice";
import { iso } from "./scene/components/iso-solid";
import { sceneSchema, type Element, type Point } from "./scene/spec";
import type { SemanticFigure } from "./contracts";

/** Volume from a given base area, or the height that produces a given volume.
 * The base edges stay hidden: a base area is already their product. */
export type PrismTask = "base-area-volume" | "base-area-height";
export type PrismUnit = "cm" | "in" | "ft";
export type PrismModel = {
  task: PrismTask;
  length: number;
  width: number;
  height: number;
  unit: PrismUnit;
  story: boolean;
};

const UNITS: Record<
  PrismUnit,
  { singular: string; square: string; cubic: string }
> = {
  cm: {
    singular: "centimeter",
    square: "square centimeters",
    cubic: "cubic centimeters",
  },
  in: { singular: "inch", square: "square inches", cubic: "cubic inches" },
  ft: { singular: "foot", square: "square feet", cubic: "cubic feet" },
};

const texInt = (n: number) =>
  Math.abs(n) >= 1000
    ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "{,}")
    : String(n);
const prose = (n: number) => n.toLocaleString("en-US");
const amount = (n: number, singular: string) =>
  `${prose(n)} ${n === 1 ? singular : plural(singular)}`;

export function baseFactors(area: number): [number, number][] {
  const pairs: [number, number][] = [];
  for (let length = 2; length <= 12; length++) {
    if (area % length) continue;
    const width = area / length;
    if (width >= 2 && width <= 12) pairs.push([length, width]);
  }
  return pairs;
}

/** Wrong methods must stay off the keyed value. Whole edges in range make
 * that automatic; the echo checks keep a typed given from equaling the answer. */
export function prismDistractors(base: number, height: number, volume: number) {
  return {
    volume: [base + height, base * base * height, base],
    height: [volume - base, volume / (base * base), volume * base],
  };
}

export function drawPrism(r: Random, task: PrismTask): PrismModel {
  for (let attempt = 0; attempt < 40; attempt++) {
    const length = r(2, 12);
    const width = r(2, 12);
    const height = r(2, 15);
    const base = length * width;
    const volume = base * height;
    if (base < 6 || base > 120 || volume > 1200) continue;
    // A typed given must not equal the answer (prompt echo).
    if (height === base || volume === base || volume === height) continue;
    const wrong = prismDistractors(base, height, volume);
    const key = task === "base-area-volume" ? volume : height;
    const bank = task === "base-area-volume" ? wrong.volume : wrong.height;
    if (new Set([key, ...bank]).size !== 4) continue;
    if (bank.some((value) => value === key)) continue;
    const unit = (["cm", "in", "ft"] as const)[r(0, 2)]!;
    return {
      task,
      length,
      width,
      height,
      unit,
      story: r(0, 1) === 1,
    };
  }
  throw new Error("No prism with a base area and height in range");
}

function boxFigure(baseLabel: string, heightLabel: string): SemanticFigure {
  const L = 3.4,
    W = 2.2,
    H = 2.6;
  const p = (x: number, y: number, z: number): Point => iso(x, y, z);
  const face = (
    id: string,
    points: Point[],
    fill: "accent-strong" | "accent-fill" | "empty",
  ): Element => ({ type: "polygon", id, points, fill });
  const edge = (id: string, a: Point, b: Point): Element => ({
    type: "segment",
    id,
    from: a,
    to: b,
    stroke: "ink",
    width: 2,
  });
  const outline: [string, Point, Point][] = [
    ["top-back", p(0, 0, H), p(L, 0, H)],
    ["top-right", p(L, 0, H), p(L, W, H)],
    ["top-front", p(L, W, H), p(0, W, H)],
    ["top-left", p(0, W, H), p(0, 0, H)],
    ["front-bottom", p(0, W, 0), p(L, W, 0)],
    ["right-bottom", p(L, W, 0), p(L, 0, 0)],
    ["left-up", p(0, W, 0), p(0, W, H)],
    ["front-up", p(L, W, 0), p(L, W, H)],
    ["right-up", p(L, 0, 0), p(L, 0, H)],
  ];
  const elements: Element[] = [
    face("top", [p(0, 0, H), p(L, 0, H), p(L, W, H), p(0, W, H)], "accent-strong"),
    face(
      "front",
      [p(0, W, 0), p(L, W, 0), p(L, W, H), p(0, W, H)],
      "accent-fill",
    ),
    face("side", [p(L, 0, 0), p(L, W, 0), p(L, W, H), p(L, 0, H)], "empty"),
    ...outline.map(([id, a, b]) => edge(id, a, b)),
    {
      type: "text",
      id: "base",
      at: p(0, 0, H),
      text: baseLabel,
      font: "sans",
      size: "sm",
      bold: true,
      halo: true,
      align: [0, 1],
      // Pixel y grows downward. The only seat is above the back corner:
      // a short label fits inside the top face and would be parked there.
      place: [[0, -18, 0, 1]],
    },
    {
      type: "text",
      id: "height",
      at: p(L, 0, H / 2),
      text: heightLabel,
      font: "sans",
      size: "sm",
      bold: true,
      halo: true,
      align: [-1, 0],
      place: [
        [10, 0, -1, 0],
        [10, 12, -1, 1],
        [10, -12, -1, -1],
      ],
    },
    {
      type: "text",
      id: "scale",
      at: p(L / 2, W, 0),
      text: "Not to scale",
      font: "sans",
      size: "sm",
      align: [0, -1],
      place: [
        [0, -14, 0, -1],
        [0, -28, 0, -1],
      ],
    },
  ];
  return {
    kind: "scene",
    scene: sceneSchema.parse({
      v: 1,
      width: 320,
      maxHeight: 300,
      title: "Rectangular box",
      note: "The box is not drawn to scale. Read the labels.",
      elements,
    }),
  };
}

export type PrismSurface = {
  prompt: string;
  response: { kind: "number"; label: string };
  answer: string;
  hint: string;
  explanation: string[];
  figure: SemanticFigure;
  model: PrismModel;
};

export function prismBaseArea(r: Random, task: string, fixed?: PrismModel): PrismSurface {
  const model =
    fixed ?? drawPrism(r, task === "base-area-height" ? "base-area-height" : "base-area-volume");
  const names = UNITS[model.unit];
  const base = model.length * model.width;
  const volume = base * model.height;
  const heightTask = model.task === "base-area-height";
  const linear = amount(model.height, names.singular);
  const baseWords = `${prose(base)} ${names.square}`;
  const volumeWords = `${prose(volume)} ${names.cubic}`;
  const prompt = heightTask
    ? model.story
      ? `A rectangular tank has a volume of ${volumeWords} and a base area of ${baseWords}. How tall is it?`
      : `A right rectangular prism has a volume of ${volumeWords} and a base area of ${baseWords}. What is its height?`
    : model.story
      ? `A rectangular storage box has a base area of ${baseWords}. It is ${linear} tall. What is its volume?`
      : `A right rectangular prism has a base area of ${baseWords} and a height of ${linear}. What is its volume?`;
  const short = model.unit;
  const figure = boxFigure(
    `${base} ${short}²`,
    heightTask ? "?" : `${model.height} ${short}`,
  );
  const answer = String(heightTask ? model.height : volume);
  const hint = heightTask
    ? `Base area times height equals volume. Divide the volume, ${volumeWords}, by the base area, ${baseWords}.`
    : `The base area, ${baseWords}, tells how many unit cubes fit in one layer. How many layers fill a height of ${linear}?`;
  const explanation = heightTask
    ? [
        `The base area $B$ is already the product of the two base edges. The volume of a right rectangular prism is $V = B \\times h$.`,
        `The volume is ${volumeWords} and the base area is ${baseWords}, so $h = ${texInt(volume)} \\div ${texInt(base)} = ${texInt(model.height)}$.`,
        `The height is ${linear}.`,
      ]
    : [
        `The base area $B$ is the number of unit squares that cover one layer. Here $B = ${texInt(base)}$, so one layer holds ${prose(base)} unit cubes.`,
        `The height is ${linear}, so the prism holds ${model.height} layers. Replace the two base edges by $B$ in $V = \\ell \\times w \\times h$: $V = B \\times h = ${texInt(base)} \\times ${texInt(model.height)} = ${texInt(volume)}$.`,
        `Square units times a length are cubic units. The volume is ${volumeWords}.`,
      ];
  return {
    prompt,
    response: {
      kind: "number",
      label: heightTask ? `Height in ${plural(names.singular)}` : `Volume in ${names.cubic}`,
    },
    answer,
    hint,
    explanation,
    figure,
    model,
  };
}
