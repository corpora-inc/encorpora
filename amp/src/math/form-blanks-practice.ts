import type { TemplateMetadata } from "./contracts";
import { defineAxis, wordingSince } from "./variation/axes";
import {
  cardTray,
  defineGenerate,
  entry,
  frac,
  grouped,
  inlineSentence,
  multiPartCapability,
  multiPartProblem,
  need,
  pick,
  plain,
  shuffle,
  slotOf,
  type Slot,
} from "./multi-part-support";

/** Other forms of one number or relation, chosen piece by piece
 * (multi-part-choice-v1): a fraction as a decimal and a percent, a decimal as
 * a mixed number, the solution of an inequality, a proportion, the meaning of
 * the parts of an exponential model, and an estimate of $\pi$. */
export const formBlanksTemplates: readonly TemplateMetadata[] = [
  {
    id: "fraction-forms-blanks",
    version: 1,
    title: "A fraction as a decimal and a percent",
    skillId: "percentages",
    gradeBand: "6–8",
    ...multiPartCapability,
    description:
      "Write a fraction with denominator 4, 5, 8, 20 or 25 as a decimal and as a percent by choosing both, with place-shift and digit-copy errors as distractors.",
  },
  {
    id: "decimal-mixed-number-blanks",
    version: 1,
    title: "A decimal as a mixed number",
    skillId: "decimal-fractions",
    gradeBand: "3–5",
    ...multiPartCapability,
    description:
      "Write a decimal with a whole part and tenths or hundredths as a mixed number by choosing the whole number, the numerator and the denominator of ten or one hundred.",
  },
  {
    id: "inequality-solution-blanks",
    version: 1,
    title: "Solve two inequalities with a negative coefficient",
    skillId: "linear-inequalities",
    gradeBand: "6–8",
    ...multiPartCapability,
    description:
      "Choose the solution of each of two inequalities whose coefficient of the variable is negative; distractors keep the sign, flip it with the wrong number, or ignore the constant.",
  },
  {
    id: "conversion-proportion-blanks",
    // 2: many unit pairs, either unit first, either amount unknown.
    version: 2,
    reprintsFrom: 1,
    title: "Set up a unit conversion proportion",
    skillId: "ratios",
    gradeBand: "6–8",
    ...multiPartCapability,
    description:
      "Complete the proportion that converts one unit to another, such as yards to meters or pounds to kilograms, by choosing each of its four parts from the conversion factor, the amount, the unknown and a card that does not belong.",
  },
  {
    id: "exponential-parameters-blanks",
    version: 1,
    title: "Read the parts of an exponential model",
    skillId: "exponential-models",
    gradeBand: "9–12",
    ...multiPartCapability,
    description:
      "For $y = a \\cdot b^t$ with a growth or decay factor, choose the initial value, whether the quantity increases or decreases, and the percent rate each period.",
  },
  {
    id: "circle-estimate-blanks",
    version: 1,
    title: "Estimate a circle with 3.14",
    skillId: "circle-measurement",
    gradeBand: "6–8",
    ...multiPartCapability,
    description:
      "Find the area of a circle from its diameter using 3.14, choosing the radius and the area, or choose which measurements to divide to estimate $\\pi$ and the quotient.",
  },
];

/* ---------- a fraction as a decimal and a percent ---------- */
export const fractionFormsAxes = {
  denominator: defineAxis("denominator", [
    "eighths",
    "fifths-and-twentieths",
    "quarters-and-twenty-fifths",
  ] as const),
} as const;
const FRACTIONS: Record<
  (typeof fractionFormsAxes.denominator.values)[number],
  readonly (readonly [number, number])[]
> = {
  eighths: [
    [1, 8],
    [3, 8],
    [5, 8],
    [7, 8],
  ],
  "fifths-and-twentieths": [
    [1, 5],
    [2, 5],
    [3, 5],
    [4, 5],
    [1, 20],
    [3, 20],
    [7, 20],
    [9, 20],
    [11, 20],
    [13, 20],
    [17, 20],
    [19, 20],
  ],
  "quarters-and-twenty-fifths": [
    [1, 4],
    [3, 4],
    [3, 25],
    [7, 25],
    [9, 25],
    [11, 25],
    [12, 25],
    [18, 25],
    [21, 25],
    [24, 25],
  ],
} as const;

/* ---------- a decimal as a mixed number ---------- */
export const mixedNumberAxes = {
  places: defineAxis("places", ["tenths", "hundredths"] as const),
} as const;

/* ---------- inequalities ---------- */
export const inequalityAxes = {
  relations: defineAxis("relations", ["strict", "with-equal"] as const),
} as const;

/* ---------- conversion ---------- */
export const conversionAxes = {
  amount: defineAxis("amount", ["tens", "hundreds"] as const),
  /** Which amount is unknown: the unit the factor gives, or the one it counts. */
  find: defineAxis("find", ["given-unit", "one-unit"] as const, {
    since: 2,
    silentLegacy: true,
  }),
  /** Which unit both ratios put first. */
  first: defineAxis("first", ["one-unit", "given-unit"] as const, {
    since: 2,
    silentLegacy: true,
  }),
} as const;
/** One `one` is about `factor` of the `given` unit. `inverse` is the factor
 * the other way round: the card that does not belong. */
const CONVERSIONS = [
  {
    one: ["yard", "yards"],
    given: ["meter", "meters"],
    factor: 0.91,
    inverse: 1.1,
  },
  {
    one: ["inch", "inches"],
    given: ["centimeter", "centimeters"],
    factor: 2.54,
    inverse: 0.39,
  },
  {
    one: ["foot", "feet"],
    given: ["centimeter", "centimeters"],
    factor: 30.5,
    inverse: 0.033,
  },
  {
    one: ["mile", "miles"],
    given: ["kilometer", "kilometers"],
    factor: 1.6,
    inverse: 0.63,
  },
  {
    one: ["kilometer", "kilometers"],
    given: ["mile", "miles"],
    factor: 0.62,
    inverse: 1.61,
  },
  {
    one: ["kilogram", "kilograms"],
    given: ["pound", "pounds"],
    factor: 2.2,
    inverse: 0.45,
  },
  {
    one: ["pound", "pounds"],
    given: ["kilogram", "kilograms"],
    factor: 0.45,
    inverse: 2.22,
  },
  {
    one: ["ounce", "ounces"],
    given: ["gram", "grams"],
    factor: 28.4,
    inverse: 0.035,
  },
  {
    one: ["gallon", "gallons"],
    given: ["liter", "liters"],
    factor: 3.8,
    inverse: 0.26,
  },
  {
    one: ["liter", "liters"],
    given: ["quart", "quarts"],
    factor: 1.06,
    inverse: 0.94,
  },
] as const;

/* ---------- exponential ---------- */
export const exponentialAxes = {
  direction: defineAxis("direction", ["decay", "growth"] as const),
} as const;
const MODEL_CONTEXTS = [
  ["The value of a machine", "V", "dollars"],
  ["The population of a town", "P", "people"],
  ["The balance of an account", "B", "dollars"],
] as const;

/* ---------- circle ---------- */
export const circleEstimateAxes = {
  ask: defineAxis("ask", ["area-with-3-14", "estimate-pi"] as const),
} as const;

export const formBlanksAxes = {
  "fraction-forms-blanks": fractionFormsAxes,
  "decimal-mixed-number-blanks": mixedNumberAxes,
  "inequality-solution-blanks": inequalityAxes,
  "conversion-proportion-blanks": conversionAxes,
  "exponential-parameters-blanks": exponentialAxes,
  "circle-estimate-blanks": circleEstimateAxes,
} as const;

const rel = { "<": "<", ">": ">", "<=": "\\le", ">=": "\\ge" } as const;
type Rel = keyof typeof rel;
const flip = (r: Rel): Rel =>
  r === "<" ? ">" : r === ">" ? "<" : r === "<=" ? ">=" : "<=";
const dec = (n: number) => plain(Math.round(n * 1e6) / 1e6);
const mn = (n: number) => (n < 0 ? `−${-n}` : String(n));

export const formBlanksGenerate = defineGenerate(formBlanksTemplates, {
  "fraction-forms-blanks": entry(
    fractionFormsAxes,
    ({ meta, seed, r, axes }) => {
      const [n, d] = pick(r, FRACTIONS[axes.denominator]);
      const value = n / d;
      const percent = value * 100;
      const decimalText = dec(value);
      const percentText = `${dec(percent)}%`;
      const built = inlineSentence([
        `$${frac(n, d)}$ is equal to the decimal `,
        slotOf(
          "decimal",
          "The decimal",
          decimalText,
          [value * 10, value / 10, n / 100, 1 - value].map(dec),
        ),
        " and to the percent ",
        {
          id: "percent",
          label: "The percent",
          correct: percentText,
          wrong: [
            `${dec(percent / 10)}%`,
            `${dec(value)}%`,
            `${Math.round(percent)}%`,
            `${dec(percent * 10)}%`,
            `${dec(percent / 100)}%`,
          ],
          max: 4,
        } as Slot,
        ".",
      ]);
      need(
        Math.round(percent) !== percent || Math.round(percent) === percent,
        "a percent",
      );
      return multiPartProblem(meta, seed, r, {
        prompt: `Write $${frac(n, d)}$ as a decimal and as a percent. Complete the sentence.`,
        layout: "inline",
        label: "Choose a decimal and a percent",
        slots: built.slots,
        sentence: built.sentence,
        hint: `Divide the numerator ${n} by the denominator ${d} to get the decimal. A percent is that decimal multiplied by 100, so move the decimal point two places to the right.`,
        explanation: [
          `A fraction bar means divide: $${frac(n, d)}$ is the top number, ${n}, divided by the bottom number, ${d}.`,
          `Divide: $${n}\\div ${d}=${decimalText}$, so the decimal is ${decimalText}.`,
          `A percent means "out of 100", so multiply the decimal by 100: $${decimalText}\\times 100=${dec(percent)}$.`,
          `Check: ${percentText} means ${dec(percent)} out of 100, which simplifies back to $${frac(n, d)}$.`,
          `So $${frac(n, d)}$ is ${decimalText} as a decimal and ${percentText} as a percent.`,
        ],
      });
    },
  ),

  "decimal-mixed-number-blanks": entry(
    mixedNumberAxes,
    ({ meta, seed, r, axes }) => {
      const whole = r(1, 9);
      const hundredths = axes.places === "hundredths";
      const frac100 = hundredths ? r(1, 99) : r(1, 9);
      need(!hundredths || frac100 % 10 !== 0, "a decimal with two places");
      const den = hundredths ? 100 : 10;
      const text = hundredths
        ? `${whole}.${String(frac100).padStart(2, "0")}`
        : `${whole}.${frac100}`;
      const built = inlineSentence([
        `${text} is the mixed number `,
        slotOf(
          "whole",
          "The whole number",
          whole,
          [whole + 1, frac100, whole - 1, Number(`${whole}${frac100}`)].filter(
            (x) => x > 0,
          ),
        ),
        " and ",
        slotOf(
          "num",
          "The numerator of the fraction",
          frac100,
          [
            whole,
            Number(`${whole}${frac100}`),
            frac100 + 1,
            hundredths ? Math.floor(frac100 / 10) : frac100 + 2,
          ].filter((x) => x > 0),
        ),
        " over ",
        slotOf(
          "den",
          "The denominator of the fraction",
          den,
          [hundredths ? 10 : 100, 1000, frac100, whole],
          4,
        ),
        ".",
      ]);
      return multiPartProblem(meta, seed, r, {
        prompt: `Write ${text} as a mixed number. Complete the sentence.`,
        layout: "inline",
        label: "Choose a number for each gap",
        slots: built.slots,
        sentence: built.sentence,
        hint: `In ${text}, the digits to the left of the decimal point give the whole number. Count the digits to the right of the point: that count tells whether the fraction part is in tenths or hundredths.`,
        explanation: [
          `A mixed number is a whole number and a fraction together. The digits left of the decimal point give the whole number, ${whole}.`,
          `The digits after the decimal point are ${hundredths ? `${String(frac100).padStart(2, "0")}, which is ${frac100} ${frac100 === 1 ? "hundredth" : "hundredths"}` : `${frac100}, which is ${frac100} ${frac100 === 1 ? "tenth" : "tenths"}`}, written as $${frac(frac100, den)}$.`,
          `Put the whole number and the fraction together: ${text} $=${whole}\\frac{${frac100}}{${den}}$.`,
          `So ${text} written as a mixed number is $${whole}\\frac{${frac100}}{${den}}$.`,
        ],
      });
    },
  ),

  "inequality-solution-blanks": entry(
    inequalityAxes,
    ({ meta, seed, r, axes }) => {
      const rels: Rel[] =
        axes.relations === "strict" ? ["<", ">"] : ["<=", ">="];
      const make = () => {
        const a = -r(2, 6);
        const sol = r(-9, 9);
        need(sol !== 0, "a nonzero boundary");
        const b = pick(r, [0, r(1, 9), -r(1, 9)]);
        const c = a * sol + b;
        const op = pick(r, rels);
        const left = `${a}x${b === 0 ? "" : b > 0 ? `+${b}` : `${b}`}`;
        return { a, b, c, sol, op, text: `${left}${rel[op]}${c}` };
      };
      const first = make();
      const second = make();
      need(
        first.text !== second.text && first.op !== second.op,
        "two different inequalities",
      );
      const label = (x: string, op: Rel, v: number) => `$x${rel[op]}${v}$`;
      const slots = [first, second].map((q, i): Slot => {
        const right = flip(q.op);
        return slotOf(
          `q${i + 1}`,
          `The solution of $${q.text}$`,
          label("x", right, q.sol),
          [
            label("x", q.op, q.sol),
            label("x", right, -q.sol),
            label("x", q.op, -q.sol),
            label("x", right, Math.round(q.c / q.a)),
            label("x", right, q.c * -1),
            label("x", right, Math.round(q.c - q.b)),
          ].filter((x) => x !== label("x", right, q.sol)),
          4,
        );
      });
      const tex = (q: typeof first) => q.text;
      return multiPartProblem(meta, seed, r, {
        prompt: `Choose the solution of each inequality: $${tex(first)}$ and $${tex(second)}$.`,
        layout: "slots",
        label: "Choose the solution of each inequality",
        slots,
        hint: `In $${tex(first)}$ the coefficient of $x$ is ${mn(first.a)}, a negative number. Undo the constant first, then divide both sides by ${mn(first.a)}, and think about what dividing by a negative number does to the direction of the inequality.`,
        explanation: [
          `An inequality compares two sides with a symbol such as $<$ or $>$. Its solution is every value of $x$ that makes it true.`,
          `Do the same thing to both sides, as with an equation. One rule is new: multiplying or dividing both sides by a negative number reverses the symbol.`,
          `It reverses because negatives flip order: $2<3$, but $-2>-3$.`,
          ...[first, second].map((q) => {
            const moved = q.c - q.b;
            return `$${tex(q)}$: ${q.b === 0 ? "" : `${q.b > 0 ? `subtract ${q.b}` : `add ${-q.b}`} on both sides to get $${q.a}x${rel[q.op]}${moved}$. Then `}divide both sides by ${mn(q.a)}, a negative number, so reverse the symbol: $x${rel[flip(q.op)]}${q.sol}$.`;
          }),
          `The solutions are $x${rel[flip(first.op)]}${first.sol}$ and $x${rel[flip(second.op)]}${second.sol}$.`,
        ],
      });
    },
  ),

  "conversion-proportion-blanks": entry(
    conversionAxes,
    ({ meta, seed, r, axes }) => {
      if (wordingSince(2)) {
        const c = pick(r, CONVERSIONS);
        const count = r(2, 9) * (axes.amount === "tens" ? 10 : 100);
        const product = count * c.factor;
        const other =
          product >= 1000 ? grouped(Math.round(product)) : dec(product);
        need(
          product < 1000 || Math.abs(product - Math.round(product)) < 1e-6,
          "a whole number above 1,000",
        );
        const factor = dec(c.factor);
        const [one, ones] = c.one;
        const givens = c.given[1];
        const factorText = `${factor} ${c.factor <= 1 ? c.given[0] : givens}`;
        // What the learner knows and what $x$ stands for.
        const findOne = axes.find === "one-unit";
        const known = findOne ? other : dec(count);
        const [knownUnit, wantedUnit] = findOne
          ? [givens, ones]
          : [ones, givens];
        const [left, right] =
          axes.first === "one-unit" ? [ones, givens] : [givens, ones];
        const cards = ["1", factor, known, "$x$", dec(c.inverse)];
        need(new Set(cards).size === 5, "five different cards");
        const bank = cardTray(cards);
        const part = (
          id: string,
          unit: string,
          ratio: "factor" | "amount",
        ): Slot => ({
          id,
          label:
            ratio === "factor"
              ? `The ${unit} in the conversion factor`
              : `The ${unit} to ${unit === knownUnit ? "convert" : "find"}`,
          correct:
            ratio === "factor"
              ? unit === ones
                ? "1"
                : factor
              : unit === knownUnit
                ? known
                : "$x$",
          fixed: bank,
        });
        const slots = [
          part("a", left, "factor"),
          part("b", right, "factor"),
          part("c", left, "amount"),
          part("d", right, "amount"),
        ] as const;
        const built = inlineSentence([
          `${left[0]!.toUpperCase()}${left.slice(1)} to ${right}:\n`,
          slots[0],
          " : ",
          slots[1],
          " = ",
          slots[2],
          " : ",
          slots[3],
        ]);
        const ratioText = slots
          .map((s) => s.correct.replaceAll("$", ""))
          .join(" ");
        const [p, q, s, t] = ratioText.split(" ");
        return multiPartProblem(meta, seed, r, {
          prompt: `One ${one} is about ${factorText}. The first ratio in the proportion is the conversion factor, ${left} to ${right}. Complete the proportion that finds $x$, the number of ${wantedUnit} in ${known} ${knownUnit}. One card is not used.`,
          layout: "cards",
          label: "Put a card in each box",
          slots: built.slots,
          sentence: built.sentence,
          hint: `A proportion says two ratios are equal. Both ratios compare ${left} to ${right}, so ${left} go on the left of each colon. The conversion factor is 1 ${one} to ${factorText}; the other ratio uses ${known} ${knownUnit} and the unknown $x$.`,
          explanation: [
            `A ratio compares two amounts, such as ${left} to ${right}. A proportion says two ratios are equal.`,
            `The conversion factor says 1 ${one} is about ${factorText}. With ${left} first, that ratio is $${p} : ${q}$.`,
            `The amount to convert is ${known} ${knownUnit}, and $x$ is the number of ${wantedUnit}. Keep ${left} first here too: $${s} : ${t}$.`,
            `So the proportion is $${p} : ${q} = ${s} : ${t}$.`,
            findOne
              ? `Each ${one} is ${factorText}, so $x = ${other}\\div ${factor} = ${count}$. So ${other} ${givens} is about ${count} ${ones}.`
              : `${count} ${ones} is ${count} times 1 ${one}, so $x = ${count}\\times ${factor} = ${other}$. So ${count} ${ones} is about ${other} ${givens}.`,
          ],
        });
      }
      const factor = pick(r, [0.9, 0.91]);
      const amount = axes.amount === "tens" ? r(2, 9) * 10 : r(2, 9) * 100;
      const bank = cardTray(["1", dec(factor), String(amount), "$x$"]);
      const slots: Slot[] = [
        {
          id: "a",
          label: "The yards in the conversion factor",
          correct: "1",
          fixed: bank,
        },
        {
          id: "b",
          label: "The meters in the conversion factor",
          correct: dec(factor),
          fixed: bank,
        },
        {
          id: "c",
          label: "The yards to convert",
          correct: String(amount),
          fixed: bank,
        },
        { id: "d", label: "The meters to find", correct: "$x$", fixed: bank },
      ];
      const built = inlineSentence([
        "Yards to meters:\n",
        slots[0]!,
        " : ",
        slots[1]!,
        " = ",
        slots[2]!,
        " : ",
        slots[3]!,
      ]);
      return multiPartProblem(meta, seed, r, {
        prompt: `One yard is about ${dec(factor)} meter. The first ratio in the proportion is the conversion factor, yards to meters. Complete the proportion that finds $x$, the number of meters in ${amount} yards.`,
        layout: "cards",
        label: "Put a card in each box",
        slots: built.slots,
        sentence: built.sentence,
        hint: `A proportion says two ratios are equal. Both ratios compare yards to meters, so yards go on the left of each colon. The conversion factor is 1 yard to ${dec(factor)} meter; the other ratio uses ${amount} yards and the unknown $x$.`,
        explanation: [
          `A ratio compares two amounts, such as yards to meters. A proportion says two ratios are equal.`,
          `The conversion factor is the ratio 1 yard : ${dec(factor)} meter, so it goes first.`,
          `The amount to convert is ${amount} yards : $x$ meters. Keep yards first in both ratios so they compare the same way.`,
          `So the proportion is $1 : ${dec(factor)} = ${amount} : x$.`,
          `${amount} yards is ${amount} times 1 yard, so $x = ${amount}\\times ${dec(factor)} = ${dec(factor * amount)}$. So ${amount} yards is about ${dec(factor * amount)} meters.`,
        ],
      });
    },
  ),

  "exponential-parameters-blanks": entry(
    exponentialAxes,
    ({ meta, seed, r, axes }) => {
      const [subject, letter, unit] = pick(r, MODEL_CONTEXTS);
      const initial = pick(
        r,
        [200, 250, 400, 500, 800, 1200, 1500, 2400, 5000, 12000],
      );
      const growth = axes.direction === "growth";
      const pct = pick(r, [4, 5, 6, 8, 12, 15, 20, 25]);
      const base = growth ? 1 + pct / 100 : 1 - pct / 100;
      const baseText = dec(base);
      const built = inlineSentence([
        "The starting amount is ",
        slotOf(
          "start",
          "The starting amount",
          initial,
          [
            Number(baseText),
            initial * base,
            initial + pct,
            (initial * pct) / 100,
            pct,
          ].map((x) => Math.round(x * 100) / 100),
        ),
        ` ${unit}. Each year the amount `,
        {
          id: "dir",
          label: "Whether the amount increases or decreases",
          correct: growth ? "increases" : "decreases",
          fixed: ["increases", "decreases"],
        } as Slot,
        " by ",
        slotOf(
          "pct",
          "The percent change each year",
          pct,
          [
            Math.round(base * 100),
            Number(baseText),
            100 - pct,
            pct / 10,
            100 + pct,
          ].map((x) => dec(x)),
        ),
        " percent.",
      ]);
      return multiPartProblem(meta, seed, r, {
        prompt: `${subject} after $t$ years is modeled by $${letter}(t)=${grouped(initial)}(${baseText})^{t}$. Complete the sentence about the model.`,
        layout: "inline",
        label: "Choose a number or word for each gap",
        slots: built.slots,
        sentence: built.sentence,
        hint: `At $t=0$ the base is raised to the power 0, which equals 1, so see what is left. For the yearly change compare the base ${baseText} with 1: is it greater or less, and by how much?`,
        explanation: [
          `An exponential model has the form starting amount times base raised to the power $t$. The base is the factor the amount is multiplied by each year.`,
          `The starting amount is the value when no time has passed, $t=0$. Any nonzero number to the power 0 is 1.`,
          `At $t=0$: $${letter}(0)=${grouped(initial)}\\times 1=${grouped(initial)}$, so the starting amount is ${grouped(initial)} ${unit}.`,
          `The base is ${baseText}, which is ${growth ? "greater" : "less"} than 1, so the amount ${growth ? "increases" : "decreases"}.`,
          `The base ${baseText} is $1${growth ? "+" : "-"}${dec(pct / 100)}$, so each year the amount ${growth ? "increases" : "decreases"} by ${pct} percent.`,
          `A percent is a number out of 100, so ${dec(pct / 100)} is ${pct} percent. The model starts at ${grouped(initial)} ${unit} and ${growth ? "grows" : "shrinks"} by ${pct} percent each year.`,
        ],
      });
    },
  ),

  "circle-estimate-blanks": entry(
    circleEstimateAxes,
    ({ meta, seed, r, axes }) => {
      if (axes.ask === "area-with-3-14") {
        const radius = r(2, 9);
        const diameter = radius * 2;
        const area = Math.round(3.14 * radius * radius * 100) / 100;
        const built = inlineSentence([
          "The radius is ",
          slotOf("radius", "The radius in feet", radius, [
            diameter,
            radius * radius,
            diameter * diameter,
            radius + 2,
          ]),
          " feet, so the area is about ",
          slotOf(
            "area",
            "The area in square feet",
            dec(area),
            [
              3.14 * diameter * diameter,
              3.14 * diameter,
              3.14 * radius * 2,
              3.14 * radius * radius * 2,
            ].map((x) => dec(Math.round(x * 100) / 100)),
          ),
          " square feet.",
        ]);
        return multiPartProblem(meta, seed, r, {
          prompt: `A circular sign is ${diameter} feet across. Use 3.14 for $\\pi$ to estimate its area. Complete the sentence.`,
          layout: "inline",
          label: "Choose a number for each gap",
          slots: built.slots,
          sentence: built.sentence,
          hint: `The ${diameter} feet is the distance across the circle. Halve it to find the radius, then use the area formula $A=\\pi r^2$ with 3.14 in place of $\\pi$.`,
          explanation: [
            `The distance across a circle through its center is the diameter. The radius is half of it: center to edge.`,
            `So the radius is $${diameter}\\div 2=${radius}$ feet.`,
            `The area of a circle is $A=\\pi r^2$, where $r^2$ means the radius times itself. Use 3.14 for $\\pi$.`,
            `$A\\approx 3.14\\times ${radius}^2=3.14\\times ${radius * radius}=${dec(area)}$.`,
            `The sign's area is about ${dec(area)} square feet.`,
          ],
        });
      }
      const diameter = r(5, 20);
      const circumference = Math.round(3.14 * diameter * 10) / 10;
      const quotient = dec(Math.round((circumference / diameter) * 100) / 100);
      need(quotient.length >= 3, "a decimal quotient");
      const bank = ["circumference", "diameter", "radius"];
      const built = inlineSentence([
        "To estimate $\\pi$, divide the ",
        {
          id: "top",
          label: "The measurement divided",
          correct: "circumference",
          fixed: bank,
        } as Slot,
        " by the ",
        {
          id: "bottom",
          label: "The measurement divided by",
          correct: "diameter",
          fixed: bank,
        } as Slot,
        "; the quotient is about ",
        slotOf(
          "pi",
          "The quotient",
          quotient,
          [
            circumference / (diameter / 2),
            diameter / circumference,
            circumference * diameter,
            circumference - diameter,
          ].map((x) => dec(Math.round(x * 100) / 100)),
        ),
        ".",
      ]);
      return multiPartProblem(meta, seed, r, {
        prompt: `A circle has a circumference of ${dec(circumference)} centimeters and a diameter of ${diameter} centimeters. Complete the sentence about estimating $\\pi$.`,
        layout: "inline",
        label: "Choose a measurement or a number for each gap",
        slots: built.slots,
        sentence: built.sentence,
        hint: `The number $\\pi$ is the ratio of two lengths of a circle. Use the measurements ${dec(circumference)} and ${diameter}, decide which goes on top, and divide.`,
        explanation: [
          `The circumference $C$ is the distance around a circle. The diameter $d$ is the distance across it through the center.`,
          `For every circle, the circumference divided by the diameter is the same number, called $\\pi$: $\\pi=C\\div d$.`,
          `$${dec(circumference)}\\div ${diameter}\\approx ${quotient}$, rounded to hundredths.`,
          `So this circle shows that $\\pi$ is about ${quotient}.`,
        ],
      });
    },
  ),
});
