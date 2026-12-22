import { createHash } from "node:crypto";
import type {
  GeneratedProblem,
  ProblemVariant,
  SemanticFigure,
  TemplateMetadata,
} from "./contracts.js";
import { isAre, count, plural } from "./agreement.js";
import {
  axisRecord,
  chooseAxes,
  defineAxis,
  versionGatedAxes,
  wordingSince,
} from "./variation/axes.js";
import {
  clauseProblem,
  grade3Band,
  unitDenominatorOn,
} from "./fraction-clause-variants.js";
import {
  groupsStory,
  likeDifferenceStory,
  mixedDifferenceStory,
  multiplierStory,
  renameStory,
} from "./story-kit/fractions.js";
import { numberLine } from "./scene/author.js";
import { unlikeModelsProblem } from "./unlike-fraction-models.js";
import { likeDifferenceGap } from "./number-gap-eight.js";

/** Grade-4 denominator range. Legacy keeps the old 2, 3, 4, 6, 8 draw. */
export const fractionDenominatorAxes = {
  denominator: defineAxis("denominator", ["legacy", "expanded"] as const, {
    since: 2,
  }),
} as const;
/**
 * Story wording. `plain` is the stored sentence. On the stored number draw,
 * plain stays common enough that replay still hits it. A new number draw
 * (expanded denominators, or the identity-multiplier surface) is always a story.
 */
export const fractionStoryOftenAxes = {
  setting: defineAxis("setting", ["plain", "applied"] as const, {
    weights: [2, 3],
    silentLegacy: true,
    since: 2,
  }),
} as const;
export const fractionStorySometimesAxes = {
  setting: defineAxis("setting", ["plain", "applied"] as const, {
    weights: [2, 1],
    silentLegacy: true,
    since: 2,
  }),
} as const;
/**
 * Sentences revised on the stored number draw. `stored` is what version 1
 * printed. Below version 2 the axis is forced there. At the current version
 * the revised sentences stay on every draw, so this branch's wording holds.
 * The draw is silent and on its own stream: variant ids do not move.
 */
export const fractionCopyAxes = {
  copy: defineAxis("copy", ["stored", "current"] as const, {
    legacy: "stored",
    silentLegacy: true,
    since: 2,
  }),
} as const;
const STORY_IDS = new Set([
  "like-fraction-difference",
  "mixed-fraction-difference",
  "whole-times-fraction",
  "equivalent-numerator",
]);
/** Numerator rename, or the same rename written as multiplying by n/n. */
export const equivalentNumeratorAxes = {
  denominator: defineAxis("denominator", ["legacy", "expanded"] as const, {
    since: 2,
  }),
  surface: defineAxis("surface", ["numerator", "multiplier"] as const, {
    since: 2,
  }),
} as const;
/** Templates whose stored version-1 problem this generator still reprints. */
/** Clause variants raise the template version. Stored version 1 still reprints. */
const CLAUSE_VERSION: Record<string, number> = {
  "fraction-whole-as-parts": 3,
  "equivalent-numerator": 3,
  "equivalent-denominator": 2,
  "whole-times-fraction": 3,
  "whole-sharing-fraction": 2,
  "whole-unit-groups": 3,
  "unit-fraction-share": 2,
  "improper-whole-part": 3,
  "fraction-distance-gap": 2,
  // 3: the container is never exactly one liter.
  "fraction-group-count": 3,
  "fraction-of-quantity": 2,
  "unlike-fraction-difference": 2,
  "like-fraction-difference": 3,
};
/** The version a picture clause's problem id was stored with. A later catalog
 * version must not change the id of a saved problem. */
const CLAUSE_ID_VERSION: Readonly<Record<string, number>> = {
  "whole-unit-groups": 2,
  "fraction-group-count": 2,
};
/** Twelfths, fifths and tenths on the number line. Version 1 reprints the
 * old 2, 3, 4, 6, 8 draw. */
const LINE_DENOM_VERSION = new Set(["fraction-line-position"]);
const REPRINT_V1 = new Set([
  "equivalent-numerator",
  "like-fraction-missing-part",
  "like-fraction-difference",
  "mixed-to-improper-numerator",
  "improper-whole-part",
  "improper-fractional-part",
  "mixed-fraction-difference",
  "whole-times-fraction",
]);
/** Plain-path sentences changed, so version 1 runs the stored wording. */
const COPY_IDS = new Set([
  "like-fraction-difference",
  "mixed-fraction-difference",
  "whole-times-fraction",
]);
const DENOM_AXIS_IDS = new Set([
  "like-fraction-missing-part",
  "like-fraction-difference",
  "mixed-fraction-difference",
  "mixed-to-improper-numerator",
  "improper-whole-part",
  "improper-fractional-part",
  "whole-times-fraction",
  "equivalent-numerator",
  "fraction-line-position",
]);
/** Fifths, tenths and twelfths. Hundredths and sixteenths stay off the line:
 * a hundred-part scale is not readable, and 16 is a light extra elsewhere. */
const LINE_DENOMS: readonly (readonly [number, number])[] = [
  [5, 4],
  [10, 4],
  [12, 4],
];
/** [denominator, weight]. 16 is the light Florida extra. */
const DENOM_ROWS: readonly (readonly [number, number])[] = [
  [2, 2],
  [3, 2],
  [4, 2],
  [6, 2],
  [8, 2],
  [5, 4],
  [10, 4],
  [12, 4],
  [100, 3],
  [16, 1],
];
/** [source denominator, factor, weight]. The product is the new denominator. */
const EQUIV_PAIRS: readonly (readonly [number, number, number])[] = [
  [2, 2, 2],
  [3, 2, 2],
  [4, 2, 2],
  [4, 3, 2],
  [5, 2, 4],
  [2, 5, 4],
  [3, 4, 4],
  [6, 2, 4],
  [2, 6, 4],
  [5, 4, 2],
  [10, 2, 3],
  [10, 10, 3],
  [4, 25, 3],
  [5, 20, 3],
  [2, 50, 3],
  [8, 2, 1],
  [4, 4, 1],
  [2, 8, 1],
];
function weightedPick<T extends readonly [number, ...number[]]>(
  rows: readonly T[],
  weightAt: number,
  r: (low: number, high: number) => number,
): T {
  const total = rows.reduce((sum, row) => sum + row[weightAt]!, 0);
  let n = r(0, total - 1);
  for (const row of rows) {
    const weight = row[weightAt]!;
    if (n < weight) return row;
    n -= weight;
  }
  throw new Error("unreachable weight");
}
function pickDenom(
  templateId: string,
  r: (low: number, high: number) => number,
): number {
  const rows =
    templateId === "mixed-fraction-difference"
      ? DENOM_ROWS.filter(([d]) => d !== 2)
      : DENOM_ROWS;
  return weightedPick(rows, 1, r)[0];
}

// ID | title | skill | instructional grade | book page | bounded numeric objective
const rows = `
unit-piece-size|Size of one equal part|unit-fractions|3|units|Name one part of a whole partitioned into 2, 3, 4, 6, or 8 equal pieces.
fraction-unit-count|Count fractional units|unit-fractions|3|units|Count shaded equal units, including quantities greater than one.
fraction-line-position|Read a fraction location|fractions-number-line|3|measure|Read a marked position on a zero-based rational number line through three wholes, including fifths, tenths and twelfths.
fraction-whole-as-parts|Rename a whole in fractional units|equivalent-fractions|3|beyond|Find the numerator when a whole number is expressed using a specified denominator, or choose the fraction equal to a whole number.
equivalent-numerator|Rename with smaller pieces|fraction-equivalence|4|subdivide|Find a missing numerator when both counts scale by an integer factor.
equivalent-denominator|Rename with larger pieces|fraction-equivalence|4|regroup|Find a missing denominator when equal groups are collected.
like-fraction-missing-part|Complete a fractional amount|like-fraction-addition|4|common-unit|Find the missing addend with a shared denominator.
like-fraction-difference|Remove like fractional units|like-fraction-addition|4|common-unit|Subtract positive like-denominator amounts with a nonnegative result, including the difference of two shaded models of the same whole.
mixed-to-improper-numerator|Count the parts in a mixed amount|mixed-numbers|4|beyond|Find the numerator of a mixed number renamed with its existing denominator.
improper-whole-part|Find full wholes in an amount|mixed-numbers|4|beyond|Count complete wholes in a positive improper fraction, or name the mixed number a model shades.
improper-fractional-part|Find the part beyond full wholes|mixed-numbers|4|beyond|Find the fractional remainder after removing complete wholes.
mixed-fraction-difference|Subtract through a whole|mixed-numbers|4|bridge-one|Subtract mixed numbers with like denominators, requiring one whole to be regrouped.
unlike-fraction-difference|Subtract using a shared unit|fraction-addition|5|subtract|Subtract distinct-denominator positive fractions with a nonnegative difference.
fraction-distance-gap|Measure a fractional gap|fraction-addition|5|subtract|Find the distance between two points on a line whose positions have unlike denominators.
whole-times-fraction|Several groups of a fraction|fraction-times-whole|4|groups-of|Find the total of a whole number of equal fractional-liter portions.
whole-sharing-fraction|Share whole quantities equally|fraction-as-division|5|sharing|Share a whole number of liters among a whole-number group, including improper shares.
unit-fraction-share|Share one fractional unit|unit-fraction-division|5|division-sharing|Divide a unit fraction by a whole number, as a bare quotient or as liters shared among a group.
whole-unit-groups|Count unit-fraction groups|unit-fraction-division|5|division-fit|Divide a whole number by a unit fraction, as a bare quotient or as containers filled from whole liters.
fraction-group-count|Count full and partial groups|fraction-division|6|partial-group|Measure a rational total in fractional-liter container units, allowing partial groups.
fraction-share-amount|Share a fractional total|fraction-division|6|division-sharing|Share a positive non-unit fractional-liter amount among a whole-number group.
fraction-of-quantity|Scale a whole amount|fraction-multiplication|5|scale|Take a proper fraction of a positive whole-liter amount.
`;
export const fractionPracticeDefinitions = rows
  .trim()
  .split("\n")
  .map((row) => {
    const [id, title, skillId, grade, pageId, description] = row.split("|") as [
      string,
      string,
      string,
      "3" | "4" | "5" | "6",
      string,
      string,
    ];
    return { id, title, skillId, grade, pageId, description };
  });
export const fractionPracticeTemplates: readonly TemplateMetadata[] =
  fractionPracticeDefinitions.map(
    ({ id, title, skillId, grade, description }) => ({
      id,
      title,
      skillId,
      description,
      version:
        CLAUSE_VERSION[id] ??
        (REPRINT_V1.has(id) || LINE_DENOM_VERSION.has(id) ? 2 : 1),
      ...(REPRINT_V1.has(id) ||
      id in CLAUSE_VERSION ||
      LINE_DENOM_VERSION.has(id)
        ? { reprintsFrom: 1 }
        : {}),
      gradeBand: grade === "6" ? "6–8" : "3–5",
      ...(id === "fraction-distance-gap"
        ? { requiredFigureCapability: "scenes-v1" as const }
        : {}),
    }),
  );
function random(id: string, seed: string) {
  let counter = 0;
  return (low: number, high: number) => {
    const range = high - low + 1,
      limit = Math.floor(0x100000000 / range) * range;
    let value: number;
    do {
      value = createHash("sha256")
        .update(JSON.stringify([id, 1, seed, counter++]))
        .digest()
        .readUInt32BE(0);
    } while (value >= limit);
    return low + (value % range);
  };
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** Denominators for two unlike positions on one line. */
const GAP_DENOMS = [2, 3, 4, 5, 6, 8, 10, 12] as const;
/** A unit after a fraction or whole: singular for amounts of at most 1. */
const unitAfter = (value: string, one: string) => {
  const [n, d = "1"] = value.split("/");
  const size = Math.abs(Number(n));
  if (size > 0 && size <= Number(d)) return one;
  return plural(one);
};
/** "8/4 = 2", or just "3/4" when the fraction is already simplest. */
const simplified = (n: number, d: number) => {
  const s = fraction(n, d);
  return s === `${n}/${d}` ? s : `${n}/${d} = ${s}`;
};
function fraction(n: number, d: number) {
  let a = Math.abs(n),
    b = d;
  while (b) [a, b] = [b, a % b];
  return d / a === 1 ? `${n / a}` : `${n / a}/${d / a}`;
}
export function generateFractionPracticeProblem(
  templateId: string,
  seed: string,
): GeneratedProblem {
  const template = fractionPracticeTemplates.find((t) => t.id === templateId);
  if (!template)
    throw new Error(`Unknown fraction practice template: ${templateId}`);
  if (typeof seed !== "string" || seed.length < 1 || seed.length > 128)
    throw new Error("Seed must contain 1–128 characters");
  if (templateId === "like-fraction-difference") {
    const models = likeDifferenceGap(template, seed);
    if (models) return models;
  }
  const pinned = CLAUSE_ID_VERSION[templateId];
  const clause = clauseProblem(
    templateId,
    seed,
    pinned == null ? template : { ...template, version: pinned },
  );
  if (clause) return clause;
  const models = unlikeModelsProblem(templateId, seed, template);
  if (models) return models;
  const r = random(templateId, seed),
    choose = (xs: readonly number[]) => xs[r(0, xs.length - 1)]!;
  const denomAxes = DENOM_AXIS_IDS.has(templateId)
    ? templateId === "equivalent-numerator"
      ? chooseAxes(templateId, seed, equivalentNumeratorAxes)
      : chooseAxes(templateId, seed, fractionDenominatorAxes)
    : undefined;
  const expanded = denomAxes?.denominator === "expanded";
  const numeratorSurface =
    templateId !== "equivalent-numerator" ||
    !denomAxes ||
    !("surface" in denomAxes) ||
    denomAxes.surface === "numerator";
  const storedSurface =
    templateId === "equivalent-numerator"
      ? !expanded && numeratorSurface
      : !expanded;
  const applied =
    STORY_IDS.has(templateId) &&
    (storedSurface
      ? chooseAxes(
          templateId,
          seed,
          templateId === "equivalent-numerator"
            ? fractionStorySometimesAxes
            : fractionStoryOftenAxes,
        ).setting === "applied"
      : true);
  const storedCopy =
    COPY_IDS.has(templateId) &&
    chooseAxes(templateId, seed, fractionCopyAxes).copy === "stored" &&
    versionGatedAxes().some((axis) => axis.id === "copy");
  // The legacy draw stays the first content draw. Expanded denominators,
  // including 16 and 100, replace it. Equivalent-numerator draws its pair later.
  const d = !expanded
    ? choose([2, 3, 4, 6, 8])
    : templateId === "equivalent-numerator"
      ? 0
      : templateId === "fraction-line-position"
        ? weightedPick(LINE_DENOMS, 1, r)[0]
        : pickDenom(templateId, r);
  let prompt = "",
    answer = "",
    hint = "",
    explanation: string[] = [],
    figure: SemanticFigure | undefined;
  let kind: "number" | "fraction" = "fraction",
    label = "Fraction or whole number";
  const strips = (
    parts: number,
    selected: number,
    unit: string,
    wholes = Math.ceil(selected / parts) || 1,
  ): SemanticFigure | undefined =>
    parts > 12 || wholes > 3
      ? undefined
      : {
          kind: "fraction-strips",
          parts,
          wholes,
          unit,
          rows: [{ selected, label: "amount" }],
        };
  switch (templateId) {
    case "unit-piece-size": {
      prompt = `One whole strip is divided into ${d} equal pieces. What fraction of the whole is one piece?`;
      figure = strips(d, 1, "one whole", 1);
      answer = `1/${d}`;
      hint = `${d} equal pieces fill the whole. How much of the whole is one of them? The bottom number counts the pieces in the whole.`;
      explanation = [
        `A fraction names part of a whole. Its bottom number, the denominator, counts the equal pieces in one whole.`,
        `Here ${d} equal pieces fill the whole strip, so the denominator is ${d}.`,
        `Its top number, the numerator, counts the pieces you mean. You mean one piece, so the numerator is 1.`,
        `One piece is 1/${d} of the whole strip.`,
      ];
      break;
    }
    case "fraction-unit-count": {
      const n = r(1, 3 * d);
      figure = strips(d, n, "one whole");
      kind = "number";
      label = "Number of pieces";
      prompt = `Each whole is cut into ${d} equal pieces. How many pieces are shaded?`;
      answer = `${n}`;
      hint = `Each strip is one whole of ${d} pieces. Count every shaded piece across all the strips; crossing into the next whole does not change a piece.`;
      explanation = [
        `Each whole is cut into ${d} equal pieces, so each small piece is 1/${d} of a whole.`,
        `Count every shaded piece, one at a time, across all the strips.`,
        `Moving into the next whole strip does not restart the count, because each piece is still one piece.`,
        `There ${isAre(n)} ${count(n, "shaded piece")}, which is ${n}/${d} of a whole.`,
      ];
      break;
    }
    case "fraction-line-position": {
      // Twelfths through three wholes put the ticks under 6 px on a phone.
      // One or two wholes keeps them apart. The stored denominators stay at
      // three wholes, and that draw does not spend this extra random call.
      const maxWhole = expanded && d === 12 ? r(0, 1) + 1 : 3;
      // Fifths, tenths and twelfths mark a point between whole numbers, and
      // the prompt does not state the steps: counting them is the task. The
      // k-th draw skips each multiple of d.
      const n = expanded
        ? ((k) => k + Math.floor((k - 1) / (d - 1)))(r(1, maxWhole * (d - 1)))
        : r(1, maxWhole * d);
      figure = {
        kind: "rational-line",
        denominator: d,
        maxWhole,
        points: [{ numerator: n, label: "P" }],
        unit: "one whole",
      };
      prompt = expanded
        ? "What number is at $P$?"
        : `What number is at $P$? Each whole interval has ${d} equal steps.`;
      answer = fraction(n, d);
      hint = expanded
        ? `Count the equal steps from 0 to 1: that count is the denominator. Then count the steps from 0 to $P$${n > d ? ", past 1," : ""} for the numerator.`
        : `Each whole is split into ${d} equal steps. Count the steps from 0 to $P$${n > d ? ", past 1 if needed," : ""} and write that count over ${d}.`;
      explanation = [
        `Each whole on the line is split into ${d} equal steps, so one step is 1/${d}.`,
        `Count the steps from 0 to $P$: $P$ is ${count(n, "step")} from 0.`,
        `${n} steps of 1/${d} make ${n}/${d}${answer === `${n}/${d}` ? "" : `, which is the same as ${answer}`}.`,
        `The number at $P$ is ${answer}.`,
      ];
      break;
    }
    case "fraction-whole-as-parts": {
      const den = unitDenominatorOn(templateId, seed) ? 1 : d;
      const w = r(1, 3);
      if (den > 1) figure = strips(den, w * den, "one whole", w);
      kind = "number";
      label = "Missing numerator";
      prompt = `Write ${w} wholes as ?/${den}. What is the missing numerator?`;
      answer = `${w * den}`;
      hint = `Each whole contains ${den} ${den === 1 ? "piece of size 1/1" : `pieces of size 1/${den}`}.`;
      explanation = [
        `The bottom number, ${den}, says each whole is cut into ${den} equal ${den === 1 ? "piece" : "pieces"} of size 1/${den}.`,
        `The top number, the numerator, counts how many of those pieces you have.`,
        `${w === 1 ? "1 whole holds" : `${w} wholes hold`} ${w} × ${den} = ${w * den} ${den === 1 ? "piece" : "pieces"}.`,
        `So ${w} = ${w * den}/${den}, and the missing numerator is ${w * den}.`,
      ];
      break;
    }
    case "equivalent-numerator": {
      let b: number, a: number, k: number;
      if (grade3Band(templateId, seed)) {
        const pairs = [
          [2, 2],
          [2, 3],
          [2, 4],
          [3, 2],
          [4, 2],
        ] as const;
        const pair = pairs[r(0, pairs.length - 1)]!;
        b = pair[0];
        k = pair[1];
        a = r(1, b - 1);
      } else if (!expanded) {
        b = choose([2, 3, 4]);
        a = r(1, b - 1);
        k = r(2, Math.floor(12 / b));
      } else {
        const pair = weightedPick(EQUIV_PAIRS, 2, r);
        b = pair[0];
        k = pair[1];
        a = r(1, b - 1);
      }
      const multiplier =
        denomAxes &&
        "surface" in denomAxes &&
        denomAxes.surface === "multiplier";
      kind = "number";
      if (multiplier) {
        label = "The number in both boxes";
        prompt = applied
          ? multiplierStory(r, a, b, k)
          : `${a}/${b} × □/□ = ${a * k}/${b * k}. What number goes in both boxes?`;
        answer = `${k}`;
        hint = `How many times does ${b} fit into ${b * k}? That count fills both boxes.`;
        explanation = [
          `The same number goes in both boxes, so the second fraction is that number over itself.`,
          `A number over itself is 1, and multiplying by 1 keeps the amount.`,
          `${b * k} ÷ ${b} = ${k}, so the number in both boxes is ${k}.`,
          `${a}/${b} × ${k}/${k} = ${a * k}/${b * k}.`,
        ];
      } else {
        label = "Missing numerator";
        prompt = applied
          ? renameStory(r, a, b, k)
          : `Rename ${a}/${b} as ?/${b * k}. What is the missing numerator?`;
        answer = `${a * k}`;
        hint = `How many times ${b} is ${b * k}? Each 1/${b} piece splits into that many smaller pieces, so multiply ${a} by the same number.`;
        explanation = [
          `Equivalent fractions name the same amount with different-sized pieces.`,
          `${b * k} ÷ ${b} = ${k}, so each 1/${b} piece is cut into ${k} smaller pieces.`,
          `The whole now has ${k} times as many pieces, so the bottom number becomes ${b} × ${k} = ${b * k}.`,
          `You also have ${k} times as many pieces shaded, so the top number becomes ${a} × ${k} = ${a * k}.`,
          `${a}/${b} = ${a * k}/${b * k}, so the missing numerator is ${a * k}.`,
        ];
      }
      if (b * k <= 12)
        figure = {
          kind: "fraction-strips",
          parts: b * k,
          wholes: 1,
          unit: "one whole",
          rows: [{ selected: a * k, label: "same amount" }],
        };
      break;
    }
    case "equivalent-denominator": {
      let b: number, a: number, k: number;
      if (grade3Band(templateId, seed)) {
        const pairs = [
          [2, 2],
          [2, 3],
          [2, 4],
          [3, 2],
          [4, 2],
        ] as const;
        const pair = pairs[r(0, pairs.length - 1)]!;
        b = pair[0];
        k = pair[1];
        a = r(1, b - 1);
      } else {
        b = choose([2, 3, 4]);
        a = r(1, b - 1);
        k = r(2, Math.floor(12 / b));
      }
      kind = "number";
      label = "Missing denominator";
      prompt = `Rename ${a * k}/${b * k} as ${a}/?. What is the missing denominator?`;
      answer = `${b}`;
      hint = `What was ${a * k} divided by to make ${a}? Divide ${b * k} by that same number.`;
      explanation = [
        `Equivalent fractions name the same amount with different-sized pieces.`,
        `The top number goes from ${a * k} to ${a}, because ${a * k} ÷ ${k} = ${a}. Every ${k} small pieces join into one bigger piece.`,
        `The whole joins up the same way, so divide the bottom number by ${k} too: ${b * k} ÷ ${k} = ${b}.`,
        `${a * k}/${b * k} = ${a}/${b}, so the missing denominator is ${b}.`,
      ];
      break;
    }
    case "like-fraction-missing-part": {
      const total = r(2, 2 * d),
        part = r(1, total - 1);
      prompt = `${part}/${d} + □ = ${total}/${d}. What fraction is missing?`;
      answer = fraction(total - part, d);
      hint = `${part}/${d} and ${total}/${d} count the same size of piece. You have ${part} of them and need ${total}: how many more?`;
      explanation = [
        `Both fractions have bottom number ${d}, so they count the same size of piece, 1/${d}.`,
        `The total needs ${count(total, "piece")}, and ${part} ${isAre(part)} already there.`,
        `The missing part is the pieces still needed: ${total} − ${part} = ${total - part}.`,
        `${count(total - part, "piece")} of size 1/${d} ${total - part === 1 ? "makes" : "make"} ${simplified(total - part, d)}.`,
        `The missing fraction is ${answer}.`,
      ];
      break;
    }
    case "like-fraction-difference": {
      if (storedCopy) {
        const a = r(1, 2 * d),
          b = r(1, a);
        prompt = `A cord is ${a}/${d} meter long. You remove ${b}/${d} meter. How many meters remain?`;
        label = "Meters remaining";
        answer = fraction(a - b, d);
        hint = `${a}/${d} and ${b}/${d} meter count the same size of piece. Take ${b} pieces away from ${a} pieces.`;
        explanation = [
          `Both lengths have bottom number ${d}, so both count pieces of size 1/${d} meter.`,
          `Taking away ${b}/${d} meter takes away ${count(b, "piece")} from the ${a}.`,
          `${a} − ${b} = ${a - b}, so ${count(a - b, "piece")} of 1/${d} meter ${a - b === 1 ? "remains" : "remain"}.`,
          a === b
            ? `You removed the whole cord, so 0 meters remain.`
            : `That is ${simplified(a - b, d)} ${unitAfter(answer, "meter")}, so ${answer} ${unitAfter(answer, "meter")} of cord ${answer === "1" || unitAfter(answer, "meter") === "meter" ? "remains" : "remain"}.`,
        ];
        break;
      }
      const scene = applied ? likeDifferenceStory(r, d) : undefined;
      const a = scene ? scene.a : r(1, 2 * d);
      const b = scene ? scene.b : r(1, a);
      prompt = scene
        ? scene.prompt
        : `A cord is ${a}/${d} meter long. You remove ${b}/${d} meter. How many meters remain?`;
      label = scene ? `${scene.object} left` : "Meters remaining";
      answer = fraction(a - b, d);
      const piece = scene ? scene.unit : "meter";
      hint = `${a}/${d} and ${b}/${d} count the same size of piece. Take ${b} pieces away from ${a} pieces.`;
      explanation = [
        `Both amounts have bottom number ${d}, so both count pieces of size 1/${d} ${piece}.`,
        `Taking away ${b}/${d} takes away ${count(b, "piece")} from the ${a}.`,
        `${a} − ${b} = ${a - b}, so ${count(a - b, "piece")} of 1/${d} ${piece} ${a - b === 1 ? "remains" : "remain"}.`,
        a === b
          ? `You removed the whole amount, so 0 remains.`
          : `That is ${simplified(a - b, d)} ${unitAfter(answer, piece)}.`,
      ];
      break;
    }
    case "mixed-to-improper-numerator": {
      const w = r(1, 2),
        n = r(1, d - 1);
      prompt = `Write ${w} ${n}/${d} as ?/${d}. What is the numerator?`;
      kind = "number";
      label = "Missing numerator";
      answer = `${w * d + n}`;
      figure = strips(d, w * d + n, "one whole");
      hint = `Each whole is ${d} pieces, so ${w} ${w === 1 ? "whole holds" : "wholes hold"} ${w} × ${d} pieces. Then add the ${count(n, "extra piece")}.`;
      explanation = [
        `${w} ${n}/${d} is a mixed number: ${w === 1 ? "1 whole" : `${w} wholes`} plus ${n}/${d} more.`,
        `Each whole holds ${d} pieces of size 1/${d}, so ${w === 1 ? "1 whole holds" : `${w} wholes hold`} ${w} × ${d} = ${w * d} pieces.`,
        `Add the ${count(n, "extra piece")}: ${w * d} + ${n} = ${w * d + n}.`,
        `So ${w} ${n}/${d} = ${w * d + n}/${d}, and the numerator is ${w * d + n}.`,
      ];
      break;
    }
    case "improper-whole-part":
    case "improper-fractional-part": {
      const w = r(1, 2),
        n = r(1, d - 1),
        total = w * d + n;
      figure = strips(d, total, "one whole");
      if (templateId === "improper-whole-part") {
        prompt = `How many complete wholes are in ${total}/${d}?`;
        kind = "number";
        label = "Complete wholes";
        answer = `${w}`;
      } else {
        prompt = `Remove all complete wholes from ${total}/${d}. What fraction of one whole remains?`;
        answer = fraction(n, d);
      }
      hint =
        templateId === "improper-whole-part"
          ? `Every ${d} pieces make one whole. How many full groups of ${d} fit in ${total} pieces?`
          : `Take full groups of ${d} out of the ${total} pieces; each group is one whole. How many pieces are left, out of ${d}?`;
      explanation = [
        `${total}/${d} means ${total} pieces, each 1/${d} of a whole.`,
        `${d} pieces make one complete whole, so group the pieces in sets of ${d}.`,
        `${total} pieces make ${count(w, "group")} of ${d}, because ${w} × ${d} = ${w * d}, with ${total} − ${w * d} = ${count(n, "piece")} left over.`,
        `So ${total}/${d} = ${w} ${n}/${d}.`,
        templateId === "improper-whole-part"
          ? `There ${isAre(w)} ${count(w, "complete whole")} in ${total}/${d}.`
          : `After removing the wholes, ${n}/${d} of one whole remains${answer === `${n}/${d}` ? "" : `, which is the same as ${answer}`}.`,
      ];
      break;
    }
    case "mixed-fraction-difference": {
      if (storedCopy) {
        const mixedD = choose([3, 4, 6, 8]),
          whole = r(2, 4),
          other = r(1, whole - 1),
          a = r(1, mixedD - 2),
          b = r(a + 1, mixedD - 1);
        prompt = `Find ${whole} ${a}/${mixedD} − ${other} ${b}/${mixedD}. Give a fraction or whole number.`;
        answer = fraction((whole - other) * mixedD + a - b, mixedD);
        hint = `${a}/${mixedD} is less than ${b}/${mixedD}, so first rename one whole of ${whole} ${a}/${mixedD} as ${mixedD}/${mixedD}: it becomes ${whole - 1} ${mixedD + a}/${mixedD}.`;
        explanation = [
          `Subtract the fraction parts and the whole parts separately.`,
          `${a}/${mixedD} is less than ${b}/${mixedD}, so there are not enough pieces to take ${b} away.`,
          `Trade one whole for ${mixedD}/${mixedD}, which is the same amount: ${whole} ${a}/${mixedD} becomes ${whole - 1} ${mixedD + a}/${mixedD}.`,
          `Fraction parts: ${mixedD + a}/${mixedD} − ${b}/${mixedD} = ${mixedD + a - b}/${mixedD}. Whole parts: ${whole - 1} − ${other} = ${whole - 1 - other}.`,
          `Together that is ${whole - 1 - other === 0 ? `${mixedD + a - b}/${mixedD}` : `${whole - 1 - other} ${mixedD + a - b}/${mixedD}`}. As one fraction in simplest form, the difference is ${answer}.`,
        ];
        break;
      }
      const mixedD = expanded ? d : choose([3, 4, 6, 8]),
        whole = r(2, 4),
        other = r(1, whole - 1);
      const story = applied
        ? mixedDifferenceStory(r, whole, other, mixedD)
        : undefined;
      const a = story ? story.a : r(1, mixedD - 2);
      const b = story ? story.b : r(a + 1, mixedD - 1);
      prompt = story
        ? story.prompt
        : `Find ${whole} ${a}/${mixedD} − ${other} ${b}/${mixedD}. Give a fraction or whole number.`;
      answer = fraction((whole - other) * mixedD + a - b, mixedD);
      hint = `${a}/${mixedD} is less than ${b}/${mixedD}, so first rename one whole of ${whole} ${a}/${mixedD} as ${mixedD}/${mixedD}: it becomes ${whole - 1} ${mixedD + a}/${mixedD}.`;
      explanation = [
        `Subtract the fraction parts and the whole parts separately.`,
        `${a}/${mixedD} is less than ${b}/${mixedD}, so there are not enough pieces to take ${b} away.`,
        `Trade one whole for ${mixedD}/${mixedD}, which is the same amount: ${whole} ${a}/${mixedD} becomes ${whole - 1} ${mixedD + a}/${mixedD}.`,
        `Fraction parts: ${mixedD + a}/${mixedD} − ${b}/${mixedD} = ${mixedD + a - b}/${mixedD}. Whole parts: ${whole - 1} − ${other} = ${whole - 1 - other}.`,
        `Together that is ${whole - 1 - other === 0 ? `${mixedD + a - b}/${mixedD}` : `${whole - 1 - other} ${mixedD + a - b}/${mixedD}`}.`,
        whole - 1 - other === 0
          ? `Simplify that fraction. The difference is ${answer}.`
          : `${whole - 1 - other} wholes are ${(whole - 1 - other) * mixedD}/${mixedD}. Add the fraction part: ${(whole - 1 - other) * mixedD} + ${mixedD + a - b} = ${(whole - 1 - other) * mixedD + mixedD + a - b}. In simplest form, the difference is ${answer}.`,
      ];
      break;
    }
    case "unlike-fraction-difference": {
      const b = choose([2, 3, 4]),
        q = choose([5, 6, 8].filter((x) => x !== b)),
        a = r(1, b),
        c = r(1, q);
      const left = a * q >= c * b ? [a, b] : [c, q],
        right = a * q >= c * b ? [c, q] : [a, b];
      prompt = `Find ${left[0]}/${left[1]} − ${right[0]}/${right[1]}.`;
      answer = fraction(
        left[0]! * right[1]! - right[0]! * left[1]!,
        left[1]! * right[1]!,
      );
      const common = (left[1]! * right[1]!) / gcd(left[1]!, right[1]!);
      hint = `Rename ${left[0]}/${left[1]} and ${right[0]}/${right[1]} with the common denominator ${common}, so both count the same size of piece. Then subtract the numerators.`;
      const [ln, rn] = [
        (left[0]! * common) / left[1]!,
        (right[0]! * common) / right[1]!,
      ];
      explanation = [
        `The bottom number, the denominator, gives the size of each piece. Pieces of size 1/${left[1]} and 1/${right[1]} are different, so you cannot subtract yet.`,
        `${common} is a multiple of both ${left[1]} and ${right[1]}, so both fractions can be cut into pieces of size 1/${common}.`,
        `${left[0]}/${left[1]} = ${ln}/${common} and ${right[0]}/${right[1]} = ${rn}/${common}.`,
        `Now the pieces match, so subtract the top numbers: ${ln} − ${rn} = ${ln - rn}.`,
        `That leaves ${simplified(ln - rn, common)}, so ${left[0]}/${left[1]} − ${right[0]}/${right[1]} = ${answer}.`,
      ];
      break;
    }
    case "fraction-distance-gap": {
      if (wordingSince(2)) {
        // Unlike denominators, so the gap cannot be counted off the line.
        let left: readonly [number, number] = [1, 2],
          right: readonly [number, number] = [5, 6];
        for (let guard = 0; guard < 400; guard++) {
          const [b, q] = [choose(GAP_DENOMS), choose(GAP_DENOMS)];
          const [n, m] = [r(1, b - 1), r(1, q - 1)];
          const steps = m * b - n * q;
          if (b === q || gcd(n, b) > 1 || gcd(m, q) > 1) continue;
          if ((b * q) / gcd(b, q) > 24 || steps / (b * q) < 0.16) continue;
          // The answer must not repeat one of the stated positions.
          const gap = fraction(steps, b * q);
          if (gap === `${n}/${b}` || gap === `${m}/${q}`) continue;
          [left, right] = [
            [n, b],
            [m, q],
          ];
          break;
        }
        const [[a, b], [c, q]] = [left, right];
        const common = (b * q) / gcd(b, q);
        const [an, cn] = [(a * common) / b, (c * common) / q];
        const tex = (n: number, m: number) => `$\\frac{${n}}{${m}}$`;
        figure = {
          kind: "scene",
          scene: numberLine({ min: 0, max: 1, labels: [0, 1] })
            .mark(a / b, { label: "A" })
            .mark(c / q, { label: "B" })
            .scene({ width: 360, maxHeight: 180 }),
        };
        prompt = `On a line marked in meters, $A$ is at ${tex(a, b)} meter and $B$ is at ${tex(c, q)} meter. How many meters apart are $A$ and $B$?`;
        label = "Distance in meters";
        answer = fraction(cn - an, common);
        hint = `Both positions must count the same size of step. Rename ${tex(a, b)} and ${tex(c, q)} with the common denominator ${common}.`;
        explanation = [
          `The distance from $A$ to $B$ is the greater position minus the lesser one. The steps differ in size, 1/${b} meter and 1/${q} meter, so they cannot be subtracted yet.`,
          `${common} is a multiple of both ${b} and ${q}, so steps of 1/${common} meter fit both.`,
          `$A$ is at ${a}/${b}${b === common ? "" : ` = ${an}/${common}`} and $B$ is at ${c}/${q}${q === common ? "" : ` = ${cn}/${common}`}.`,
          `Now the steps match: ${cn} − ${an} = ${cn - an}, so the distance is ${simplified(cn - an, common)} meter.`,
          `$A$ and $B$ are ${answer} meter apart.`,
        ];
        break;
      }
      const a = r(0, 3 * d - 1),
        b = r(a + 1, 3 * d);
      figure = {
        kind: "rational-line",
        denominator: d,
        maxWhole: 3,
        points: [
          { numerator: a, label: "A" },
          { numerator: b, label: "B" },
        ],
        unit: "meters",
      };
      prompt = `How many meters separate $A$ and $B$? Each meter has ${d} equal steps.`;
      label = "Distance in meters";
      answer = fraction(b - a, d);
      hint = `Count the steps between $A$ and $B$ on the line, not from 0. Each meter has ${d} steps, so write that count over ${d}.`;
      explanation = [
        `Each meter is split into ${d} equal steps, so one step is 1/${d} meter.`,
        `${a === 0 ? "$A$ is at 0." : `$A$ is ${count(a, "step")} from 0, at ${a}/${d}.`} $B$ is ${count(b, "step")} from 0, at ${b}/${d}.`,
        `The distance between them is the steps from $A$ to $B$: ${b} − ${a} = ${b - a}.`,
        `${count(b - a, "step")} of 1/${d} meter ${b - a === 1 ? "is" : "make"} ${simplified(b - a, d)} ${unitAfter(answer, "meter")}.`,
        `$A$ and $B$ are ${answer} ${unitAfter(answer, "meter")} apart.`,
      ];
      break;
    }
    case "whole-times-fraction": {
      if (storedCopy) {
        const n = r(1, d - 1),
          groups = r(2, 5);
        prompt = `Each of ${groups} containers holds ${n}/${d} liter. How many liters do they hold altogether?`;
        label = "Total liters";
        answer = fraction(groups * n, d);
        figure = {
          kind: "fraction-strips",
          parts: d,
          wholes: 1,
          unit: "one liter",
          rows: [{ selected: n, label: "one container" }],
        };
        hint = `${groups} containers of ${n}/${d} liter is ${groups} groups of ${n} pieces, each piece 1/${d} liter. Count all the pieces.`;
        explanation = [
          `Each container holds ${n}/${d} liter: ${count(n, "piece")} of size 1/${d} liter.`,
          `${groups} containers make ${groups} equal groups of ${n} pieces, so multiply: ${groups} × ${n} = ${groups * n} pieces.`,
          `${groups * n} pieces of 1/${d} liter make ${simplified(groups * n, d)} ${unitAfter(answer, "liter")}.`,
          `Altogether the containers hold ${answer} ${unitAfter(answer, "liter")}.`,
        ];
        break;
      }
      let n0 = r(1, d - 1);
      const groups = r(2, 5);
      // Stories say the amount the way people do. 2/4 liter is 1/2 liter.
      // A hundredth that reduces to an unnatural denominator (1/50, 1/25, 1/20)
      // is redrawn so the story can stay in a real unit.
      const natural = new Set([2, 3, 4, 5, 6, 8, 10, 12, 16, 100]);
      if (applied) {
        for (let guard = 0; guard < 40 && !natural.has(d / gcd(n0, d)); guard++)
          n0 = r(1, d - 1);
        if (!natural.has(d / gcd(n0, d))) n0 = 1;
      }
      const g = applied ? gcd(n0, d) : 1;
      const n = n0 / g;
      const den = d / g;
      const scene = applied ? groupsStory(r, groups, n, den) : undefined;
      const unit = scene?.unit ?? "liter";
      const noun = scene?.noun ?? "containers";
      prompt = scene
        ? scene.prompt
        : `Each of ${groups} containers holds ${n}/${den} liter. How many liters do they hold altogether?`;
      label = `Total ${plural(unit)}`;
      answer = fraction(groups * n, den);
      if (den <= 12)
        figure = {
          kind: "fraction-strips",
          parts: den,
          wholes: 1,
          unit: scene ? `one ${unit}` : "one liter",
          rows: [
            {
              selected: n,
              label: scene ? `one of the ${noun}` : "one container",
            },
          ],
        };
      hint = `${groups} ${noun} of ${n}/${den} ${unit} is ${groups} groups of ${count(n, "piece")}, each piece 1/${den} ${unit}. Count all the pieces, then simplify.`;
      explanation = [
        `Each one holds ${n}/${den} ${unit}: ${count(n, "piece")} of size 1/${den} ${unit}.`,
        `${groups} ${noun} make ${groups} equal groups of ${n} pieces, so multiply: ${groups} × ${n} = ${groups * n} pieces.`,
        `${groups * n} pieces of 1/${den} ${unit} make ${simplified(groups * n, den)} ${unitAfter(answer, unit)}.`,
        `Altogether that is ${answer} ${unitAfter(answer, unit)}.`,
      ];
      break;
    }
    case "whole-sharing-fraction": {
      const total = r(1, 3),
        people = r(2, 6);
      prompt = `Share ${total} liters equally among ${people} people. How many liters does each person receive?`;
      label = "Liters per person";
      answer = fraction(total, people);
      hint = `Split each of the ${total} liters into ${people} equal parts. Each person gets one part from every liter.`;
      explanation = [
        `Sharing equally means dividing: ${total} ÷ ${people}.`,
        `Cut each liter into ${people} equal parts. Each part is 1/${people} liter.`,
        `Each person takes one part from every liter, so each gets ${count(total, "part")} of 1/${people} liter: ${simplified(total, people)}.`,
        `Check: ${people} people × ${total}/${people} liter = ${total} ${unitAfter(`${total}`, "liter")}, all of the water.`,
        `Each person receives ${answer} ${unitAfter(answer, "liter")}.`,
      ];
      break;
    }
    case "unit-fraction-share":
    case "fraction-share-amount": {
      const n = templateId === "unit-fraction-share" ? 1 : r(2, d),
        people = r(2, 5);
      prompt = `Share ${n}/${d} liter equally among ${people} people. How many liters does each person receive?`;
      label = "Liters per person";
      answer = fraction(n, d * people);
      figure = strips(d, n, "one liter", 1);
      hint =
        n === 1
          ? `Cut the 1/${d} liter into ${people} equal parts. How big is one part, compared with a whole liter?`
          : n % people === 0
            ? `${n}/${d} liter is ${n} equal pieces. Share the ${n} pieces among ${people} people, then name one person's part.`
            : `${n}/${d} liter is ${n} pieces of 1/${d} liter, which do not share evenly among ${people}. Cut every piece into ${people} parts first.`;
      explanation = [
        `Sharing equally among ${people} people means dividing by ${people}.`,
        n % people === 0
          ? `${n}/${d} liter is ${n} pieces of 1/${d} liter. ${n} ÷ ${people} = ${n / people}, so each person gets ${count(n / people, "piece")}.`
          : `Cut each 1/${d}-liter piece into ${people} equal parts. Each new part is 1/${d * people} liter, because a liter now holds ${d} × ${people} = ${d * people} of them.`,
        n % people === 0
          ? `${count(n / people, "piece")} of 1/${d} liter is ${simplified(n / people, d)} ${unitAfter(answer, "liter")}.`
          : n === 1
            ? `Each person gets one of those parts, so 1/${d} ÷ ${people} = 1/${d * people}.`
            : `Each person takes one part from each of the ${n} pieces, so ${n}/${d} ÷ ${people} = ${simplified(n, d * people)}.`,
        `Each person receives ${answer} ${unitAfter(answer, "liter")}.`,
      ];
      break;
    }
    case "whole-unit-groups": {
      const total = r(1, 3);
      prompt = `How many 1/${d}-liter containers can be filled from ${total} liters?`;
      kind = "number";
      label = "Number of containers";
      answer = `${total * d}`;
      figure = strips(d, total * d, "one liter", total);
      hint = `One liter fills ${d} containers of 1/${d} liter. How many do ${total} liters fill?`;
      explanation = [
        `Each container holds 1/${d} liter, so ${d} containers fill exactly one liter.`,
        `Every liter fills ${d} containers, so ${total === 1 ? "1 liter fills" : `${total} liters fill`} ${total} × ${d} = ${total * d} containers.`,
        `${total * d} containers can be filled.`,
      ];
      break;
    }
    case "fraction-group-count": {
      const divisor = !wordingSince(3) ? r(2, d) : d === 2 ? 3 : r(2, d - 1);
      let total = r(1, 3 * d);
      while (wordingSince(3) && total === divisor) total = r(1, 3 * d);
      prompt = `A container holds ${divisor}/${d} liter. How many containerfuls are in ${total}/${d} liters? Count a partial containerful as a fraction.`;
      label = "Containerfuls, including a partial one";
      answer = fraction(total, divisor);
      figure = {
        kind: "fraction-strips",
        parts: d,
        wholes: Math.ceil(Math.max(total, divisor) / d),
        unit: "one liter",
        rows: [
          { selected: total, label: "total water" },
          { selected: divisor, label: "one container" },
        ],
      };
      hint = `Both amounts count pieces of 1/${d} liter: the water is ${total} pieces and one container holds ${divisor}. How many groups of ${divisor} are in ${total}, counting a part group as a fraction?`;
      explanation = [
        `Both amounts count pieces of size 1/${d} liter, so compare the piece counts.`,
        `The water is ${count(total, "piece")}, and one container holds ${count(divisor, "piece")}.`,
        `How many groups of ${divisor} fit in ${total}? Divide: ${total} ÷ ${divisor} = ${simplified(total, divisor)}.`,
        `A part of a group counts as a fraction of a containerful. The answer counts containers, not liters.`,
        `The water fills ${answer} ${unitAfter(answer, "containerful")}.`,
      ];
      break;
    }
    case "fraction-of-quantity": {
      const n = r(1, d - 1),
        total = r(2, 9);
      prompt = `A jug holds ${total} liters. You use ${n}/${d} of its water. How many liters do you use?`;
      label = "Liters used";
      answer = fraction(n * total, d);
      hint = `Split the ${total} liters into ${d} equal shares, then take ${n} of those shares.`;
      explanation = [
        `${n}/${d} of the water means: split it into ${d} equal shares and take ${n} of them.`,
        `One share is ${total} ÷ ${d} = ${simplified(total, d)} ${unitAfter(fraction(total, d), "liter")}.`,
        ...(n === 1
          ? []
          : [
              `Take ${n} shares: ${n} × ${total}/${d} = ${simplified(n * total, d)} ${unitAfter(answer, "liter")}.`,
            ]),
        `You use ${answer} ${unitAfter(answer, "liter")} of water.`,
      ];
      break;
    }
    default:
      throw new Error(`Unsupported fraction template: ${templateId}`);
  }
  let variant: ProblemVariant | undefined;
  if (
    templateId === "equivalent-numerator" &&
    denomAxes &&
    "surface" in denomAxes
  ) {
    const surface =
      denomAxes.surface === "multiplier" ? "multiplier" : "numerator";
    if (expanded || surface === "multiplier" || applied)
      variant = {
        id: `${expanded ? "expanded" : "legacy"}-${surface}${applied ? "-applied" : ""}`,
        axes: axisRecord({
          denominator: expanded ? "expanded" : "legacy",
          surface,
          ...(applied ? { setting: "applied" } : {}),
        }),
      };
  } else if (expanded || applied)
    variant = {
      id: [expanded ? "expanded" : "", applied ? "applied" : ""]
        .filter(Boolean)
        .join("-"),
      axes: axisRecord({
        ...(expanded ? { denominator: "expanded" } : {}),
        ...(applied ? { setting: "applied" } : {}),
      }),
    };
  if (
    (templateId === "equivalent-numerator" ||
      templateId === "equivalent-denominator") &&
    grade3Band(templateId, seed)
  )
    variant = {
      id: variant?.id ? `${variant.id}-grade3` : "grade3",
      axes: axisRecord({ ...(variant?.axes ?? {}), band: "grade3" }),
    };
  if (
    templateId === "fraction-whole-as-parts" &&
    unitDenominatorOn(templateId, seed)
  )
    variant = {
      id: variant?.id ? `${variant.id}-unitden` : "unitden",
      axes: axisRecord({ ...(variant?.axes ?? {}), unitden: "on" }),
    };
  return {
    ...(variant ? { variant } : {}),
    public: {
      id: createHash("sha256")
        .update(JSON.stringify([templateId, 1, seed]))
        .digest("hex"),
      templateId,
      templateVersion: 1,
      seed,
      prompt,
      skillId: template.skillId,
      response: { kind, label },
      ...(figure ? { figure } : {}),
    },
    answer,
    hint,
    explanation,
  };
}
