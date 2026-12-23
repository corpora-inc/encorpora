import { createHash } from "node:crypto";
import type {
  FigureCapability,
  GeneratedProblem,
  TemplateMetadata,
} from "./contracts";
import { count, isAre } from "./agreement";
import { formatWhole } from "./comparison-practice";
import { random as stream, shuffle, type Random } from "./distribution-practice";
import { scene } from "./scene/author";
import type { Element, PathOp } from "./scene/spec";
import { serializeSelection } from "./selection-response";
import { chooseAxes, defineAxis, wordingSince } from "./variation/axes";

/**
 * Released-item surfaces on place value and like fractions.
 *
 * Each new surface is its own axis, introduced at a later template version.
 * Below that version the axis is forced to its legacy value and the stored
 * generator runs, so a saved workbook reprints the problem it stored.
 */

const need = (ok: boolean, what: string) => {
  if (!ok) throw new Error(`Need ${what}`);
};

const problemId = (id: string, seed: string) =>
  createHash("sha256").update(JSON.stringify([id, 1, seed])).digest("hex");

const texWhole = (n: number) =>
  `$${formatWhole(n).replaceAll(",", "{,}")}$`;

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

const fractionText = (n: number, d: number) => {
  const g = gcd(Math.abs(n), d) || 1;
  const a = n / g;
  const b = d / g;
  return b === 1 ? `${a}` : `${a}/${b}`;
};

/** A versioned axis. Legacy keeps the stored generator. */
export function gapAxis(
  templateId: string,
  seed: string,
  axisId: string,
  since: number,
  values: readonly string[],
  weights: readonly number[],
  /** Figure capability a value's scene needs; a client without it gets legacy. */
  needs?: Partial<Record<string, FigureCapability>>,
): string {
  const axis = defineAxis(axisId, ["legacy", ...values], {
    legacy: "legacy",
    silentLegacy: true,
    since,
    weights,
    ...(needs ? { needs } : {}),
  });
  return chooseAxes(templateId, seed, { [axisId]: axis })[axisId]!;
}

function baseProblem(
  meta: Pick<TemplateMetadata, "id" | "skillId">,
  seed: string,
  task: string,
  draft: {
    prompt: string;
    response: GeneratedProblem["public"]["response"];
    answer: string;
    hint: string;
    explanation: string[];
    figure?: GeneratedProblem["public"]["figure"];
    choiceFeedback?: Record<string, string>;
    axisId?: string;
  },
): GeneratedProblem {
  return {
    public: {
      id: problemId(meta.id, seed),
      templateId: meta.id,
      templateVersion: 1,
      seed,
      skillId: meta.skillId,
      prompt: draft.prompt,
      response: draft.response,
      ...(draft.figure ? { figure: draft.figure } : {}),
    },
    answer: draft.answer,
    hint: draft.hint,
    explanation: draft.explanation,
    ...(draft.choiceFeedback ? { choiceFeedback: draft.choiceFeedback } : {}),
    variant: {
      id: task,
      axes: { [draft.axisId ?? "task"]: task },
    },
  };
}

/* ------------------------------------------------ place-value statements */

const WHOLE_PLACES = [
  "ones",
  "tens",
  "hundreds",
  "thousands",
  "ten thousands",
  "hundred thousands",
] as const;

const DECIMAL_PLACES = [
  "ones",
  "tenths",
  "hundredths",
  "thousandths",
] as const;

/** Where one copy of the digit sits. */
type Spot = {
  /** "the hundreds place" inside one number, or a separate decimal "$0.06$". */
  token: string;
  place: string;
  /** Power of ten of the place: 2 for hundreds, -2 for hundredths. */
  power: number;
};

type RatioCase = {
  digit: number;
  /** The one number holding both digits, or null for two separate decimals. */
  within: string | null;
  high: Spot;
  low: Spot;
};

function decimalToken(digit: number, placesRight: number): string {
  if (placesRight === 0) return String(digit);
  return `0.${"0".repeat(placesRight - 1)}${digit}`;
}

function ratioCase(r: Random): RatioCase {
  const digit = r(1, 9);
  const gap = (r(0, 1) === 0 ? 1 : 2) as 1 | 2;
  if (r(0, 1) === 0) {
    const length = r(4, 6);
    const high = r(gap, length - 1);
    const low = high - gap;
    const digits: number[] = [];
    for (let p = length - 1; p >= 0; p--) {
      if (p === high || p === low) digits.push(digit);
      else {
        let d = r(p === length - 1 ? 1 : 0, 8);
        if (d >= digit) d++;
        digits.push(d);
      }
    }
    const spot = (p: number): Spot => ({
      token: `the ${WHOLE_PLACES[p]!} place`,
      place: WHOLE_PLACES[p]!,
      power: p,
    });
    return {
      digit,
      within: texWhole(Number(digits.join(""))),
      high: spot(high),
      low: spot(low),
    };
  }
  // Two separate decimals, or one number with the digit in the ones and tenths.
  const form = r(0, 3);
  if (form === 3 || (form !== 2 && gap === 1 && r(0, 2) === 0))
    return {
      digit,
      within: `$${digit}.${digit}$`,
      high: { token: "the ones place", place: "ones", power: 0 },
      low: { token: "the tenths place", place: "tenths", power: -1 },
    };
  const rightPlaces = gap === 2 ? 3 : form === 0 ? 2 : 3;
  const leftPlaces = rightPlaces - gap;
  const spot = (places: number): Spot => ({
    token: `$${decimalToken(digit, places)}$`,
    place: DECIMAL_PLACES[places]!,
    power: -places,
  });
  return { digit, within: null, high: spot(leftPlaces), low: spot(rightPlaces) };
}

const capital = (s: string) => `${s[0]!.toUpperCase()}${s.slice(1)}`;
const placesWords = (n: number) => (n === 1 ? "one place" : "two places");

/** "$10$ times" or "$\frac{1}{10}$ of" for a power of ten. */
const factorPhrase = (power: number) =>
  power > 0
    ? `$${10 ** power}$ times`
    : `$\\frac{1}{${10 ** -power}}$ of`;

/**
 * True statement about the same digit in two places. The first-named digit
 * is in the greater place or the smaller one, so the key is 10, 100, 1/10 or
 * 1/100 times. The four choices are always those four factors: one reverses
 * the direction, one miscounts the places, one does both.
 */
function placeRatioStatement(
  meta: Pick<TemplateMetadata, "id" | "skillId">,
  seed: string,
): GeneratedProblem {
  const r = stream(`${meta.id}:ratio:statement`, seed);
  const item = ratioCase(r);
  const down = r(0, 1) === 1;
  const [a, b] = down ? [item.low, item.high] : [item.high, item.low];
  const gap = a.power - b.power;
  const size = Math.abs(gap);
  const d = item.digit;
  const named = (s: Spot) => `the $${d}$ in ${s.token}`;
  const dir = gap > 0 ? "left" : "right";
  const worth = gap > 0 ? "more" : "less";
  const relation = `the ${a.place} place is ${placesWords(size)} to the ${dir} of the ${b.place} place.`;
  const places = item.within
    ? `In ${item.within}, ${relation}`
    : `${capital(named(a))} is in the ${a.place} place, and ${named(b)} is in the ${b.place} place. ${capital(relation)}`;
  const valueIs = (power: number) =>
    `The value of ${named(a)} is ${factorPhrase(power)} the value of ${named(b)}.`;
  // A choice holds 120 characters. With the two longest place names (the
  // hundred thousands and the ten thousands) that sentence runs past it,
  // and the draw was refused. From version 4 those four choices are worded
  // shorter; every other problem keeps its sentence.
  const fits = wordingSince(4)
    ? [1, 2, -1, -2].every((power) => valueIs(power).length <= 120)
    : true;
  const statement = (power: number) =>
    fits
      ? valueIs(power)
      : `${capital(named(a))} has ${factorPhrase(power)} the value of ${named(b)}.`;
  const sign = gap > 0 ? 1 : -1;
  const choices = [gap, sign * (3 - size), -gap, -sign * (3 - size)].map(
    (power) => {
      const reversed = Math.sign(power) !== sign;
      const miscounted = Math.abs(power) !== size;
      const feedback = !reversed
        ? `${capital(relation)} That is ${placesWords(size)}, not ${placesWords(3 - size)}, so the factor is ${factorPhrase(gap).replace(/ (times|of)$/, "")}.`
        : !miscounted
          ? `That is backward. ${capital(relation)} So ${named(a)} is worth ${worth}, not ${gap > 0 ? "less" : "more"}.`
          : `That is backward and counts ${placesWords(3 - size)}. ${capital(relation)} So ${named(a)} is worth ${worth}.`;
      return { power, label: statement(power), feedback };
    },
  );
  need(new Set(choices.map((c) => c.label)).size === 4, "four statements");
  const order = shuffle(r, choices);
  let answer = "";
  const choiceFeedback: Record<string, string> = {};
  const options = order.map((choice, i) => {
    const id = `option-${"abcd"[i]}`;
    if (choice.power === gap) answer = id;
    else choiceFeedback[id] = choice.feedback;
    return { id, label: choice.label };
  });
  need(answer !== "", "one true statement");
  const step =
    gap === 1
      ? "Each place is worth 10 times the place to its right."
      : gap === 2
        ? "Each place is worth 10 times the place to its right, so two places to the left is 10 × 10 = 100 times."
        : gap === -1
          ? "Each place is worth $\\frac{1}{10}$ of the place to its left."
          : "Each place is worth $\\frac{1}{10}$ of the place to its left, so two places to the right is $\\frac{1}{10}$ of $\\frac{1}{10}$, which is $\\frac{1}{100}$.";
  return baseProblem(meta, seed, "statement", {
    prompt: `${item.within ? `In ${item.within}, compare` : "Compare"} ${named(a)} with ${named(b)}. Which statement is true?`,
    response: { kind: "choice", label: "Choose one statement", options },
    answer,
    hint: `${places} Each place is worth 10 times the place to its right and $\\frac{1}{10}$ of the place to its left.`,
    explanation: [places, step, `So ${statement(gap)[0]!.toLowerCase()}${statement(gap).slice(1)}`],
    choiceFeedback,
  });
}

type Marked = {
  label: string;
  /** Value of the boxed digit divided by the value of the underlined digit. */
  ratio: number;
  boxPlace: string;
  linePlace: string;
  boxDigit: number;
  lineDigit: number;
};

function markedWhole(
  digits: number[],
  boxFromRight: number,
  lineFromRight: number,
): Marked {
  const n = digits.length;
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const fromRight = n - 1 - i;
    let bit = String(digits[i]);
    if (fromRight === boxFromRight) bit = `\\boxed{${bit}}`;
    else if (fromRight === lineFromRight) bit = `\\underline{${bit}}`;
    parts.push(bit);
    const remaining = n - 1 - i;
    if (remaining > 0 && remaining % 3 === 0) parts.push("{,}");
  }
  const boxDigit = digits[n - 1 - boxFromRight]!;
  const lineDigit = digits[n - 1 - lineFromRight]!;
  const ratio = (boxDigit * 10 ** boxFromRight) / (lineDigit * 10 ** lineFromRight);
  return {
    label: `$${parts.join("")}$`,
    ratio,
    boxPlace: WHOLE_PLACES[boxFromRight]!,
    linePlace: WHOLE_PLACES[lineFromRight]!,
    boxDigit,
    lineDigit,
  };
}

function fillDigits(r: Random, length: number, marks: Map<number, number>): number[] {
  const digits: number[] = [];
  for (let fromRight = length - 1; fromRight >= 0; fromRight--) {
    const fixed = marks.get(fromRight);
    if (fixed != null) digits.push(fixed);
    else digits.push(r(fromRight === length - 1 ? 1 : 0, 9));
  }
  if (digits[0] === 0) digits[0] = r(1, 9);
  return digits;
}

function oneMarked(r: Random, kind: "ten" | "hundred" | "right" | "differ"): Marked {
  const length = r(4, 6);
  const digit = r(1, 9);
  let box = 1;
  let line = 0;
  const marks = new Map<number, number>();
  if (kind === "ten") {
    line = r(0, length - 2);
    box = line + 1;
    marks.set(box, digit);
    marks.set(line, digit);
  } else if (kind === "hundred") {
    line = r(0, length - 3);
    box = line + 2;
    marks.set(box, digit);
    marks.set(line, digit);
  } else if (kind === "right") {
    box = r(0, length - 2);
    line = box + 1;
    marks.set(box, digit);
    marks.set(line, digit);
  } else {
    line = r(0, length - 2);
    box = line + 1;
    let other = r(1, 8);
    if (other >= digit) other++;
    marks.set(box, digit);
    marks.set(line, other);
  }
  const built = markedWhole(fillDigits(r, length, marks), box, line);
  const expect =
    kind === "ten" ? 10 : kind === "hundred" ? 100 : kind === "right" ? 0.1 : null;
  if (expect != null) need(Math.abs(built.ratio - expect) < 1e-9, `${kind} ratio`);
  else need(Math.abs(built.ratio - 10) > 1e-9, "different digits are not 10 times");
  return built;
}

function placeRatioSelect(
  meta: Pick<TemplateMetadata, "id" | "skillId">,
  seed: string,
): GeneratedProblem {
  const r = stream(`${meta.id}:ratio:select-every`, seed);
  const trueCount = r(0, 1) === 0 ? 2 : 3;
  const kinds: ("ten" | "hundred" | "right" | "differ")[] = [
    ...Array.from({ length: trueCount }, () => "ten" as const),
    "hundred",
    "right",
    ...(trueCount === 2 ? ["differ" as const] : []),
  ];
  let marks: Marked[] = [];
  for (let guard = 0; guard < 30; guard++) {
    marks = kinds.map((kind) => oneMarked(r, kind));
    if (new Set(marks.map((m) => m.label)).size === marks.length) break;
  }
  need(new Set(marks.map((m) => m.label)).size === marks.length, "five distinct numbers");
  const cards = shuffle(r, marks);
  const options = cards.map((card, i) => ({
    id: `option-${"abcdefgh"[i]}`,
    label: card.label,
  }));
  const answer = serializeSelection(
    options.filter((_, i) => Math.abs(cards[i]!.ratio - 10) < 1e-9).map((o) => o.id),
  );
  need(JSON.parse(answer).length === trueCount, "true count");
  const why = (m: Marked) => {
    if (Math.abs(m.ratio - 10) < 1e-9)
      return `In ${m.label}, the boxed $${m.boxDigit}$ is in the ${m.boxPlace} place and the underlined $${m.lineDigit}$ is in the ${m.linePlace} place, one place to the right, so the boxed digit is worth 10 times as much.`;
    if (Math.abs(m.ratio - 100) < 1e-9)
      return `In ${m.label}, the boxed digit is two places to the left of the underlined digit, so it is worth 100 times as much, not 10.`;
    if (Math.abs(m.ratio - 0.1) < 1e-9)
      return `In ${m.label}, the boxed digit is one place to the right of the underlined digit, so it is worth one tenth as much, not 10 times.`;
    return `In ${m.label}, the boxed digit and the underlined digit are different digits, so the boxed digit is not worth 10 times the underlined digit.`;
  };
  return baseProblem(meta, seed, "select-every", {
    prompt:
      "Select every number in which the boxed digit is worth 10 times the underlined digit.",
    response: {
      kind: "multi-select",
      label: "Select every match",
      selectionCount: trueCount,
      options,
    },
    answer,
    hint: "A digit one place to the left of the same digit is worth 10 times as much. Two places to the left is 100 times, and a digit to the right is worth less.",
    explanation: cards.map(why),
  });
}

/** Statement or select-every for digit-value-ratio, or null on the stored task. */
export function digitRatioGap(
  meta: TemplateMetadata,
  seed: string,
): GeneratedProblem | null {
  const task = gapAxis(
    meta.id,
    seed,
    "task",
    3,
    ["statement", "select-every"],
    [48, 2, 2],
  );
  if (task === "legacy") return null;
  return task === "statement"
    ? placeRatioStatement(meta, seed)
    : placeRatioSelect(meta, seed);
}

/* ---------------------------------------------------- seven-digit rounding */

const roundTo = (n: number, unit: number) =>
  Math.floor((n + unit / 2) / unit) * unit;

function sevenDigitRound(
  meta: Pick<TemplateMetadata, "id" | "skillId">,
  seed: string,
): GeneratedProblem {
  const r = stream(`${meta.id}:seven-digit`, seed);
  let n = 0;
  let unit = 10_000;
  let name = "ten thousand";
  let found = false;
  for (let guard = 0; guard < 40; guard++) {
    const hundredThousand = r(0, 1) === 1;
    unit = hundredThousand ? 100_000 : 10_000;
    name = hundredThousand ? "hundred thousand" : "ten thousand";
    const halfway = r(0, 7) === 0;
    n = r(1_000_000, 9_999_999);
    const below = unit / 10;
    let digit = halfway ? 5 : r(0, 9);
    if (!halfway && digit === 5) digit = r(0, 1) === 0 ? r(0, 4) : r(6, 9);
    const lower = halfway && r(0, 1) === 0 ? 0 : n % below;
    n = Math.floor(n / unit) * unit + digit * below + (lower % below);
    if (n < 1_000_000 || n > 9_999_999) continue;
    const answer = roundTo(n, unit);
    if (answer === n) continue;
    const coarser = unit === 10_000 ? 100_000 : 1_000_000;
    const finer = unit / 10;
    if (roundTo(n, coarser) === answer) continue;
    if (finer >= 1_000 && roundTo(n, finer) === answer) continue;
    const up = Math.floor(n / unit) * unit + unit;
    const down = Math.floor(n / unit) * unit;
    if ((n % unit >= unit / 2 ? down : up) === answer) continue;
    found = true;
    break;
  }
  need(found && n >= 1_000_000 && n <= 9_999_999, "seven-digit number");
  const answer = roundTo(n, unit);
  const deciding = Math.floor(n / (unit / 10)) % 10;
  const look = unit === 10_000 ? "thousands" : "ten thousands";
  const below = Math.floor(n / unit) * unit;
  const above = below + unit;
  const shown = formatWhole(n);
  const steps =
    n === below
      ? [
          `${shown} is already a whole number of ${name}s, so rounding to the nearest ${name} leaves it unchanged.`,
          `${shown} rounds to ${formatWhole(answer)}.`,
        ]
      : deciding === 5 && n % unit === unit / 2
        ? [
            `${shown} is exactly halfway between ${formatWhole(below)} and ${formatWhole(above)}. A halfway number rounds up.`,
            `${shown} rounds to ${formatWhole(answer)}.`,
          ]
        : deciding >= 5
          ? [
              `The ${look} digit of ${shown} is ${deciding}, which is 5 or more, so ${shown} rounds up to ${formatWhole(above)}.`,
              `${shown} rounds to ${formatWhole(answer)}.`,
            ]
          : [
              `The ${look} digit of ${shown} is ${deciding}, which is less than 5, so ${shown} rounds down to ${formatWhole(below)}.`,
              `${shown} rounds to ${formatWhole(answer)}.`,
            ];
  return baseProblem(meta, seed, "seven-digit", {
    axisId: "range",
    prompt: `Round ${shown} to the nearest ${name}.`,
    response: { kind: "number", label: "Answer" },
    answer: String(answer),
    hint: `In ${shown}, look at the ${look} digit, ${deciding}. A digit of 5 or more rounds up to the next ${name}. A smaller digit rounds down.`,
    explanation: [
      `Rounding to the nearest ${name} means finding the closest number that is a whole number of ${name}s.`,
      ...steps,
    ],
  });
}

/** Seven-digit rounding, or null on the stored range. */
export function roundSevenGap(
  meta: TemplateMetadata,
  seed: string,
): GeneratedProblem | null {
  const range = gapAxis(meta.id, seed, "range", 3, ["seven-digit"], [10, 2]);
  if (range !== "seven-digit") return null;
  return sevenDigitRound(meta, seed);
}

/* ------------------------------------------- five-digit digit clue bounds */

export const CLUE_PLACES = ["ones", "tens", "hundreds", "thousands"] as const;

export type DigitClue = {
  low: number;
  high: number;
  place: (typeof CLUE_PLACES)[number];
  /** The digit in that place is, is greater than, or is less than `digit`. */
  relation: "is" | "greater" | "less";
  digit: number;
  options: { n: number; kind: "match" | "above" | "below" | "inside" }[];
};

export const placeDigit = (n: number, place: DigitClue["place"]) =>
  Math.floor(n / 10 ** CLUE_PLACES.indexOf(place)) % 10;

export const clueHolds = (
  clue: Pick<DigitClue, "place" | "relation" | "digit">,
  n: number,
) => {
  const got = placeDigit(n, clue.place);
  return clue.relation === "is"
    ? got === clue.digit
    : clue.relation === "greater"
      ? got > clue.digit
      : got < clue.digit;
};

/**
 * Two five-digit bounds and a digit clue. A narrow window (50 to 100 apart)
 * takes a ones or tens clue; a wide one (600 to 3,099 apart, often across a
 * thousand or ten thousand) takes a hundreds or thousands clue. Each wrong
 * choice fails exactly one clue: above the upper bound, below the lower
 * bound, or between the bounds with the wrong digit.
 */
export function digitClue(r: Random): DigitClue {
  const pick = (xs: number[]) => xs[r(0, xs.length - 1)]!;
  for (let guard = 0; guard < 60; guard++) {
    const wide = r(0, 1) === 1;
    const place = CLUE_PLACES[wide ? r(2, 3) : r(0, 1)]!;
    const width = wide ? r(6, 30) * 100 + r(0, 99) : r(50, 100);
    const low = r(10_000 + width, 99_999 - 2 * width);
    const high = low + width;
    const kind = r(0, 2);
    const relation = kind === 0 ? "is" : kind === 1 ? "greater" : "less";
    const digit = relation === "is" ? r(0, 9) : r(1, 8);
    const clue = { place, relation, digit } as const;
    const range = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, i) => from + i);
    const inside = range(low + 1, high - 1);
    const fits = inside.filter((n) => clueHolds(clue, n));
    const misses = inside.filter((n) => !clueHolds(clue, n));
    const above = range(high + 1, high + width).filter((n) => clueHolds(clue, n));
    const below = range(low - width, low - 1).filter((n) => clueHolds(clue, n));
    if (!fits.length || !misses.length || !above.length || !below.length)
      continue;
    return {
      low,
      high,
      place,
      relation,
      digit,
      options: [
        { n: pick(fits), kind: "match" },
        { n: pick(above), kind: "above" },
        { n: pick(below), kind: "below" },
        { n: pick(misses), kind: "inside" },
      ],
    };
  }
  throw new Error("Need a digit clue window");
}

/* ------------------------------------------- three shaded groups on a grid */

const GRIDS = [
  { rows: 4, cols: 5 },
  { rows: 3, cols: 8 },
  { rows: 3, cols: 10 },
] as const;

const FILLS = ["accent-fill", "warm-fill", "gold-fill"] as const;

function fracTex(n: number, d: number) {
  return `\\frac{${n}}{${d}}`;
}

function sumTex(parts: number[], denoms: number[]) {
  return `$${parts.map((n, i) => fracTex(n, denoms[i]!)).join("+")}$`;
}

function gridScene(rows: number, cols: number, groups: number[]) {
  const n = rows * cols;
  const elements: Element[] = [];
  const owner = new Array<number>(n).fill(-1);
  let at = 0;
  groups.forEach((count, g) => {
    for (let k = 0; k < count; k++) owner[at++] = g;
  });
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const g = owner[i]!;
    elements.push({
      type: "rect",
      id: `c${i}`,
      at: [col, rows - 1 - row],
      size: [1, 1],
      fill: g < 0 ? "paper" : FILLS[g]!,
    });
  }
  const d: PathOp[] = [];
  for (let x = 0; x <= cols; x++)
    d.push(["M", x, 0], ["L", x, rows]);
  for (let y = 0; y <= rows; y++)
    d.push(["M", 0, y], ["L", cols, y]);
  elements.push({ type: "path", id: "grid", d, stroke: "ink", width: 1.75 });
  return scene(...elements).build({
    width: 320,
    maxHeight: 220,
    title: `A grid of ${n} squares with three shaded groups`,
  });
}

function threeGroups(
  meta: Pick<TemplateMetadata, "id" | "skillId">,
  seed: string,
): GeneratedProblem {
  const r = stream(`${meta.id}:three-groups`, seed);
  const grid = GRIDS[r(0, GRIDS.length - 1)]!;
  const total = grid.rows * grid.cols;
  let counts = [1, 1, 1];
  let second: [number, number] | null = null;
  for (let guard = 0; guard < 40; guard++) {
    const a = r(1, Math.floor(total / 3));
    const b = r(1, Math.floor(total / 3));
    const c = r(1, Math.floor(total / 3));
    const shaded = a + b + c;
    if (shaded < 4 || shaded >= total) continue;
    counts = [a, b, c];
    second = null;
    if (r(0, 1) === 0) {
      let s = r(1, shaded - 1);
      if (s > shaded - s) s = shaded - s;
      second = [s, shaded - s];
    }
    const denoms = {
      true3: sumTex(counts, [total, total, total]),
      row: sumTex(counts, [grid.cols, grid.cols, grid.cols]),
      shaded: sumTex(counts, [shaded, shaded, shaded]),
      added: sumTex(counts, [total, total, total * 3]),
      two: second ? sumTex(second, [total, total]) : "",
    };
    const labels = [denoms.true3, denoms.row, denoms.shaded, denoms.added];
    if (second) labels.push(denoms.two);
    if (new Set(labels).size === labels.length) break;
    second = null;
  }
  const shaded = counts.reduce((s, n) => s + n, 0);
  need(shaded < total && counts.every((n) => n > 0), "three groups");
  const true3 = sumTex(counts, [total, total, total]);
  const row = sumTex(counts, [grid.cols, grid.cols, grid.cols]);
  const part = sumTex(counts, [shaded, shaded, shaded]);
  const added = sumTex(counts, [total, total, total * 3]);
  const two = second ? sumTex(second, [total, total]) : null;
  const value = (label: string) => {
    const parts = [...label.matchAll(/\\frac\{(\d+)\}\{(\d+)\}/g)].map((m) => ({
      n: Number(m[1]),
      d: Number(m[2]),
    }));
    return parts.reduce((s, p) => s + p.n / p.d, 0);
  };
  const target = shaded / total;
  need(Math.abs(value(true3) - target) < 1e-9, "three-term sum");
  need(Math.abs(value(row) - target) > 1e-9, "row sum is wrong");
  need(Math.abs(value(part) - target) > 1e-9, "shaded-total sum is wrong");
  need(Math.abs(value(added) - target) > 1e-9, "added-denominator sum is wrong");
  if (two) need(Math.abs(value(two) - target) < 1e-9, "two-term sum");
  const figure = {
    kind: "scene" as const,
    scene: gridScene(grid.rows, grid.cols, counts),
  };
  const named = `${count(counts[0]!, "square")}, then ${count(counts[1]!, "square")}, then ${count(counts[2]!, "square")}`;
  const shared = [
    `The grid has ${grid.rows} rows of ${grid.cols}, so there ${isAre(total)} ${count(total, "square")} in the whole.`,
    `Reading across each row from the left, starting at the top, the shaded groups are ${named}.`,
    `${counts.join(" + ")} = ${shaded}, so the shaded part is ${shaded}/${total} of the grid.`,
  ];
  if (!two) {
    const byRows = sumTex(counts, [grid.rows, grid.rows, grid.rows]);
    // Each wrong sum is one real mistake. Only the added denominators make a
    // smaller sum, so the key is the smallest or the second smallest.
    const smaller = [
      {
        label: added,
        feedback: `The third denominator is ${total * 3}, three copies of ${total} added together. Each group is out of the same ${total} squares.`,
      },
    ].filter((item) => value(item.label) < target - 1e-9);
    const larger = [
      {
        label: row,
        feedback: `That uses ${grid.cols}, the number of squares in one row, as the denominator. The whole grid has ${total} squares.`,
      },
      {
        label: part,
        feedback: `That uses ${shaded}, the number of shaded squares, as the denominator. The denominator is every square in the grid, ${total}.`,
      },
      {
        label: byRows,
        feedback: `That uses ${grid.rows}, the number of rows, as the denominator. The whole grid has ${total} squares.`,
      },
    ].filter((item) => value(item.label) > target + 1e-9);
    const ranks = [0, 1, 2, 3].filter(
      (k) => smaller.length >= k && larger.length >= 3 - k,
    );
    need(ranks.length > 0, "sums on both sides of the answer");
    const belowCount = ranks[r(0, ranks.length - 1)]!;
    // Shaded plus unshaded uses the right denominator, so the key is not the
    // only sum over the whole grid.
    const white = total - shaded;
    const whole = {
      label: sumTex([shaded, white], [total, total]),
      feedback: `That adds the ${count(white, "unshaded square")} to the ${shaded} shaded ones, which makes the whole grid. The shaded part is only the three colored groups.`,
    };
    // When the shaded count equals the rows (or the columns), two of the
    // larger sums are one sum. Each sum is offered once.
    const largerOnce = shuffle(r, larger).filter(
      (item, i, all) => all.findIndex((x) => x.label === item.label) === i,
    );
    const wrong = [
      ...smaller.slice(0, belowCount),
      whole,
      ...largerOnce.slice(0, 2 - belowCount),
    ];
    need(new Set([true3, ...wrong.map((item) => item.label)]).size === 4, "four sums");
    const order = shuffle(r, [{ label: true3, correct: true as const }, ...wrong]);
    let answer = "";
    const choiceFeedback: Record<string, string> = {};
    const options = order.map((choice, i) => {
      const id = `option-${"abcd"[i]}`;
      if ("correct" in choice && choice.correct) answer = id;
      else if ("feedback" in choice) choiceFeedback[id] = choice.feedback;
      return { id, label: choice.label };
    });
    return baseProblem(meta, seed, "three-groups", {
      prompt: "Which sum shows the shaded part of the grid?",
      response: { kind: "choice", label: "Choose one sum", options },
      answer,
      hint: `Count the squares in each shaded group, then count every square in the grid. Each group is that many out of ${total}.`,
      explanation: [
        ...shared,
        `${true3} is that shaded part.`,
      ],
      figure,
      choiceFeedback,
    });
  }
  // Two two-term sums and three three-term sums, one true of each, so the
  // number of terms does not mark the keys.
  const partTwo = sumTex(second!, [shaded, shaded]);
  const cards = shuffle(r, [
    { label: true3, holds: true },
    { label: two, holds: true },
    { label: row, holds: false },
    { label: partTwo, holds: false },
    { label: added, holds: false },
  ]);
  need(new Set(cards.map((c) => c.label)).size === 5, "five sums");
  const options = cards.map((card, i) => ({
    id: `option-${"abcdefgh"[i]}`,
    label: card.label,
  }));
  return baseProblem(meta, seed, "three-groups", {
    prompt: "Which sums show the shaded part of the grid? Choose 2.",
    response: {
      kind: "multi-select",
      label: "Choose 2 sums",
      selectionCount: 2,
      options,
    },
    answer: serializeSelection(
      options.filter((_, i) => cards[i]!.holds).map((o) => o.id),
    ),
    hint: `The whole is all ${total} squares. A sum shows the shaded part when its value is ${shaded}/${total}.`,
    explanation: [
      ...shared,
      `${true3} is the three groups.`,
      `${shaded}/${total} is also ${two}.`,
      `A sum that uses ${grid.cols}, ${shaded}, or ${total * 3} as a denominator is not ${shaded}/${total}.`,
    ],
    figure,
  });
}

/** Three-group grid, or null on the stored decomposition. */
export function decompositionGap(
  meta: TemplateMetadata,
  seed: string,
): GeneratedProblem | null {
  const task = gapAxis(meta.id, seed, "groups", 3, ["three-groups"], [8, 1], {
    "three-groups": "scenes-v1",
  });
  if (task !== "three-groups") return null;
  return threeGroups(meta, seed);
}

/* ------------------------------------ like-fraction difference from models */

function barPair(parts: number, first: number, second: number) {
  const elements: Element[] = [];
  const draw = (y: number, shaded: number, prefix: string) => {
    for (let i = 0; i < parts; i++)
      elements.push({
        type: "rect",
        id: `${prefix}${i}`,
        at: [i, y],
        size: [1, 1],
        fill: i < shaded ? "accent-fill" : "paper",
      });
    const d: PathOp[] = [];
    for (let x = 0; x <= parts; x++) d.push(["M", x, y], ["L", x, y + 1]);
    d.push(["M", 0, y], ["L", parts, y], ["M", 0, y + 1], ["L", parts, y + 1]);
    elements.push({
      type: "path",
      id: `${prefix}-edge`,
      d,
      stroke: "ink",
      width: 1.75,
    });
  };
  draw(2.2, first, "f");
  draw(0, second, "s");
  elements.push(
    {
      type: "text",
      id: "first",
      at: [parts / 2, 3.45],
      text: "First",
      font: "sans",
      size: "sm",
      align: [0, 0],
    },
    {
      type: "text",
      id: "second",
      at: [parts / 2, 1.25],
      text: "Second",
      font: "sans",
      size: "sm",
      align: [0, 0],
    },
  );
  return scene(...elements).build({
    width: 320,
    maxHeight: 180,
    title: "Two equal bars, each cut into the same number of parts, with different amounts shaded",
  });
}

function twoModels(
  meta: Pick<TemplateMetadata, "id" | "skillId">,
  seed: string,
): GeneratedProblem {
  const r = stream(`${meta.id}:two-models`, seed);
  const dens = [4, 5, 6, 8, 10, 12];
  const b = dens[r(0, dens.length - 1)]!;
  const a = r(2, b);
  const c = r(1, a - 1);
  const diff = a - c;
  const answer = fractionText(diff, b);
  const doubled = fractionText(diff, 2 * b);
  const added = fractionText(a + c, b);
  need(doubled !== answer && added !== answer, "wrong methods differ");
  const piece = count(b, "equal part");
  return baseProblem(meta, seed, "two-models", {
    prompt: "How much more is shaded in the first model than in the second?",
    response: {
      kind: "fraction",
      label: "Answer (fraction, decimal, or whole number)",
    },
    answer,
    hint: `Each model is cut into ${piece}. Count the shaded parts in the first model and in the second, then subtract. Keep ${b} as the denominator.`,
    explanation: [
      `Each bar is one whole cut into ${piece}, so both models count the same size of part.`,
      `The first bar has ${count(a, "shaded part")} and the second has ${count(c, "shaded part")}.`,
      answer === `${diff}/${b}`
        ? `${a} − ${c} = ${diff}, so the difference is ${answer}.`
        : `${a} − ${c} = ${diff}, so the difference is ${count(diff, "part")} out of ${b}, which is ${answer}.`,
    ],
    figure: { kind: "scene", scene: barPair(b, a, c) },
  });
}

/** Two shaded models, or null on the stored subtraction. */
export function likeDifferenceGap(
  meta: TemplateMetadata,
  seed: string,
): GeneratedProblem | null {
  const task = gapAxis(meta.id, seed, "source", 3, ["two-models"], [6, 1], {
    "two-models": "scenes-v1",
  });
  if (task !== "two-models") return null;
  return twoModels(meta, seed);
}
