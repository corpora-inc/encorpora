import { rational, type Random } from "./distribution-practice";
import { defineAxis, surfaceStream } from "./variation/axes";

/**
 * Power-formula substitution on `substitute-linear-expression`.
 * Legacy keeps the original linear generator and its random stream.
 *
 * The power's coefficient starts at 2: a coefficient of 1 makes
 * (1·n)^e the same as 1·n^e. Exponent 2 with n = 2 is excluded because
 * reading the exponent as multiplication then gives n·2 = n^2.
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

interface Pricing {
  a: number;
  e: 2 | 3;
  b: number;
  c: number;
  n: number;
}

const formulaTex = (p: Pricing) =>
  `${p.a}n^{${p.e}}${p.b === 1 ? "+n" : `+${p.b}n`}+${p.c}`;

const valueOf = (p: Pricing) => p.a * p.n ** p.e + p.b * p.n + p.c;

/** Wrong values named in the explanation. Each must differ from the key. */
export function pricingMistakes(p: Pricing): number[] {
  const key = valueOf(p);
  const coefficientSquared = (p.a * p.n) ** p.e + p.b * p.n + p.c;
  const coefficientOnEveryTerm = p.a * (p.n ** p.e + p.b * p.n + p.c);
  const exponentAsFactor = p.a * (p.n * p.e) + p.b * p.n + p.c;
  return [coefficientSquared, coefficientOnEveryTerm, exponentAsFactor].filter(
    (wrong) => wrong !== key,
  );
}

function pricing(r: Random): PowerBuilt {
  const nouns = ["posters", "tickets", "banners", "displays"] as const;
  let drawn: Pricing | undefined;
  for (let attempt = 0; attempt < 40 && !drawn; attempt++) {
    const candidate: Pricing = {
      a: r(2, 6),
      e: r(0, 1) === 0 ? 2 : 3,
      b: r(1, 6),
      c: r(1, 6),
      n: r(2, 6),
    };
    const value = valueOf(candidate);
    const mistakes = pricingMistakes(candidate);
    const shown = new Set([candidate.a, candidate.e, candidate.b, candidate.c, candidate.n]);
    if (
      candidate.e === 2 &&
      candidate.n === 2
    )
      continue;
    if (value > 1000 || value < 1) continue;
    if (mistakes.length < 3) continue;
    if (shown.has(value)) continue;
    if (new Set(mistakes).size < 3) continue;
    drawn = candidate;
  }
  if (!drawn) throw new Error("Could not draw a pricing formula");
  const noun = nouns[r(0, nouns.length - 1)]!;
  const tex = formulaTex(drawn);
  const power = drawn.n ** drawn.e;
  const leading = drawn.a * power;
  const middle = drawn.b * drawn.n;
  const answer = String(valueOf(drawn));
  const [squaredCoef, everyTerm, asFactor] = pricingMistakes(drawn) as [
    number,
    number,
    number,
  ];
  const middleWords =
    drawn.b === 1
      ? `The middle term is just $n$, which is ${drawn.n}.`
      : `The middle term is $${drawn.b} \\times ${drawn.n} = ${middle}$.`;
  return {
    prompt: `The cost in dollars is $C=${tex}$, where $n$ is the number of ${noun}. Find $C$ when $n=${drawn.n}$.`,
    answer,
    label: "Cost in dollars",
    hint: `Replace $n$ with ${drawn.n}. Find $${drawn.n}^{${drawn.e}}$ before you multiply by ${drawn.a} or add.`,
    explanation: [
      `This pricing rule gives the cost in dollars for $n$ ${noun}: $C=${tex}$.`,
      `Replace $n$ with ${drawn.n}. The power comes first: $${drawn.n}^{${drawn.e}} = ${power}$, so $${drawn.a} \\times ${power} = ${leading}$.`,
      `${middleWords} The last term is ${drawn.c}.`,
      `Add $${leading}+${middle}+${drawn.c}=${answer}$. The cost is ${answer} dollars.`,
      `Raising ${drawn.a} along with $n$ to the power ${drawn.e} gives ${squaredCoef}. Multiplying ${drawn.a} by every term gives ${everyTerm}. Reading the exponent as multiplication gives ${asFactor}.`,
    ],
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
