import { withClauseVariants } from "./clause-variants";
import { count, isAre } from "./agreement";
import { createHash } from "node:crypto";
import type {
  GeneratedProblem,
  ProblemVariant,
  SemanticFigure,
  TemplateMetadata,
} from "./contracts";
import { sweepChoose, sweepVariant } from "./number-domain-axes";
import {
  axisRecord,
  chooseAxes,
  defineAxis,
  surfaceStream,
  wordingSince,
} from "./variation/axes";
import { asScene, circleTenths, gridSet } from "./decimal-grid-scenes";
import { decimal, fixed } from "./decimal-models";

/** Below one is the legacy surface. Above one reaches 2 3/10 = 2.30. */
export const tenthsMagnitudeAxes = {
  magnitude: defineAxis("magnitude", ["below-one", "above-one"] as const, {
    since: 2,
  }),
} as const;
/** Story lead-in. Plain keeps the stored equation. Above one is always a story. */
export const tenthsStoryAxes = {
  setting: defineAxis("setting", ["plain", "applied"] as const, {
    weights: [1, 2],
    silentLegacy: true,
    since: 2,
  }),
} as const;
/** Name the digit in a stated place. Version 1 still asks for the digit's value. */
export const digitDirectionAxes = {
  direction: defineAxis("direction", ["value", "place-to-digit"] as const, {
    legacy: "value",
    weights: [3, 1],
    silentLegacy: true,
    since: 2,
  }),
} as const;
/** Choose the fraction of hundredths equal to a two-place decimal. Versions 1
 * and 2 keep the rename. A `task` axis, so a client without single choice is
 * served version 1 (generateProblemFor). */
export const hundredthsTaskAxes = {
  task: defineAxis("task", ["legacy", "hundredths-to-fraction"] as const, {
    weights: [12, 1],
    silentLegacy: true,
    since: 3,
  }),
} as const;

// id | title | skill | grade band | description
const rows = `
decimal-grid-read|Name a shaded decimal|decimal-fractions|3–5|Name the shaded part of a tenths strip, a hundredths grid, or a circle cut into tenths, or add two amounts shown by groups of hundredths grids.
tenths-as-hundredths|Tenths as hundredths|decimal-fractions|3–5|Rename tenths as hundredths, alone or added to hundredths, as a numerator or a decimal, or choose the fraction of hundredths equal to a two-place decimal.
decimal-line-point|Read a decimal on a number line|decimal-fractions|3–5|Read a point on a line cut into tenths of a whole or hundredths of a tenth.
compare-decimals-hundredths|Compare decimals to hundredths|compare-decimals|3–5|Choose the greater or lesser of two decimals with one or two places, including shorter-but-greater pairs.
decimal-digit-value|Value of a decimal digit|decimal-place-value|3–5|Name the value of one digit of a decimal with up to three places, or name the digit in a stated place of a number with one or two whole digits.
expanded-decimal|Decimal from expanded form|decimal-place-value|3–5|Write a decimal from ones, tenths, hundredths and thousandths, including empty places.
compare-decimals-thousandths|Compare decimals to thousandths|decimal-place-value|3–5|Choose the greater or lesser of two decimals with up to three places, including shorter-but-greater pairs.
round-decimal|Round a decimal|decimal-place-value|3–5|Round a decimal with up to three places to the nearest whole number, tenth or hundredth.
inverse-round-decimal|Find an original decimal|decimal-place-value|3–5|Choose one positive decimal that rounds to a given tenth or hundredth, including halfway cases.
multidigit-decimal-sum|Add and subtract multidigit decimals|decimal-algorithms|6–8|Add or subtract decimals with different numbers of places up to thousandths.
multidigit-decimal-product|Multiply multidigit decimals|decimal-algorithms|6–8|Multiply two decimals with one or two places each.
multidigit-decimal-quotient|Divide by a decimal|decimal-algorithms|6–8|Divide a decimal by a decimal with one or two places when the quotient terminates.
`;
const definitions = rows
  .trim()
  .split("\n")
  .map((row) => {
    const [id, title, skillId, gradeBand, description] = row.split("|") as [
      string,
      string,
      string,
      "3–5" | "6–8",
      string,
    ];
    return { id, title, skillId, gradeBand, description };
  });
export const decimalTemplates: readonly TemplateMetadata[] = definitions.map(
  ({ id, title, skillId, gradeBand, description }) => ({
    id,
    version:
      id === "tenths-as-hundredths" ? 3 : id === "decimal-digit-value" ? 2 : 1,
    ...(id === "tenths-as-hundredths" || id === "decimal-digit-value"
      ? { reprintsFrom: 1 }
      : {}),
    title,
    skillId,
    gradeBand,
    description,
    ...(id === "inverse-round-decimal"
      ? { requiredResponseCapability: "single-choice-v1" as const }
      : {}),
  }),
);

type Random = (low: number, high: number) => number;
function random(id: string, seed: string): Random {
  let counter = 0;
  return (low, high) => {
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
const pick = <T>(r: Random, xs: readonly T[]): T => xs[r(0, xs.length - 1)]!;
const PLACE = ["ones", "tenths", "hundredths", "thousandths"] as const;
const UNIT = ["1", "1/10", "1/100", "1/1000"] as const;
/** Decimal places shown in a written decimal. */
const placesOf = (s: string) => (s.includes(".") ? s.split(".")[1]!.length : 0);

/** New readings stay off every stored version. Version 3 introduces them. */
const gridReadTask = {
  task: defineAxis("task", ["grid", "circle-tenths", "grid-sum"] as const, {
    legacy: "grid",
    since: 3,
    silentLegacy: true,
    weights: [4, 2, 2],
    needs: {
      "circle-tenths": "scenes-v1",
      "grid-sum": "scenes-v1",
    },
  }),
};

function circleTenthsDraft(seed: string): Draft {
  const r = random("decimal-grid-read:circle-tenths", seed);
  const k = r(1, 9);
  return {
    prompt:
      "The circle is one whole, cut into 10 equal parts. What decimal names the shaded part?",
    hint: wordingSince(4)
      ? `The circle has 10 equal parts, and ${k} of them ${isAre(k)} shaded. Each part is one tenth.`
      : `The circle has 10 equal parts, and ${k} of them are shaded. Each part is one tenth.`,
    explanation: [
      "The circle is cut into 10 equal parts, so each part is one tenth.",
      wordingSince(4)
        ? `${count(k, "shaded part")} ${isAre(k)} ${count(k, "tenth")}.`
        : `${k} shaded parts are ${k} tenths.`,
      wordingSince(4)
        ? `${count(k, "tenth")} is written 0.${k}.`
        : `${k} tenths is written 0.${k}.`,
      `Writing 0.0${k} would count hundredths, and writing ${k} would count wholes.`,
    ],
    answer: `0.${k}`,
    label: "Decimal",
    figure: { kind: "scene", scene: asScene(circleTenths(k), 240, 240) },
    variant: { id: "circle-tenths", axes: { task: "circle-tenths" } },
  };
}

function gridSumDraft(seed: string): Draft {
  const r = random("decimal-grid-read:grid-sum", seed);
  const draw = () => {
    const wholes = r(0, 2);
    const partial = wholes === 0 ? r(1, 99) : r(0, 99);
    return { wholes, partial, cents: wholes * 100 + partial };
  };
  const wantCarry = r(0, 1) === 1;
  let left = draw();
  let right = draw();
  for (let n = 0; n < 40; n++) {
    const carry = left.partial + right.partial >= 100;
    if (carry === wantCarry) break;
    right = draw();
    if (n === 39) {
      right = {
        wholes: right.wholes,
        partial: Math.min(99, Math.max(0, 100 - left.partial)),
        cents: 0,
      };
      if (right.wholes === 0 && right.partial === 0) right.partial = 1;
      right.cents = right.wholes * 100 + right.partial;
    }
  }
  const sum = left.cents + right.cents;
  const carry = left.partial + right.partial >= 100;
  const without = sum - (carry ? 100 : 0);
  return {
    prompt: "What is the sum of the decimals shown by set A and set B?",
    hint: `Set A is ${left.wholes === 0 ? "" : `${left.wholes} full grid${left.wholes === 1 ? "" : "s"} and `}${wordingSince(4) ? count(left.partial, "hundredth") : `${left.partial} hundredths`}. Set B is ${right.wholes === 0 ? "" : `${right.wholes} full grid${right.wholes === 1 ? "" : "s"} and `}${wordingSince(4) ? count(right.partial, "hundredth") : `${right.partial} hundredths`}. Add the hundredths, then the wholes.`,
    explanation: [
      `Set A is ${fixed(left.cents, 2)}. Set B is ${fixed(right.cents, 2)}.`,
      `Add the hundredths: ${left.partial} + ${right.partial} = ${left.partial + right.partial}.`,
      carry
        ? wordingSince(4)
          ? `${count(left.partial + right.partial, "hundredth")} is 1 whole and ${count(left.partial + right.partial - 100, "hundredth")}. Add that whole to the full grids.`
          : `${left.partial + right.partial} hundredths is 1 whole and ${left.partial + right.partial - 100} hundredths. Add that whole to the full grids.`
        : "The hundredths sum to less than 100, so no extra whole is made.",
      `The sum is ${fixed(sum, 2)}. Forgetting the new whole would leave ${fixed(without, 2)}.`,
    ],
    answer: fixed(sum, 2),
    label: "Decimal",
    figure: {
      kind: "scene",
      scene: asScene(
        [
          ...gridSet("a", left.wholes, left.partial, 14),
          ...gridSet("b", right.wholes, right.partial, 0),
        ],
        560,
        460,
      ),
    },
    variant: { id: "grid-sum", axes: { task: "grid-sum" } },
  };
}

type Draft = {
  prompt: string;
  hint: string;
  explanation: string[];
  answer: string;
  label: string;
  figure?: SemanticFigure;
  choices?: { value: string; feedback: string }[];
  variant?: ProblemVariant;
};

/** A pair of unequal decimals with up to `max` places, chosen so that the
 * number of digits does not decide the comparison. Values are in units of
 * 10^-max; each is written with its own number of places, last digit nonzero. */
function comparePair(r: Random, max: 2 | 3) {
  const scale = 10 ** max;
  for (;;) {
    const mode = r(0, 3);
    let wa = r(0, 3),
      wb = wa,
      pa: number,
      pb: number,
      a: number,
      b: number;
    if (mode === 0) {
      // Shorter but greater: 0.5 vs 0.45, 0.3 vs 0.299.
      pa = r(1, max - 1);
      pb = max;
      const unit = 10 ** (max - pa);
      a = r(1, 10 ** pa - 1) * unit;
      b = a - r(1, unit - 1) - unit * r(0, Math.min(2, a / unit - 1));
    } else if (mode === 1) {
      // Longer and greater with the same leading digits: 0.4 vs 0.45.
      pa = r(1, max - 1);
      pb = max;
      const unit = 10 ** (max - pa);
      a = r(1, 10 ** pa - 1) * unit;
      b = a + r(1, unit - 1);
    } else if (mode === 2) {
      // Same length, digits differ: 0.36 vs 0.63.
      pa = pb = r(1, max);
      const unit = 10 ** (max - pa);
      a = r(1, 10 ** pa - 1) * unit;
      b = r(1, 10 ** pa - 1) * unit;
    } else {
      // A larger whole beats more decimal digits: 1.2 vs 0.95.
      wa = wb + 1;
      pa = r(1, max - 1);
      pb = max;
      a = r(0, 10 ** pa - 1) * 10 ** (max - pa);
      b = r(10 ** (max - 1), scale - 1);
    }
    const last = (v: number, p: number) => Math.floor(v / 10 ** (max - p)) % 10;
    if (b <= 0 || b >= scale || a === b) continue;
    if (a <= 0 || last(b, pb) === 0 || last(a, pa) === 0) continue;
    return finishPair(r, wa * scale + a, pa, wb * scale + b, pb, max);
  }
}
function finishPair(
  r: Random,
  a: number,
  pa: number,
  b: number,
  pb: number,
  max: number,
) {
  const write = (v: number, p: number) => fixed(v / 10 ** (max - p), p);
  const pair = [
    { value: a, text: write(a, pa) },
    { value: b, text: write(b, pb) },
  ];
  return r(0, 1) ? pair : [pair[1]!, pair[0]!];
}

function compareDraft(r: Random, max: 2 | 3): Draft {
  const [x, y] = comparePair(r, max);
  const ask = r(0, 1) ? "greater" : "less";
  const [big, small] = x!.value > y!.value ? [x!, y!] : [y!, x!];
  const padded = (s: string) => fixed(Math.round(Number(s) * 10 ** max), max);
  const pb = padded(big.text),
    ps = padded(small.text);
  let i = 0;
  while (pb[i] === ps[i]) i++;
  const place = i < pb.indexOf(".") ? "ones" : PLACE[i - pb.indexOf(".")]!;
  const steps: string[] = [];
  const short = [x!, y!].filter((v) => placesOf(v.text) < max);
  steps.push(
    "Line the decimals up by the decimal point, so ones sit under ones and tenths under tenths.",
  );
  if (short.length)
    steps.push(
      `Give both the same number of places. A zero added at the right end changes nothing: ${short.map((v) => `${v.text} = ${padded(v.text)}`).join(" and ")}.`,
    );
  steps.push(
    place === "ones"
      ? `Compare from the left, because the left places are worth the most. The ones differ: ${pb[i]} is greater than ${ps[i]}.`
      : `Compare from the left, because the left places are worth the most. The places before the ${place} match; in the ${place}, ${pb[i]} is greater than ${ps[i]}.`,
    `The first place that differs decides, so ${big.text} > ${small.text}.${placesOf(big.text) < placesOf(small.text) ? " Having more digits does not make a decimal greater." : ""}`,
    `The ${ask === "greater" ? "greater" : "lesser"} decimal is ${ask === "greater" ? big.text : small.text}.`,
  );
  const split = (s: string) => {
    const [whole, decimals = ""] = s.split(".");
    return { ones: Number(whole), decimals };
  };
  return {
    prompt: `Which is ${ask}: ${x!.text} or ${y!.text}? Enter that decimal.`,
    hint: `Line up ${x!.text} and ${y!.text} by the decimal point${short.length ? ` and write ${short.map((v) => `${v.text} as ${padded(v.text)}`).join(" and ")}` : ""}. Then compare digits from the left: the first place that differs decides.`,
    explanation: steps,
    answer: ask === "greater" ? big.text : small.text,
    label: "Decimal",
    figure: {
      kind: "place-value-chart",
      places: max,
      rows: [split(x!.text), split(y!.text)],
    },
  };
}

function draft(templateId: string, r: Random, seed: string): Draft {
  switch (templateId) {
    case "decimal-grid-read": {
      const task = chooseAxes(templateId, seed, gridReadTask).task;
      if (task === "circle-tenths") return circleTenthsDraft(seed);
      if (task === "grid-sum") return gridSumDraft(seed);
      if (r(0, 2) === 0) {
        const k = r(1, 9);
        return {
          prompt:
            "The strip is one whole, cut into 10 equal parts. What decimal names the shaded part?",
          hint: "The strip has 10 equal parts, so each part is one tenth. Count the shaded parts: that count is the tenths digit.",
          explanation: [
            "A decimal names part of a whole using tenths, hundredths and so on. The first place after the decimal point counts tenths.",
            "The whole strip is cut into 10 equal parts, so each part is one tenth: 1/10, written 0.1.",
            `${count(k, "part is", "parts are")} shaded, so the shaded amount is ${count(k, "tenth", "tenths")}: ${k}/10.`,
            `${k}/10 is written 0.${k}, with ${k} in the tenths place.`,
            `The decimal 0.${k} names the shaded part.`,
          ],
          answer: `0.${k}`,
          label: "Decimal",
          figure: { kind: "decimal-grid", unit: "tenths", shaded: k },
        };
      }
      const k = r(0, 4) === 0 ? 10 * r(1, 9) : r(1, 99);
      const t = Math.floor(k / 10),
        h = k % 10;
      return {
        prompt:
          "The large square is one whole, cut into 100 equal squares. What decimal names the shaded part?",
        hint: "The 100 squares make 10 columns, and each full column is one tenth. Count the full columns for the tenths digit, then the extra squares for the hundredths digit.",
        explanation: [
          "A decimal names part of a whole: the first place after the point counts tenths, the second counts hundredths.",
          "Each small square is 1/100 of the whole, written 0.01. A full column of 10 squares is 1/10, written 0.1.",
          t && h
            ? `${count(k, "square is", "squares are")} shaded: ${count(t, "full column", "full columns")} (${count(t, "tenth", "tenths")}) and ${h} more (${count(h, "hundredth", "hundredths")}).`
            : t
              ? `${k} squares are shaded: ${count(t, "full column", "full columns")}, so ${count(t, "tenth", "tenths")}.`
              : `${count(k, "square is", "squares are")} shaded: ${count(h, "hundredth", "hundredths")} and no full column.`,
          `${k}/100 = ${fixed(k, 2)}${k % 10 ? "" : ` = ${decimal(k, 2)}`}.`,
          `The decimal ${fixed(k, 2)} names the shaded part.`,
        ],
        answer: fixed(k, 2),
        label: "Decimal",
        figure: { kind: "decimal-grid", unit: "hundredths", shaded: k },
      };
    }
    case "tenths-as-hundredths": {
      const hundredthsTask = chooseAxes(
        templateId,
        seed,
        hundredthsTaskAxes,
      ).task;
      if (hundredthsTask === "hundredths-to-fraction") {
        const s = surfaceStream(templateId, `${seed}:hundredths-fraction`);
        const a = s(0, 9);
        const b = s(1, 9);
        const n = a * 10 + b;
        const text = `0.${a}${b}`;
        const count = (k: number, unit: string) =>
          `${k} ${k === 1 ? unit : `${unit}s`}`;
        const fourth =
          a === 0
            ? {
                value: `${n}/1000`,
                feedback: `${n}/1000 counts thousandths, the third place. ${text} has two places after the point, so it counts hundredths.`,
              }
            : {
                value: `${a}/${b}`,
                feedback: `${a}/${b} puts one digit over the other. ${text} is ${count(n, "hundredth")}, not ${a} divided by ${b}.`,
              };
        const choices = [
          { value: `${n}/100`, feedback: "" },
          {
            value: `${n}/10`,
            feedback: `${n}/10 counts tenths. Two places after the point count hundredths.`,
          },
          {
            value: `${n}/1`,
            feedback: `${n}/1 is ${count(n, "whole")}. The decimal point was left out.`,
          },
          fourth,
        ];
        for (let i = choices.length - 1; i > 0; i--) {
          const j = s(0, i);
          [choices[i], choices[j]] = [choices[j]!, choices[i]!];
        }
        return {
          prompt: `Which fraction is equal to ${text}?`,
          hint: `${text} has two digits after the decimal point. The second place counts hundredths. How many hundredths is that?`,
          explanation: [
            "The first place after the decimal point counts tenths. The second place counts hundredths.",
            a === 0
              ? `${text} is 0 tenths and ${count(b, "hundredth")}.`
              : `${text} is ${count(a, "tenth")} and ${count(b, "hundredth")}. Each tenth is 10 hundredths, so that is ${a * 10} + ${b} = ${n} hundredths.`,
            `${count(n, "hundredth")} is ${n}/100.`,
            `${n}/10 would count tenths, and ${n}/1 would count wholes.`,
          ],
          answer: `${n}/100`,
          label: "Choose one fraction",
          choices,
          variant: {
            id: "hundredths-to-fraction",
            axes: { task: "hundredths-to-fraction" },
          },
        };
      }
      const magnitude = chooseAxes(
        templateId,
        seed,
        tenthsMagnitudeAxes,
      ).magnitude;
      const applied =
        magnitude === "above-one" ||
        chooseAxes(templateId, seed, tenthsStoryAxes).setting === "applied";
      const dress = (equation: string) => {
        if (!applied) return equation;
        // A race time is a decimal on a stopwatch, not a mixed number.
        if (/^\d+\.\d/.test(equation))
          return `A stopwatch shows seconds down to the hundredth. Each tenth of a second is 10 hundredths of a second. ${equation}`;
        const lead = [
          `A board's length is written in meters. Each tenth of a meter is 10 centimeters.`,
          `Water is measured in liters. Each tenth of a liter is 10 hundredths of a liter.`,
          `The amount is in dollars. Each tenth of a dollar is 10 cents.`,
        ][r(0, 2)]!;
        return `${lead} ${equation}`;
      };
      const storyVariant = (above: boolean): ProblemVariant | undefined =>
        above
          ? {
              id: "above-one",
              axes: axisRecord({
                magnitude: "above-one",
                setting: "applied",
              }),
            }
          : applied
            ? { id: "applied", axes: axisRecord({ setting: "applied" }) }
            : undefined;
      if (magnitude === "above-one") {
        let w = r(1, 4);
        let a = r(1, 9);
        let form = r(0, 2);
        let b = form === 1 ? r(0, 9) : 0;
        if (r(0, 11) === 0) {
          w = 2;
          a = 3;
          b = 0;
          form = 1;
        }
        const variant = storyVariant(true)!;
        const renamed = `${a} × 10 = ${a * 10} hundredths`;
        const showcase =
          w === 2 && a === 3 && b === 0
            ? "2 3/10 = 2 30/100 = 2.30."
            : `${w} ${a}/10 = ${w} ${a * 10}/100 = ${w}.${a}0.`;
        if (form === 0)
          return {
            prompt: dress(
              `${w} ${a}/10 = ${w} □/100. What number belongs in the box?`,
            ),
            hint: `${w} ${a}/10 is ${count(w, "whole")} and ${count(a, "tenth")}. Each tenth is 10 hundredths. How many hundredths is the fraction part?`,
            explanation: [
              `${w} ${a}/10 is ${count(w, "whole")} and ${a}/10.`,
              `One tenth is 10 hundredths, because cutting a tenth into 10 equal parts makes hundredths.`,
              renamed + ".",
              showcase,
              `The number in the box is ${a * 10}.`,
            ],
            answer: `${a * 10}`,
            label: "Number",
            variant,
          };
        if (form === 1)
          return {
            prompt: dress(
              `What is ${w} ${a}/10 + ${b}/100 written as a decimal?`,
            ),
            hint: `Rename ${a}/10 as hundredths, then add the ${count(b, "hundredth")}. The ${count(w, "whole")} stay${w === 1 ? "s" : ""} in front of the decimal point.`,
            explanation: [
              `${w} ${a}/10 + ${b}/100 is ${count(w, "whole")} plus ${a}/10 plus ${b}/100.`,
              renamed + ".",
              `Add the hundredths: ${a * 10}/100 + ${b}/100 = ${a * 10 + b}/100.`,
              showcase,
              `As a decimal, that is ${w}.${a}${b}.`,
            ],
            answer: `${w}.${a}${b}`,
            label: "Decimal",
            variant,
          };
        return {
          prompt: dress(
            `${w}.${a}0 = ${w} □/100. What number belongs in the box?`,
          ),
          hint: `${w}.${a}0 is ${count(w, "whole")} and ${count(a, "tenth")}. Each tenth is 10 hundredths. How many hundredths is the fraction part?`,
          explanation: [
            `${w}.${a}0 is ${count(w, "whole")} and ${a}/10.`,
            `One tenth is 10 hundredths, because cutting a tenth into 10 equal parts makes hundredths.`,
            renamed + ".",
            showcase,
            `The number in the box is ${a * 10}.`,
          ],
          answer: `${a * 10}`,
          label: "Number",
          variant,
        };
      }
      const a = r(1, 9),
        b = r(1, 9),
        form = r(0, 2);
      if (form === 0)
        return {
          prompt: dress(
            `${a}/10 + ${b}/100 = □/100. What number belongs in the box?`,
          ),
          ...(storyVariant(false) ? { variant: storyVariant(false) } : {}),
          hint: `${a}/10 is ${count(a, "tenth", "tenths")}, and each tenth is ten hundredths. Rename ${a}/10 in hundredths, then add the ${b}/100.`,
          explanation: [
            `To add by counting pieces, the pieces must be the same size, so first write the tenths as hundredths.`,
            `One tenth is 10 hundredths, because cutting a tenth into 10 equal parts makes hundredths.`,
            `So ${count(a, "tenth is", "tenths are")} ${a} × 10 = ${a * 10} hundredths: ${a}/10 = ${a * 10}/100.`,
            `Now both count hundredths: ${a * 10}/100 + ${b}/100 = ${a * 10 + b}/100.`,
            `The number in the box is ${a * 10 + b}.`,
          ],
          answer: `${a * 10 + b}`,
          label: "Number",
        };
      if (form === 1)
        return {
          prompt: dress(`0.${a} = □/100. What number belongs in the box?`),
          ...(storyVariant(false) ? { variant: storyVariant(false) } : {}),
          hint: `0.${a} is ${a} ${a === 1 ? "tenth" : "tenths"}, and each tenth is ten hundredths. How many hundredths is that?`,
          explanation: [
            `The first place after the decimal point counts tenths, so 0.${a} is ${count(a, "tenth", "tenths")}: ${a}/10.`,
            `Each tenth is 10 hundredths, because cutting a tenth into 10 equal parts makes hundredths.`,
            `So ${count(a, "tenth is", "tenths are")} ${a} × 10 = ${a * 10} hundredths: ${a}/10 = ${a * 10}/100. That is why 0.${a} = 0.${a}0.`,
            `The number in the box is ${a * 10}.`,
          ],
          answer: `${a * 10}`,
          label: "Number",
        };
      return {
        prompt: dress(`What is ${a}/10 + ${b}/100 written as a decimal?`),
        ...(storyVariant(false) ? { variant: storyVariant(false) } : {}),
        hint: `The first place after the decimal point counts tenths and the second counts hundredths. Which digit goes in each place for ${a}/10 + ${b}/100?`,
        explanation: [
          `In a decimal, the first place after the point counts tenths and the second counts hundredths.`,
          `${a}/10 is ${count(a, "tenth", "tenths")}, so the tenths place holds ${a}.`,
          `${b}/100 is ${count(b, "hundredth", "hundredths")}, so the hundredths place holds ${b}.`,
          `Check: ${a}/10 + ${b}/100 = ${a * 10}/100 + ${b}/100 = ${a * 10 + b}/100, which is 0.${a}${b}.`,
          `As a decimal, ${a}/10 + ${b}/100 is 0.${a}${b}.`,
        ],
        answer: `0.${a}${b}`,
        label: "Decimal",
      };
    }
    case "decimal-line-point": {
      const point = r(1, 9);
      if (r(0, 1)) {
        const w = r(0, 4);
        const answer = decimal(w * 10 + point, 1);
        return {
          prompt: "What decimal is at point $P$?",
          hint: `From ${w} to ${w + 1} is cut into 10 equal steps, so each step is one tenth. Count the steps from ${w} to $P$.`,
          explanation: [
            `The whole from ${w} to ${w + 1} is cut into 10 equal steps, so each step is one tenth: 1/10 = 0.1.`,
            `Count the steps from ${w} to $P$: $P$ is ${count(point, "step", "steps")} past ${w}.`,
            `${count(point, "step", "steps")} of 0.1 ${point === 1 ? "is" : "are"} ${count(point, "tenth", "tenths")}, so $P$ is at ${w} + 0.${point} = ${answer}.`,
            `The decimal at point $P$ is ${answer}.`,
          ],
          answer,
          label: "Decimal",
          figure: {
            kind: "decimal-line",
            denominator: 10,
            start: w * 10,
            point,
          },
        };
      }
      const t = r(1, 49);
      const left = decimal(t, 1),
        right = decimal(t + 1, 1);
      const answer = fixed(t * 10 + point, 2);
      return {
        prompt: "What decimal is at point $P$?",
        hint: `From ${left} to ${right} is one tenth, cut into 10 equal steps, so each step is one hundredth. Count the steps from ${left} to $P$.`,
        explanation: [
          `From ${left} to ${right} is one tenth. It is cut into 10 equal steps, so each step is one hundredth: 1/100 = 0.01.`,
          `Count the steps from ${left} to $P$: $P$ is ${count(point, "step", "steps")} past ${left}.`,
          `${count(point, "step", "steps")} of 0.01 ${point === 1 ? "is" : "are"} ${count(point, "hundredth", "hundredths")}, so $P$ is at ${left} + 0.0${point} = ${answer}.`,
          `The decimal at point $P$ is ${answer}.`,
        ],
        answer,
        label: "Decimal",
        figure: {
          kind: "decimal-line",
          denominator: 100,
          start: t * 10,
          point,
        },
      };
    }
    case "compare-decimals-hundredths":
      return compareDraft(r, 2);
    case "compare-decimals-thousandths":
      return compareDraft(r, 3);
    case "decimal-digit-value": {
      const direction = chooseAxes(
        templateId,
        seed,
        digitDirectionAxes,
      ).direction;
      if (direction === "place-to-digit") {
        const s = surfaceStream(templateId, `${seed}:place-digit`);
        // Half the numbers have a tens digit, as released items do (24.816):
        // a tens digit tests "tens" against "tenths".
        const tens = s(0, 1) === 1;
        const digits: number[] = [];
        while (digits.length < (tens ? 5 : 4)) {
          const digit = s(1, 9);
          if (!digits.includes(digit)) digits.push(digit);
        }
        const [ones, tenths, hundredths, thousandths] = digits.slice(
          tens ? 1 : 0,
        ) as [number, number, number, number];
        const number = `${tens ? digits[0] : ""}${ones}.${tenths}${hundredths}${thousandths}`;
        const place = s(1, 3);
        const names = ["ones", "tenths", "hundredths", "thousandths"] as const;
        const after = [ones, tenths, hundredths, thousandths];
        const asked = names[place]!;
        const digit = after[place]!;
        const beside = place === 3 ? 2 : place === 1 ? 2 : 3;
        return {
          prompt: `Which digit is in the ${asked} place of ${number}?`,
          hint: `In ${number}, the first digit after the decimal point is tenths, then hundredths, then thousandths. Read the ${asked} digit.`,
          explanation: [
            tens
              ? `In ${number}, the digits in front of the decimal point are the tens digit, ${digits[0]}, and the ones digit, ${ones}.`
              : `In ${number}, the digit in front of the decimal point is the ones digit, ${ones}.`,
            `After the point, the digits are tenths ${tenths}, hundredths ${hundredths}, and thousandths ${thousandths}.`,
            `The ${asked} place holds ${digit}.`,
            `The ${names[beside]} digit is ${after[beside]}. That place is not the ${asked} place.`,
            tens && place === 1
              ? `Tens and tenths sound alike. The tens digit, ${digits[0]}, is in front of the point. Tenths is the first place after it.`
              : `The ones digit, ${ones}, sits in front of the point, so it is not the ${asked} digit.`,
          ],
          answer: `${digit}`,
          label: "Digit",
          variant: {
            id: "place-to-digit",
            axes: { direction: "place-to-digit" },
          },
        };
      }
      // Distinct nonzero digits make "the digit d" name one place.
      const digits: number[] = [];
      while (digits.length < 4) {
        const d = r(1, 9);
        if (!digits.includes(d)) digits.push(d);
      }
      const number = `${digits[0]}.${digits.slice(1).join("")}`;
      const place = r(1, 3),
        d = digits[place]!;
      const answer = decimal(d * 10 ** (3 - place), 3);
      return {
        prompt: `In ${number}, what is the value of the digit ${d}?`,
        hint: `Find the ${d} in ${number} and count how many places after the decimal point it sits: the first place is tenths. Its value is ${d} of that place.`,
        explanation: [
          `Places after the decimal point are tenths, then hundredths, then thousandths. Each is 10 times smaller than the one before.`,
          `In ${number}, the ${d} is ${place === 1 ? "the first" : place === 2 ? "the second" : "the third"} digit after the point, so it is in the ${PLACE[place]} place.`,
          `A digit in the ${PLACE[place]} place counts pieces of size ${UNIT[place]}, so its value is ${d} × ${UNIT[place]} = ${answer}.`,
          `The digit ${d} has the value ${answer}.`,
        ],
        answer,
        label: "Value",
      };
    }
    case "expanded-decimal": {
      const ones = r(1, 9);
      let places = [r(0, 9), r(0, 9), r(1, 9)];
      // Most items keep an empty place inside: the zero must be written.
      if (r(0, 9) < 7) places[r(0, 1)] = 0;
      if (places.every((p) => p === 0)) places = [0, 0, r(1, 9)];
      const terms = [
        `${ones} × 1`,
        ...places.flatMap((p, i) => (p ? [`${p} × ${UNIT[i + 1]}`] : [])),
      ];
      const answer = `${ones}.${places.join("")}`;
      const empty = places.flatMap((p, i) => (p ? [] : [PLACE[i + 1]!]));
      return {
        prompt: `What decimal is ${terms.join(" + ")}?`,
        hint: `${terms.slice(1).join(" + ")} fill the places after the decimal point. Write ${ones} in the ones place, then one digit each for tenths, hundredths and thousandths, in order.${empty.length ? ` There are no ${empty.join(" and no ")}: write 0 there.` : ""}`,
        explanation: [
          `Expanded form adds the value of each place: ones (× 1), tenths (× 1/10), hundredths (× 1/100) and thousandths (× 1/1000).`,
          `Read off one digit per place. Ones: ${ones}. Tenths: ${places[0]}. Hundredths: ${places[1]}. Thousandths: ${places[2]}.`,
          empty.length
            ? `There are no ${empty.join(" and no ")}, so write 0 there. The 0 holds the place, so the later digits stay in their own places.`
            : "Every place has a digit, so write them in order after the decimal point.",
          `The decimal is ${answer}.`,
        ],
        answer,
        label: "Decimal",
      };
    }
    case "round-decimal": {
      const target = r(0, 2); // 0 whole, 1 tenth, 2 hundredth
      let n: number;
      do n = r(1, 9999);
      while (n % 10 ** (3 - target) === 0 || (target === 2 && n % 10 === 0));
      const text = decimal(n, 3);
      const unit = 10 ** (3 - target);
      const low = Math.floor(n / unit) * unit,
        high = low + unit,
        half = low + unit / 2;
      const up = n >= half;
      const answer = decimal(up ? high : low, 3);
      const name = ["whole number", "tenth", "hundredth"][target]!;
      return {
        prompt: `Round ${text} to the nearest ${name}.`,
        hint: `To round ${text} to the nearest ${name}, look at the ${PLACE[target + 1]} digit, just to its right: five or more rounds up, four or less rounds down.`,
        explanation: [
          `Rounding to the nearest ${name} means finding the ${name} that ${text} is closest to.`,
          `${text} lies between the ${name}s ${decimal(low, 3)} and ${decimal(high, 3)}.`,
          n === half
            ? `It is exactly halfway, at ${decimal(half, 3)}. By convention, halfway rounds up.`
            : `The halfway point is ${decimal(half, 3)}. ${text} is ${up ? "above" : "below"} it, so it is closer to ${answer}.`,
          `${text} rounded to the nearest ${name} is ${answer}.`,
        ],
        answer,
        label: "Rounded number",
      };
    }
    case "inverse-round-decimal": {
      // All boundaries are integer thousandths. Halfway belongs to the higher
      // rounded value; there is no floating-point comparison at an endpoint.
      const precision = r(1, 2);
      const unit = precision === 1 ? 100 : 10;
      const targetCount =
        r(0, 3) === 0
          ? 10 ** precision * r(1, 80) // whole-number carry, e.g. 20.995 → 21.00
          : precision === 1
            ? r(25, 875)
            : r(250, 8750);
      const rounded = targetCount * unit;
      const half = unit / 2;
      const lower = rounded - half;
      const upper = rounded + half;
      const good = pick(r, [lower, lower + 1, rounded + 1, upper - 1]);
      const other = rounded + (r(0, 1) ? unit : -unit);
      const values = [lower - 1, good, upper, other];
      for (let i = values.length - 1; i > 0; i--) {
        const j = r(0, i);
        [values[i], values[j]] = [values[j]!, values[i]!];
      }
      const target = fixed(rounded / 10 ** (3 - precision), precision);
      const neighbor = (value: number) =>
        fixed(value / 10 ** (3 - precision), precision);
      const name = precision === 1 ? "tenth" : "hundredth";
      return {
        prompt: `Which decimal rounds to ${target} to the nearest ${name}? Round halfway values up.`,
        hint: `Start with ${target}. Find the halfway points between it and the adjacent ${name}s, ${neighbor(rounded - unit)} and ${neighbor(rounded + unit)}. Then compare each choice with those points.`,
        explanation: [
          `A number rounds to ${target} when ${target} is the nearest ${name} to it.`,
          `The ${name}s next to ${target} are ${neighbor(rounded - unit)} and ${neighbor(rounded + unit)}.`,
          `The halfway points beside ${target} are ${fixed(lower, 3)} and ${fixed(upper, 3)}. Halfway rounds up, so the lower point belongs to ${target}, but the upper point belongs to ${neighbor(rounded + unit)}.`,
          `So a number rounds to ${target} if it is at least ${fixed(lower, 3)} and less than ${fixed(upper, 3)}.`,
          `${fixed(good, 3)} is in that stretch, so ${fixed(good, 3)} rounds to ${target}.`,
        ],
        answer: fixed(good, 3),
        label: "Choose one decimal",
        choices: values.map((value) => ({
          value: fixed(value, 3),
          feedback:
            value < lower
              ? `${fixed(value, 3)} is below the halfway point ${fixed(lower, 3)}, so it is closer to ${neighbor(rounded - unit)} and rounds to ${neighbor(rounded - unit)}. Look for a number from ${fixed(lower, 3)} up to just under ${fixed(upper, 3)}.`
              : value >= upper
                ? value === upper
                  ? `${fixed(value, 3)} is exactly halfway, and halfway rounds up, to ${neighbor(rounded + unit)}. Look for a number from ${fixed(lower, 3)} up to just under ${fixed(upper, 3)}.`
                  : `${fixed(value, 3)} is above the halfway point ${fixed(upper, 3)}, so it is closer to ${neighbor(rounded + unit)} and rounds to ${neighbor(rounded + unit)}. Look for a number from ${fixed(lower, 3)} up to just under ${fixed(upper, 3)}.`
                : "",
        })),
      };
    }
    case "multidigit-decimal-sum": {
      const pa = r(1, 3),
        pb = r(1, 3);
      let a = r(10 ** pa, 999 * 10 ** pa),
        b = r(10 ** pb, 999 * 10 ** pb);
      if (a % 10 === 0) a += 1;
      if (b % 10 === 0) b += 1;
      const p = Math.max(pa, pb);
      const A = a * 10 ** (p - pa),
        B = b * 10 ** (p - pb);
      // Equal values would make a difference of 0; draw again.
      if (A === B) return draft(templateId, r, seed);
      const subtract = r(0, 1) === 1;
      const [x, y, X, Y, px, py] =
        subtract && A < B ? [b, a, B, A, pb, pa] : [a, b, A, B, pa, pb];
      const op = subtract ? "−" : "+";
      const result = subtract ? X - Y : X + Y;
      const answer = decimal(result, p);
      const sx = fixed(x, px),
        sy = fixed(y, py);
      const pad = [
        px < p ? `${sx} = ${fixed(X, p)}` : "",
        py < p ? `${sy} = ${fixed(Y, p)}` : "",
      ].filter(Boolean);
      return {
        prompt: `What is ${sx} ${op} ${sy}?`,
        hint: `Line up ${sx} and ${sy} by the decimal point${pad.length ? ` and fill empty places with zeros: ${pad.join(" and ")}` : ""}. Then ${subtract ? "subtract" : "add"} place by place from the right.`,
        explanation: [
          "Line up the decimal points, so you only ever combine digits worth the same amount: tenths with tenths, hundredths with hundredths.",
          pad.length
            ? `Fill empty places with zeros so both numbers have the same places. A zero at the right end changes nothing: ${pad.join(" and ")}.`
            : "Both numbers already have the same number of places.",
          `${subtract ? "Subtract" : "Add"} place by place from the right, regrouping as with whole numbers: ${fixed(X, p)} ${op} ${fixed(Y, p)} = ${fixed(result, p)}${fixed(result, p) === answer ? "" : ` = ${answer}`}.`,
          subtract
            ? `Check by adding back: ${answer} + ${sy} = ${sx}.`
            : `Check by subtracting: ${answer} − ${sy} = ${sx}.`,
          `So ${sx} ${op} ${sy} = ${answer}.`,
        ],
        answer,
        label: "Decimal",
      };
    }
    case "multidigit-decimal-product": {
      const pa = r(1, 2),
        pb = r(1, 2);
      let a = r(11, 999),
        b = r(11, pb === 1 ? 99 : 999);
      if (a % 10 === 0) a += 1;
      if (b % 10 === 0) b += 1;
      const sa = fixed(a, pa),
        sb = fixed(b, pb);
      const product = a * b,
        p = pa + pb;
      const answer = decimal(product, p);
      return {
        prompt: `What is ${sa} × ${sb}?`,
        hint: `Multiply ${a} × ${b} as whole numbers. ${sa} and ${sb} have ${pa + pb} decimal places between them, so the product needs that many.`,
        explanation: [
          `Ignore the decimal points for now and multiply the whole numbers: ${a} × ${b} = ${product}.`,
          `Decimal places are the digits after the point. ${sa} has ${count(pa, "decimal place", "decimal places")} and ${sb} has ${pb}.`,
          `${sa} = ${a}/${10 ** pa} and ${sb} = ${b}/${10 ** pb}, so the answer is ${product}/${10 ** p}. That is why it needs ${pa} + ${pb} = ${p} decimal places.`,
          `Put the point ${p} places from the right: ${fixed(product, p)}${fixed(product, p) === answer ? "" : ` = ${answer}`}.`,
          `So ${sa} × ${sb} = ${answer}.`,
        ],
        answer,
        label: "Decimal",
      };
    }
    case "multidigit-decimal-quotient": {
      const pd = r(1, 2);
      let d = r(2, pd === 1 ? 99 : 199);
      if (d % 10 === 0) d += 1;
      const pq = r(0, 2);
      let q = r(pq ? 11 : 2, pq ? 999 : 99);
      if (pq && q % 10 === 0) q += 1;
      const dividend = d * q,
        pn = pd + pq;
      const sd = fixed(d, pd),
        sn = decimal(dividend, pn);
      const answer = decimal(q, pq);
      const scale = 10 ** pd;
      // Dividend times the same power of ten, still exact.
      const scaled = decimal(dividend, pq);
      const axes = sweepChoose("multidigit-decimal-quotient", seed);
      const sign = axes.sign;
      const variant = sweepVariant(`${sign}-quotient`, axes);
      if (sign !== "positive") {
        const negDividend =
          sign === "negative-dividend" || sign === "both-negative";
        const negDivisor =
          sign === "negative-divisor" || sign === "both-negative";
        const negative = negDividend !== negDivisor;
        const shownDividend = negDividend ? `-${sn}` : sn;
        const shownDivisor = negDivisor ? `\\left(-${sd}\\right)` : sd;
        const reason = negative
          ? "The signs differ, so the quotient is negative"
          : "Both numbers are negative, so the quotient is positive";
        const value = negative ? `-${answer}` : answer;
        return {
          prompt: `What is $${shownDividend} \\div ${shownDivisor}$?`,
          hint: `${negative ? "Different signs give a negative quotient" : "Equal signs give a positive quotient"}. Divide the sizes ${sn} and ${sd} first: multiply both by ${scale} so the divisor is whole, then divide by ${d}.`,
          explanation: [
            `The quotient is the answer to a division. ${reason}.`,
            `Divide the sizes without signs first: ${sn} ÷ ${sd}.`,
            `Dividing by a whole number is easier, so multiply both numbers by ${scale}. Scaling both by the same number keeps the quotient the same.`,
            `${sn} ÷ ${sd} = ${scaled} ÷ ${d} = ${answer}.`,
            `Apply the sign: the quotient is ${value}.`,
          ],
          answer: value,
          label: "Decimal",
          variant,
        };
      }
      return {
        prompt: `What is ${sn} ÷ ${sd}?`,
        hint: `Make the divisor whole: multiply both ${sn} and ${sd} by ${scale}. The quotient stays the same; then divide by ${d}.`,
        explanation: [
          `Dividing by a whole number is easier than dividing by a decimal, so make the divisor ${sd} whole.`,
          `Multiply both numbers by ${scale}: ${sn} ÷ ${sd} = ${scaled} ÷ ${d}. Scaling both by the same number keeps the answer the same, like 6 ÷ 2 = 60 ÷ 20.`,
          `Divide: ${scaled} ÷ ${d} = ${answer}.`,
          `Check by multiplying back: ${answer} × ${sd} = ${sn}.`,
          `So ${sn} ÷ ${sd} = ${answer}.`,
        ],
        answer,
        label: "Decimal",
        variant,
      };
    }
  }
  throw new Error(`Unknown decimal template: ${templateId}`);
}

export function generateDecimalProblemLegacy(
  templateId: string,
  seed: string,
): GeneratedProblem {
  const meta = decimalTemplates.find((t) => t.id === templateId);
  if (!meta) throw new Error(`Unknown decimal template: ${templateId}`);
  if (typeof seed !== "string" || seed.length < 1 || seed.length > 128)
    throw new Error("Seed must contain 1–128 characters");
  const d = draft(templateId, random(templateId, seed), seed);
  const choices = d.choices;
  const choiceFeedback: Record<string, string> = {};
  const options = choices?.map((choice, index) => {
    const id = `option-${"abcd"[index]}`;
    if (choice.value !== d.answer) choiceFeedback[id] = choice.feedback;
    return { id, label: choice.value };
  });
  return {
    public: {
      // Only the version-3 grid readings hash at 3. tenths-as-hundredths also
      // records a `task` axis and keeps the version-1 hash.
      id: createHash("sha256")
        .update(
          JSON.stringify([
            templateId,
            templateId === "decimal-grid-read" && d.variant?.axes?.task ? 3 : 1,
            seed,
          ]),
        )
        .digest("hex"),
      templateId,
      templateVersion: 1,
      seed,
      prompt: d.prompt,
      skillId: meta.skillId,
      response: options
        ? { kind: "choice", label: d.label, options }
        : { kind: "number", label: d.label },
      ...(d.figure ? { figure: d.figure } : {}),
    },
    answer: choices
      ? `option-${"abcd"[choices.findIndex((choice) => choice.value === d.answer)]}`
      : d.answer,
    explanation: d.explanation,
    hint: d.hint,
    ...(choices ? { choiceFeedback } : {}),
    ...(d.variant ? { variant: d.variant } : {}),
  };
}

export const generateDecimalProblem = withClauseVariants(
  decimalTemplates,
  generateDecimalProblemLegacy,
);
