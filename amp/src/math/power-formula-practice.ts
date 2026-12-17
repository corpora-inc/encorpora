import { rational, type Random } from "./distribution-practice";
import { defineAxis, surfaceStream } from "./variation/axes";

/**
 * Power-formula substitution on `substitute-linear-expression`.
 * Legacy keeps the original linear generator and its random stream.
 *
 * `power-formula-value` is a cost formula with a power: soil for a
 * cube-shaped planter or paint for a cube-shaped box (see `pricing`).
 */
export const substituteTaskAxes = {
  task: defineAxis(
    "task",
    [
      "legacy",
      "cube-volume",
      "cube-surface-area",
      "power-formula-value",
    ] as const,
    {
      legacy: "legacy",
      silentLegacy: true,
      since: 2,
      weights: [3, 2, 2, 2],
    },
  ),
} as const;

export type PowerTask =
  | "cube-volume"
  | "cube-surface-area"
  | "power-formula-value";

const SIDES: readonly { n: number; d: number; decimal?: string }[] = [
  { n: 1, d: 2, decimal: "0.5" },
  { n: 3, d: 4, decimal: "0.75" },
  { n: 3, d: 2, decimal: "1.5" },
  { n: 2, d: 1 },
  { n: 3, d: 1 },
  { n: 4, d: 1 },
  { n: 5, d: 1 },
];

const UNITS = ["centimeter", "meter", "inch"] as const;
type Unit = (typeof UNITS)[number];

export interface PowerBuilt {
  prompt: string;
  answer: string;
  label: string;
  hint: string;
  explanation: string[];
}

const texNumber = (n: number, d = 1) => {
  const text = rational(n, d);
  const parts = /^(-?)(\d+)\/(\d+)$/.exec(text);
  return parts ? `${parts[1]}\\frac{${parts[2]}}{${parts[3]}}` : text;
};

const pluralUnit = (unit: Unit, cubic: boolean) => {
  const name = unit === "inch" ? "inches" : `${unit}s`;
  return cubic ? `cubic ${name}` : name;
};

const sideUnit = (n: number, d: number, unit: Unit) => {
  if (n > d) return unit === "inch" ? "inches" : `${unit}s`;
  return unit;
};

function cube(
  r: Random,
  task: "cube-volume" | "cube-surface-area",
): PowerBuilt {
  const side = SIDES[r(0, SIDES.length - 1)]!;
  const style =
    side.d === 1 ? "whole" : r(0, 1) === 0 ? "fraction" : "decimal";
  const unit = UNITS[r(0, UNITS.length - 1)]!;
  const volume = task === "cube-volume";
  const answer = volume
    ? rational(side.n ** 3, side.d ** 3)
    : rational(6 * side.n * side.n, side.d * side.d);
  const shown =
    style === "decimal"
      ? (side.decimal ?? texNumber(side.n, side.d))
      : texNumber(side.n, side.d);
  const exact = texNumber(side.n, side.d);
  const powerOf = (exp: number) =>
    exact.includes("\\frac")
      ? `\\left(${exact}\\right)^{${exp}}`
      : `${exact}^{${exp}}`;
  const times = (count: number) => Array.from({ length: count }, () => exact).join("\\times ");
  const noun = sideUnit(side.n, side.d, unit);
  const resultUnit = volume
    ? pluralUnit(unit, true)
    : `square ${unit === "inch" ? "inches" : `${unit}s`}`;
  const formula = volume ? "V=s^{3}" : "A=6s^{2}";
  const ask = volume ? "volume" : "surface area";
  const prompt = `A cube has side length $${shown}$ ${noun}. Its ${ask} is $${formula}$. What is its ${ask}, in ${resultUnit}?`;
  const replaced =
    style === "whole"
      ? `Replace $s$ with ${side.n}.`
      : style === "decimal"
        ? `$${shown}$ is the same as $${exact}$. Replace $s$ with $${exact}$.`
        : `Replace $s$ with $${exact}$.`;
  if (volume) {
    const squared = rational(side.n ** 2, side.d ** 2);
    const tripled = rational(3 * side.n, side.d);
    const numeratorOnly =
      side.d === 1 ? null : rational(side.n ** 3, side.d);
    if (
      squared === answer ||
      tripled === answer ||
      numeratorOnly === answer
    )
      throw new Error(`Cube volume distractor matches ${answer}`);
    const explanation = [
      "A cube's volume is the side used three times. $V=s^{3}$ means $s \\times s \\times s$.",
      `${replaced} Then $${powerOf(3)} = ${times(3)} = ${texNumber(side.n ** 3, side.d ** 3)}$.`,
      squared === tripled
        ? `Multiplying the side by 3 gives $${texNumber(3 * side.n, side.d)}$, and squaring the side also gives $${texNumber(side.n ** 2, side.d ** 2)}$. The cube uses three factors, so it is $${texNumber(side.n ** 3, side.d ** 3)}$.`
        : `Multiplying the side by 3 gives $${texNumber(3 * side.n, side.d)}$. Squaring the side gives $${texNumber(side.n ** 2, side.d ** 2)}$. Neither uses the side three times.`,
      ...(numeratorOnly
        ? [
            `Cubing only the numerator gives $${texNumber(side.n ** 3, side.d)}$. The denominator has to be cubed too.`,
          ]
        : []),
      `The volume is $${texNumber(side.n ** 3, side.d ** 3)}$ ${resultUnit}.`,
    ];
    return {
      prompt,
      answer,
      label: `Volume in ${resultUnit}`,
      hint: `${replaced} The exponent 3 means three factors of that side.`,
      explanation,
    };
  }
  const faceValue = rational(side.n ** 2, side.d ** 2);
  const sixSide = rational(6 * side.n, side.d);
  const squaredCoef = rational(36 * side.n * side.n, side.d * side.d);
  const cubed = rational(6 * side.n ** 3, side.d ** 3);
  if ([sixSide, squaredCoef, cubed].includes(answer))
    throw new Error(`Cube surface distractor matches ${answer}`);
  const face = texNumber(side.n ** 2, side.d ** 2);
  const area = texNumber(6 * side.n * side.n, side.d * side.d);
  const sixTimesSide = texNumber(6 * side.n, side.d);
  const sixSquared = texNumber(36 * side.n * side.n, side.d * side.d);
  const cubedThenSix = texNumber(6 * side.n ** 3, side.d ** 3);
  return {
    prompt,
    answer,
    label: `Surface area in ${resultUnit}`,
    hint: `${replaced} Square the side first, then multiply by 6. The 6 counts the faces and stays outside the square.`,
    explanation: [
      "A cube has 6 square faces. $A=6s^{2}$ means 6 times the area of one face, and one face is the side times itself.",
      `${replaced} One face is $${powerOf(2)} = ${times(2)} = ${face}$. Then $6 \\times ${face} = ${area}$.`,
      `Putting the 6 inside the square gives $${sixSquared}$. Dropping the square gives $${sixTimesSide}$. Using a cube instead of a square gives $${cubedThenSix}$.`,
      `The surface area is $${area}$ ${resultUnit}.`,
    ],
  };
}

/**
 * A cost formula with a power, in a context where the power is natural:
 * soil to fill a cube-shaped planter at a price per cubic foot, C = ps^3,
 * or paint for all six faces of a cube-shaped box at a price per square
 * foot, C = 6ps^2. The price is at least 2 in the fill formula and the
 * paint formula leads with 6, so putting the coefficient inside the power
 * always changes the value. Totals are whole cents from 1 to 200 dollars.
 */
type CostContext = "fill" | "paint";

/** Prices in cents. */
const FILL_PRICES = [240, 320, 400, 480, 600, 640, 800, 960] as const;
const PAINT_PRICES = [25, 50, 75, 125, 150, 200] as const;
const FILL_SIDES = SIDES.filter((s) => s.n / s.d <= 3);
const PAINT_SIDES = SIDES.filter((s) => s.n / s.d <= 4);

export interface CostDraw {
  context: CostContext;
  /** Price in cents per cubic or square foot. */
  price: number;
  n: number;
  d: number;
}

/** The cost in cents, or null when it is not a whole number of cents. */
export function costCents(draw: CostDraw): number | null {
  const top =
    draw.context === "fill"
      ? draw.price * draw.n ** 3
      : 6 * draw.price * draw.n ** 2;
  const bottom = draw.context === "fill" ? draw.d ** 3 : draw.d ** 2;
  return top % bottom === 0 ? top / bottom : null;
}

/** 8.10, 0.75, 18: money as written on a price tag. */
export const money = (cents: number) =>
  cents % 100 === 0
    ? String(cents / 100)
    : `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

const key = (cents: number) =>
  cents % 100 === 0
    ? String(cents / 100)
    : (cents / 100).toFixed(2).replace(/0$/, "");

export function drawCost(r: Random): CostDraw {
  for (let attempt = 0; attempt < 200; attempt++) {
    const context: CostContext = r(0, 1) === 0 ? "fill" : "paint";
    const prices = context === "fill" ? FILL_PRICES : PAINT_PRICES;
    const sides = context === "fill" ? FILL_SIDES : PAINT_SIDES;
    const side = sides[r(0, sides.length - 1)]!;
    const draw = {
      context,
      price: prices[r(0, prices.length - 1)]!,
      n: side.n,
      d: side.d,
    };
    const cents = costCents(draw);
    if (cents == null || cents < 100 || cents > 20000) continue;
    // The total must not be a number the prompt already shows.
    const shown = [draw.price, 100 * draw.n, 100 * draw.d, 200, 300, 600];
    if (shown.includes(cents) || cents * draw.d === 100 * draw.n) continue;
    return draw;
  }
  throw new Error("Could not draw a cost formula");
}

function pricing(r: Random): PowerBuilt {
  const draw = drawCost(r);
  const cents = costCents(draw)!;
  const fill = draw.context === "fill";
  const side = texNumber(draw.n, draw.d);
  const sideWords = `$${side}$ ${draw.n > draw.d ? "feet" : "foot"}`;
  const price = money(draw.price);
  const e = fill ? 3 : 2;
  const powerOf =
    draw.d === 1 ? `${side}^{${e}}` : `\\left(${side}\\right)^{${e}}`;
  const factors = Array.from({ length: e }, () => side).join("\\times ");
  const power = texNumber(draw.n ** e, draw.d ** e);
  const amountTop = fill ? draw.n ** 3 : 6 * draw.n ** 2;
  const amountBottom = draw.d ** e;
  const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
  const common = g(amountTop, amountBottom);
  const top = amountTop / common;
  const bottom = amountBottom / common;
  const amount = texNumber(top, bottom);
  const unit = fill ? "cubic feet" : "square feet";
  const times =
    bottom === 1
      ? `$${price} \\times ${amount} = ${money(cents)}$`
      : `$${price} \\times ${amount} = ${price} \\times ${top} \\div ${bottom} = ${money(draw.price * top)} \\div ${bottom} = ${money(cents)}$`;
  const prompt = fill
    ? `Potting soil costs ${price} dollars per cubic foot. The cost in dollars to fill a cube-shaped planter is $C=ps^{3}$, where $p$ is the price per cubic foot and $s$ is the side length in feet. Find $C$ for a planter with side length ${sideWords}.`
    : `Paint costs ${price} dollars per square foot of surface. The cost in dollars to paint all six faces of a cube-shaped box is $C=6ps^{2}$, where $p$ is the price per square foot and $s$ is the side length in feet. Find $C$ for a box with side length ${sideWords}.`;
  const explanation = fill
    ? [
        "The planter holds $s^{3}$ cubic feet of soil, and each cubic foot costs $p$ dollars, so $C=ps^{3}$.",
        `Replace $s$ with $${side}$ and $p$ with ${price}. The power comes first: $${powerOf} = ${factors} = ${power}$ cubic feet.`,
        `Then multiply by the price: ${times}.`,
        "Cubing the price along with the side, $p^{3}s^{3}$, multiplies the price by itself too. Tripling the side or squaring it does not give the space inside the planter.",
        ...(draw.d > 1
          ? [
              `Cubing only the numerator gives $${texNumber(draw.n ** 3, draw.d)}$ cubic feet. The denominator has to be cubed too.`,
            ]
          : []),
        `Filling the planter costs ${money(cents)} dollars.`,
      ]
    : [
        "A cube has 6 square faces. Each face is $s^{2}$ square feet, and each square foot costs $p$ dollars, so $C=6ps^{2}$.",
        `Replace $s$ with $${side}$ and $p$ with ${price}. The power comes first: one face is $${powerOf} = ${factors} = ${power}$ square feet, and six faces are $6 \\times ${power} = ${amount}$ ${unit}.`,
        `Then multiply by the price: ${times}.`,
        "Putting the 6 inside the square, $p(6s)^{2}$, squares the 6 too. Dropping the square, $6ps$, uses a length, not an area. Cubing the side uses volume, not area.",
        `Painting the box costs ${money(cents)} dollars.`,
      ];
  return {
    prompt,
    answer: key(cents),
    label: "Cost in dollars",
    hint: fill
      ? `Replace $s$ with $${side}$. Find $s^{3}$ first, then multiply by the price.`
      : `Replace $s$ with $${side}$. Square the side first, then multiply by 6 and by the price.`,
    explanation,
  };
}

export function buildPowerFormula(
  templateId: string,
  seed: string,
  task: PowerTask,
): PowerBuilt {
  const r = surfaceStream(templateId, seed);
  if (task === "power-formula-value") return pricing(r);
  return cube(r, task);
}
