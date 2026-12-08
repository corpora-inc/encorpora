import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { count, isAre } from "./agreement";
import { formatWhole } from "./comparison-practice";
import { random as stream, shuffle, type Random } from "./distribution-practice";
import { scene } from "./scene/author";
import type { Element, PathOp } from "./scene/spec";
import { serializeSelection } from "./selection-response";
import { chooseAxes, defineAxis } from "./variation/axes";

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
): string {
  const axis = defineAxis(axisId, ["legacy", ...values], {
    legacy: "legacy",
    silentLegacy: true,
    since,
    weights,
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

type Factor = { num: number; den: number };

const factorTex = (f: Factor) =>
  f.den === 1 ? `$${f.num}$` : `$\\frac{${f.num}}{${f.den}}$`;

const factorValue = (f: Factor) => f.num / f.den;

function factorWords(f: Factor): string {
  if (f.den === 1 && f.num === 1) return "the same value, because the digit is the same";
  if (f.den === 1) return `counted ${f.num === 100 ? "two places" : "one place"} instead of the places that are there`;
  if (f.num === 1 && f.den === 10) return "reversed the ratio, as if the right-hand digit were worth more";
  return "reversed the ratio and counted an extra place";
}

type RatioCase = {
  /** Larger-place token, then smaller-place token, as printed. */
  left: string;
  right: string;
  /** Sentence naming the two digits, ending before the choices. */
  lead: string;
  digit: number;
  gap: 1 | 2;
  /** Hint names the places without the factor. */
  places: string;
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
    const shown = texWhole(Number(digits.join("")));
    const leftPlace = WHOLE_PLACES[high]!;
    const rightPlace = WHOLE_PLACES[low]!;
    return {
      left: `the ${leftPlace} place`,
      right: `the ${rightPlace} place`,
      lead: `In ${shown}, compare the $${digit}$ in the ${leftPlace} place with the $${digit}$ in the ${rightPlace} place. Which statement is true?`,
      digit,
      gap,
      places: `In ${shown}, the $${digit}$ in the ${leftPlace} place is ${high - low === 1 ? "one place" : "two places"} to the left of the $${digit}$ in the ${rightPlace} place.`,
    };
  }
  // Two separate decimals, or one number with the digit in the ones and tenths.
  const form = r(0, 3);
  if (form === 3 || (form !== 2 && gap === 1 && r(0, 2) === 0)) {
    const shown = `$${digit}.${digit}$`;
    return {
      left: "the ones place",
      right: "the tenths place",
      lead: `In ${shown}, compare the $${digit}$ in the ones place with the $${digit}$ in the tenths place. Which statement is true?`,
      digit,
      gap: 1,
      places: `In ${shown}, one $${digit}$ is in the ones place and the other is in the tenths place, one place to the right.`,
    };
  }
  const rightPlaces = gap === 2 ? 3 : form === 0 ? 2 : 3;
  const leftPlaces = rightPlaces - gap;
  const leftTok = `$${decimalToken(digit, leftPlaces)}$`;
  const rightTok = `$${decimalToken(digit, rightPlaces)}$`;
  const leftName = DECIMAL_PLACES[leftPlaces]!;
  const rightName = DECIMAL_PLACES[rightPlaces]!;
  return {
    left: leftTok,
    right: rightTok,
    lead: `Compare the $${digit}$ in ${leftTok} with the $${digit}$ in ${rightTok}. Which statement is true?`,
    digit,
    gap,
    places: `The $${digit}$ in ${leftTok} is in the ${leftName} place. The $${digit}$ in ${rightTok} is in the ${rightName} place, ${gap === 1 ? "one place" : "two places"} to the right.`,
  };
}

function statementOf(digit: number, left: string, right: string, factor: Factor): string {
  const leftBit = left.startsWith("the ") ? left : left;
  const rightBit = right.startsWith("the ") ? right : right;
  return `The value of the $${digit}$ in ${leftBit} is ${factorTex(factor)} times the value of the $${digit}$ in ${rightBit}.`;
}

function ratioFactors(gap: 1 | 2): { correct: Factor; wrong: Factor[] } {
  if (gap === 1)
    return {
      correct: { num: 10, den: 1 },
      wrong: [
        { num: 100, den: 1 },
        { num: 1, den: 10 },
        { num: 1, den: 1 },
      ],
    };
  return {
    correct: { num: 100, den: 1 },
    wrong: [
      { num: 10, den: 1 },
      { num: 1, den: 100 },
      { num: 1, den: 1 },
    ],
  };
}

function placeRatioStatement(
  meta: Pick<TemplateMetadata, "id" | "skillId">,
  seed: string,
): GeneratedProblem {
  const r = stream(`${meta.id}:ratio:statement`, seed);
  let item = ratioCase(r);
  // The ones-and-tenths form is only a one-place gap. Rebuild if the draw disagreed.
  if (item.left === "the ones place") item = { ...item, gap: 1 };
  const { correct, wrong } = ratioFactors(item.gap);
  const choices = [correct, ...wrong].map((factor) => ({
    factor,
    label: statementOf(item.digit, item.left, item.right, factor),
  }));
  need(new Set(choices.map((c) => c.label)).size === 4, "four statements");
  const order = shuffle(r, choices);
  let answer = "";
  const choiceFeedback: Record<string, string> = {};
  const options = order.map((choice, i) => {
    const id = `option-${"abcd"[i]}`;
    if (factorValue(choice.factor) === 10 ** item.gap) answer = id;
    else
      choiceFeedback[id] =
        `That says the left-hand $${item.digit}$ is ${factorTex(choice.factor)} times the right-hand one. ${factorWords(choice.factor)[0]!.toUpperCase()}${factorWords(choice.factor).slice(1)}.`;
    return { id, label: choice.label };
  });
  need(answer !== "", "one true statement");
  const times = 10 ** item.gap;
  const steps = item.gap === 1 ? "10" : "10 × 10 = 100";
  return baseProblem(meta, seed, "statement", {
    prompt: item.lead,
    response: { kind: "choice", label: "Choose one statement", options },
    answer,
    hint: `${item.places} Each place to the left is worth 10 times the place to its right.`,
    explanation: [
      item.places,
      item.gap === 1
        ? `The places are next to each other, so the left-hand $${item.digit}$ is worth 10 times the right-hand $${item.digit}$.`
        : `The places are ${item.gap} apart. Each step to the left multiplies by 10, so ${steps}.`,
      `The true statement says the left-hand digit is worth ${formatWhole(times)} times the right-hand digit.`,
    ],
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

export type DigitClue = {
  low: number;
  high: number;
  place: "ones" | "tens";
  digit: number;
  options: { n: number; kind: "match" | "above" | "below" | "inside" }[];
};

/** A five-digit window 50 to 100 wide plus a ones or tens digit. */
export function digitClue(r: Random): DigitClue {
  for (let guard = 0; guard < 40; guard++) {
    const place = r(0, 1) === 0 ? "ones" : "tens";
    const unit = place === "ones" ? 1 : 10;
    const digit = r(0, 9);
    const wrongDigit = (digit + r(1, 9)) % 10;
    const low = r(120, 980) * 100 + r(0, 40);
    const gap = r(50, 100);
    const high = low + gap;
    if (high > 99_900) continue;
    const between: number[] = [];
    for (let n = low + 1; n < high; n++) between.push(n);
    const rights = between.filter((n) => Math.floor(n / unit) % 10 === digit);
    const wrongs = between.filter(
      (n) => Math.floor(n / unit) % 10 === wrongDigit,
    );
    if (rights.length === 0 || wrongs.length === 0) continue;
    const wantWrongBelow = r(0, 1) === 0;
    let match = rights[0]!;
    let inside = wrongs[0]!;
    let found = false;
    for (const c of rights) {
      for (const w of wrongs) {
        if ((w < c) === wantWrongBelow) {
          match = c;
          inside = w;
          found = true;
          break;
        }
      }
      if (found) break;
    }
    const groupsOf = (n: number) => formatWhole(n).split(",");
    const twoGroups = (a: number, b: number) => {
      const left = groupsOf(a);
      const right = groupsOf(b);
      return (
        left.length === right.length &&
        left.filter((group, i) => group !== right[i]).length >= 2
      );
    };
    const withDigit = (n: number, wanted: number) => {
      const current = Math.floor(n / unit) % 10;
      return n + (wanted - current) * unit;
    };
    let above = 0;
    const head = Math.floor(match / 1000);
    for (let h = head + 1; h <= 99 && !above; h++) {
      for (let tail = 0; tail < 1000; tail += Math.max(unit, 1)) {
        const n = withDigit(h * 1000 + (tail % 1000), digit);
        if (
          n > high &&
          n <= 99_999 &&
          Math.floor(n / unit) % 10 === digit &&
          twoGroups(n, match)
        ) {
          above = n;
          break;
        }
      }
    }
    let below = 0;
    for (let h = head - 1; h >= 10 && !below; h--) {
      for (let tail = 0; tail < 1000; tail += Math.max(unit, 1)) {
        const n = withDigit(h * 1000 + (tail % 1000), wrongDigit);
        if (
          n < low &&
          n >= 10_000 &&
          Math.floor(n / unit) % 10 === wrongDigit &&
          twoGroups(n, match)
        ) {
          below = n;
          break;
        }
      }
    }
    if (!(above > high && below < low && below >= 10_000)) continue;
    const options = [
      { n: match, kind: "match" as const },
      { n: above, kind: "above" as const },
      { n: below, kind: "below" as const },
      { n: inside, kind: "inside" as const },
    ];
    if (new Set(options.map((o) => o.n)).size !== 4) continue;
    const fits = options.filter(
      (o) => o.n > low && o.n < high && Math.floor(o.n / unit) % 10 === digit,
    );
    if (fits.length === 1 && fits[0]!.kind === "match")
      return { low, high, place, digit, options };
  }
  throw new Error("Need three retries");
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
    const doubled = sumTex(counts, [total * 2, total * 2, total * 2]);
    const quadrupled = sumTex(counts, [total * 4, total * 4, total * 4]);
    const byRows = sumTex(counts, [grid.rows, grid.rows, grid.rows]);
    const smaller = [
      {
        label: added,
        feedback: `The third denominator is ${total * 3}, three copies of ${total} added together. Each group is out of the same ${total} squares.`,
      },
      {
        label: doubled,
        feedback: `That doubles every denominator. The grid has ${total} squares, not ${total * 2}.`,
      },
      {
        label: quadrupled,
        feedback: `That uses ${total * 4} as the denominator. The grid has ${total} squares.`,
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
    const wrong = [
      ...smaller.slice(0, belowCount),
      ...larger.slice(0, 3 - belowCount),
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
  const cards = shuffle(r, [
    { label: true3, holds: true },
    { label: two, holds: true },
    { label: row, holds: false },
    { label: part, holds: false },
    { label: added, holds: false },
  ]);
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
  const task = gapAxis(meta.id, seed, "groups", 3, ["three-groups"], [8, 1]);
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
  const task = gapAxis(meta.id, seed, "source", 3, ["two-models"], [6, 1]);
  if (task !== "two-models") return null;
  return twoModels(meta, seed);
}
