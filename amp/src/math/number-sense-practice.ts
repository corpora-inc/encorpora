import { withClauseVariants } from "./clause-variants";
import { digitRatioGap, roundSevenGap } from "./number-gap-eight";
import { createHash } from "node:crypto";
import type {
  GeneratedProblem,
  ProblemVariant,
  SemanticFigure,
  TemplateMetadata,
} from "./contracts";
import { formatWhole } from "./comparison-practice";
import { act, lessonStep, numberLine, scene, step } from "./scene/author";
import type { Element, Scene } from "./scene/spec";
import { countContext } from "./story-kit/place-value";
import {
  chooseAxes,
  defineAxis,
  generatingVersion,
  surfaceStream,
  versionGatedAxes,
} from "./variation/axes";

/** An empty ten-frame, so 0 is a count of no objects. Legacy keeps the old draw. */
export const numeralAxes = {
  family: defineAxis("family", ["legacy", "empty-frame-zero"] as const, {
    legacy: "legacy",
    weights: [5, 1],
    silentLegacy: true,
    since: 2,
  }),
} as const;
import { generateWithAxes, omitLegacyVariant } from "./variation/legacy";

/** A window of the hundred chart as a scene: numbered squares, one left
 * empty and shaded. The empty square carries no value. */
export function hundredChartScene(
  first: number,
  rows: number,
  columns: number,
  blank: [number, number],
): Scene {
  const elements: Element[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < columns; c++) {
      const empty = r === blank[0] && c === blank[1];
      const at: [number, number] = [c, rows - 1 - r];
      elements.push({
        type: "rect",
        id: empty ? "blank" : `cell-${r}-${c}`,
        at,
        size: [1, 1],
        fill: empty ? "gold-fill" : "paper",
        stroke: empty ? "warm" : "ink",
        width: empty ? 2.5 : 1.25,
      });
      if (!empty)
        elements.push({
          type: "text",
          id: `n-${r}-${c}`,
          at: [c + 0.5, rows - 1 - r + 0.5],
          text: String(first + 10 * r + c),
          font: "sans",
          size: "lg",
          bold: true,
          align: [0, 0],
        });
    }
  return scene(...elements).build({
    title: `Part of the hundred chart: ${rows} rows of ${columns} squares from ${first}, one square empty`,
    width: 64 * columns,
  });
}
/** Only the tens are labeled, so no tick label names a landing. */
const tenLabels = (min: number, max: number) =>
  Array.from({ length: (max - min) / 10 + 1 }, (_, i) => min + 10 * i);
/** Templates whose figures are scenes: sent only to clients that draw them. */
const sceneTemplates = new Set([
  "hundred-chart-missing",
  "number-line-hops",
  "number-line-missing-hop",
]);

type Random = (low: number, high: number) => number;
const definitions = [
  [
    "count-sequence-missing",
    "Find the missing count",
    "count-to-100",
    "K–2",
    "Find a missing number when counting by ones or by tens within 100, including counts that cross a ten.",
  ],
  [
    "hundred-chart-missing",
    "Complete the hundred chart",
    "count-to-100",
    "K–2",
    "Find the number in an empty square of a window of the hundred chart.",
  ],
  [
    "numeral-for-quantity",
    "Write the number",
    "write-numerals",
    "K–2",
    "Write the numeral for 0 to 20 counters in ten-frames.",
  ],
  [
    "number-line-hops",
    "Hop on a number line",
    "number-line-arithmetic",
    "K–2",
    "Add or subtract a two-digit number as a hop of tens and a hop of ones.",
  ],
  [
    "number-line-missing-hop",
    "Find the length of a hop",
    "number-line-arithmetic",
    "K–2",
    "Find the distance between two whole numbers within 100 on a number line.",
  ],
  [
    "round-to-ten",
    "Round to the nearest ten",
    "round-whole-numbers",
    "3–5",
    "Round a whole number below 1,000 to the nearest ten.",
  ],
  [
    "round-to-hundred",
    "Round to the nearest hundred",
    "round-whole-numbers",
    "3–5",
    "Round a three-digit whole number to the nearest hundred.",
  ],
  [
    "round-large",
    "Round large numbers",
    "large-place-value",
    "3–5",
    "Round a whole number to the nearest ten, hundred, thousand, ten thousand, or hundred thousand. The usual draw is a five- or six-digit number to the hundred, thousand, or ten thousand. Another draw rounds a seven-digit number to the ten thousand or hundred thousand.",
  ],
  [
    "multiply-power-of-ten",
    "Multiply by 10, 100 or 1,000",
    "powers-of-ten",
    "3–5",
    "Multiply a whole number or a decimal by 10, 100 or 1,000, written plainly or as a power of ten.",
  ],
  [
    "divide-power-of-ten",
    "Divide by 10, 100 or 1,000",
    "powers-of-ten",
    "3–5",
    "Divide a whole number by 10, 100 or 1,000, with a whole or decimal quotient.",
  ],
  [
    "digit-value-ratio",
    "Ten times the place to its right",
    "large-place-value",
    "3–5",
    "Compare the values of the same digit in two places of a whole number or a decimal, as a factor, a true statement, or every number where one digit is worth 10 times the other.",
  ],
] as const;
export const numberSenseTemplates: readonly TemplateMetadata[] =
  definitions.map(([id, title, skillId, gradeBand, description]) => ({
    id,
    title,
    skillId,
    gradeBand,
    description,
    // digit-value-ratio 4: a statement naming the two longest places fits a
    // choice (versions 1 to 3 keep their sentence).
    version:
      id === "digit-value-ratio"
        ? 4
        : id === "round-large"
          ? 3
          : id === "number-line-hops" || id === "numeral-for-quantity"
            ? 2
            : 1,
    ...(id === "round-large" ||
    id === "digit-value-ratio" ||
    id === "number-line-hops" ||
    id === "numeral-for-quantity"
      ? { reprintsFrom: 1 }
      : {}),
    ...(id === "digit-value-ratio"
      ? {
          hasNumericVariants: true as const,
          requiredResponseCapabilities: [
            "single-choice-v1",
            "multi-select-v1",
          ] as const,
        }
      : {}),
    ...(sceneTemplates.has(id)
      ? { requiredFigureCapability: "scenes-v1" as const }
      : {}),
  }));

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

/** Exact decimal text for an integer scaled by 10^-places: (52, 2) → "0.52". */
export function decimalText(units: number, places: number): string {
  if (places <= 0) return formatWhole(units * 10 ** -places);
  const digits = String(units).padStart(places + 1, "0");
  const whole = digits.slice(0, -places),
    fraction = digits.slice(-places).replace(/0+$/, "");
  return fraction
    ? `${formatWhole(Number(whole))}.${fraction}`
    : formatWhole(Number(whole));
}
const plain = (text: string) => text.replaceAll(",", "");
const powerWord = ["1", "10", "100", "1,000"];
const superscript = ["⁰", "¹", "²", "³"];
const placeName = [
  "ones",
  "tens",
  "hundreds",
  "thousands",
  "ten thousands",
  "hundred thousands",
];
const singularPlace = [
  "one",
  "ten",
  "hundred",
  "thousand",
  "ten thousand",
  "hundred thousand",
];

/** Round half up to a multiple of `unit`. */
const roundTo = (n: number, unit: number) =>
  Math.floor((n + unit / 2) / unit) * unit;

function roundingSteps(n: number, unit: number, name: string): string[] {
  const below = Math.floor(n / unit) * unit,
    above = below + unit,
    result = roundTo(n, unit);
  const meaning = `Rounding to the nearest ${name} means finding the closest number that is a whole number of ${name}s.`;
  if (n === below)
    return [
      meaning,
      `${formatWhole(n)} is already a whole number of ${name}s, so nothing changes.`,
      `Rounded to the nearest ${name}, ${formatWhole(n)} stays ${formatWhole(n)}.`,
    ];
  const half = below + unit / 2;
  return [
    meaning,
    `${formatWhole(n)} is between ${formatWhole(below)} and ${formatWhole(above)}. Halfway between them is ${formatWhole(half)}.`,
    n === half
      ? `${formatWhole(n)} is exactly halfway. By the usual rule, a halfway number rounds up.`
      : n > half
        ? `${formatWhole(n)} is past halfway, so it is closer to ${formatWhole(above)}.`
        : `${formatWhole(n)} is before halfway, so it is closer to ${formatWhole(below)}.`,
    `${formatWhole(n)} rounds to ${formatWhole(result)}.`,
  ];
}

/** Rounding place for `round-large`. `as-drawn` is the pre-axis draw. */
export const roundLargeAxes = {
  place: defineAxis(
    "place",
    ["as-drawn", "ten", "hundred-thousand", "within-10000"] as const,
    { legacy: "as-drawn", weights: [6, 2, 2, 2], since: 2 },
  ),
  /** Wording only. `bare` is the stored sentence. */
  surface: defineAxis("surface", ["bare", "ask", "closest", "story"] as const, {
    legacy: "bare",
    weights: [2, 3, 7, 8],
    silentLegacy: true,
    since: 2,
  }),
} as const;
type RoundPlace = (typeof roundLargeAxes.place.values)[number];
type RoundSurface = (typeof roundLargeAxes.surface.values)[number];

/** Sentence frame for `digit-value-ratio`. `bare` is the stored sentence. */
export const digitRatioAxes = {
  surface: defineAxis(
    "surface",
    ["bare", "ask", "places", "look", "story"] as const,
    { legacy: "bare", weights: [1, 4, 4, 4, 6], silentLegacy: true, since: 2 },
  ),
} as const;
type RatioSurface = (typeof digitRatioAxes.surface.values)[number];

/** A multiple of `unit` is already rounded. Nudge it using the surface stream
 * so the content draw stays put. */
function offMultiple(
  templateId: string,
  seed: string,
  n: number,
  unit: number,
): number {
  if (n % unit !== 0) return n;
  const r = surfaceStream(templateId, seed);
  const offset = r(1, Math.min(9, unit - 1));
  const down = n - offset;
  if (down >= 1000 && String(down).length === String(n).length) return down;
  const up = n + offset;
  if (up <= 1_000_000 && String(up).length === String(n).length) return up;
  return down >= 1000 ? down : up;
}

function roundWording(
  templateId: string,
  seed: string,
  surface: RoundSurface,
  n: number,
  unit: number,
  name: string,
  lookPlace: string,
  /** Keep a bare multiple only for the stored as-drawn sentence and for
   * versions before 3. A named place at version 3 would otherwise mark a
   * copied prompt number correct. */
  keepBareMultiple = true,
): { n: number; prompt: string; hint: string } {
  const value =
    surface === "bare" && keepBareMultiple
      ? n
      : offMultiple(templateId, seed, n, unit);
  const shown = formatWhole(value);
  const digit = Math.floor(value / (unit / 10)) % 10;
  const bareHint = `In ${shown}, look at the ${lookPlace} digit, ${digit}: 5 or more rounds up; less rounds down.`;
  if (surface === "bare")
    return {
      n: value,
      prompt: `Round ${shown} to the nearest ${name}.`,
      hint: bareHint,
    };
  const hint =
    digit === 5
      ? `In ${shown}, the ${lookPlace} digit is 5, halfway to the next ${name}. A halfway number rounds up.`
      : `In ${shown}, look at the ${lookPlace} digit, ${digit}. A digit of 5 or more rounds up. A smaller digit rounds down.`;
  if (surface === "ask")
    return {
      n: value,
      prompt: `What is ${shown} rounded to the nearest ${name}?`,
      hint,
    };
  if (surface === "closest") {
    const story = surfaceStream(templateId, `${seed}:closest`);
    const sentence = countContext(shown, value, story, name === "ten");
    const noun =
      ["seats", "books", "people", "points", "steps", "miles", "feet"].find(
        (word) => sentence.includes(word),
      ) ?? null;
    return {
      n: value,
      prompt: noun
        ? `${sentence}. About how many ${noun}, to the nearest ${name}?`
        : `Round ${shown} to the nearest ${name}.`,
      hint,
    };
  }
  const r = surfaceStream(templateId, `${seed}:story`);
  return {
    n: value,
    prompt: `${countContext(shown, value, r, name === "ten")}. Round that number to the nearest ${name}.`,
    hint,
  };
}

export function generateNumberSenseProblemLegacy(
  templateId: string,
  seed: string,
): GeneratedProblem {
  const metaForGap = numberSenseTemplates.find((t) => t.id === templateId);
  if (metaForGap && templateId === "digit-value-ratio") {
    const gap = digitRatioGap(metaForGap, seed);
    if (gap) return gap;
  }
  if (metaForGap && templateId === "round-large") {
    const gap = roundSevenGap(metaForGap, seed);
    if (gap) return gap;
  }
  if (templateId === "round-large")
    return omitLegacyVariant(
      generateWithAxes(templateId, seed, roundLargeAxes, (values) =>
        numberSenseProblem(templateId, seed, values.place, values.surface),
      ),
    );
  if (templateId === "digit-value-ratio")
    return omitLegacyVariant(
      generateWithAxes(templateId, seed, digitRatioAxes, (values) =>
        numberSenseProblem(templateId, seed, "as-drawn", values.surface),
      ),
    );
  return numberSenseProblem(templateId, seed, "as-drawn", "bare");
}

function numberSenseProblem(
  templateId: string,
  seed: string,
  placeAxis: RoundPlace,
  surface: RoundSurface | RatioSurface = "bare",
): GeneratedProblem {
  const meta = numberSenseTemplates.find((t) => t.id === templateId);
  if (!meta) throw new Error(`Unknown number-sense template: ${templateId}`);
  if (typeof seed !== "string" || !seed.length || seed.length > 128)
    throw new Error("Seed must contain 1–128 characters");
  const r = random(templateId, seed);
  let prompt = "",
    answer = "",
    hint = "",
    explanation: string[] = [],
    figure: SemanticFigure | undefined,
    variant: ProblemVariant | undefined;
  switch (templateId) {
    case "count-sequence-missing": {
      const byTens = r(0, 1) === 1,
        gap = r(1, 3);
      let values: number[];
      if (byTens) {
        const first = 10 * r(1, 7);
        values = [0, 1, 2, 3].map((i) => first + 10 * i);
      } else {
        // Usually cross a ten: 68, 69, □, 71.
        const ten = 10 * r(1, 9),
          first = r(0, 2) ? ten - r(1, 3) : r(1, 96);
        values = [0, 1, 2, 3].map((i) => first + i);
      }
      const missing = values[gap]!;
      prompt = `Count by ${byTens ? "tens" : "ones"}: ${values.map((v, i) => (i === gap ? "□" : v)).join(", ")}. What number is missing?`;
      answer = String(missing);
      const before = values[gap - 1]!;
      hint = byTens
        ? `Counting by tens adds one ten each time. Start from ${before} and count one ten more.`
        : `Each count is one more. Start from ${before}${before % 10 === 9 ? ": after a 9 in the ones place, the next ten begins" : " and count one more"}.`;
      explanation = [
        `Counting by ${byTens ? "tens" : "ones"} means each number is ${byTens ? "10" : "1"} more than the one before.`,
        `So the missing number is ${byTens ? "10" : "1"} more than the number before it: ${values[gap - 1]} + ${byTens ? 10 : 1} = ${missing}.`,
        ...(gap < 3
          ? [
              `Check with the next number: ${missing} + ${byTens ? 10 : 1} = ${values[gap + 1]}.`,
            ]
          : []),
        `The missing number is ${missing}.`,
      ];
      break;
    }
    case "hundred-chart-missing": {
      const rows = r(2, 3),
        columns = r(3, 5),
        column = r(0, 10 - columns),
        row = r(0, 10 - rows);
      const first = row * 10 + column + 1;
      const blank: [number, number] = [r(0, rows - 1), r(0, columns - 1)];
      // Avoid the top-left square, which has no square above or to its left
      // in some windows; any other blank has a neighbor to reason from.
      if (blank[0] === 0 && blank[1] === 0) blank[1] = 1;
      figure = {
        kind: "scene",
        scene: hundredChartScene(first, rows, columns, blank),
      };
      const value = first + blank[0] * 10 + blank[1];
      prompt =
        "This is part of the hundred chart. What number belongs in the empty square?";
      answer = String(value);
      const left = blank[1] > 0,
        neighbor = left ? value - 1 : value - 10;
      hint = left
        ? `The square to its left is ${neighbor}. Moving right on the chart adds 1.`
        : `The square above it is ${neighbor}. Moving down a row adds 10, because each row holds ten numbers.`;
      explanation = left
        ? [
            `In the hundred chart, each step to the right is 1 more, and each step down is 10 more.`,
            `The square to the left of the empty one is ${neighbor}, so the empty square is 1 more: ${neighbor} + 1 = ${value}.`,
            ...(blank[0] > 0
              ? [`Check from above: ${value - 10} + 10 = ${value}.`]
              : []),
            `${value} belongs in the empty square.`,
          ]
        : [
            `In the hundred chart, each step to the right is 1 more, and each step down is 10 more.`,
            `The square above the empty one is ${neighbor}, so the empty square is 10 more: ${neighbor} + 10 = ${value}.`,
            `${value} belongs in the empty square.`,
          ];
      break;
    }
    case "numeral-for-quantity": {
      const family = chooseAxes(templateId, seed, numeralAxes).family;
      if (family === "empty-frame-zero") {
        figure = { kind: "ten-frame", first: 0, second: 0, capacity: 10 };
        prompt = "How many counters are in the frame? Write the number.";
        answer = "0";
        hint =
          "Count the counters you see, not the empty squares. An empty place is not a counter.";
        explanation = [
          "Count the counters, not the squares.",
          "There are none. None is zero.",
          "Write 0. The word for 0 is zero.",
          "10 would count the cells. 5 would count one row of cells. 1 would count the frame.",
        ];
        variant = {
          id: "empty-frame-zero",
          axes: { family: "empty-frame-zero" },
        };
        break;
      }
      const n = r(0, 4) === 0 ? [0, 10, 20][r(0, 2)]! : r(1, 20);
      figure = {
        kind: "ten-frame",
        first: n,
        second: 0,
        capacity: n > 10 ? 20 : 10,
      };
      prompt = "How many counters are in the frames? Write the number.";
      answer = String(n);
      hint =
        n > 10
          ? "A full ten-frame holds 10. Count on from 10 for counters in the second frame."
          : "Each row of a ten-frame holds 5. Count on from 5 for the bottom row.";
      explanation =
        n === 0
          ? [
              "Every place in the frame is empty.",
              "The number for none at all is 0, so write 0.",
            ]
          : n <= 10
            ? [
                `A ten-frame has 2 rows of 5 places, so you can count by rows.`,
                `The top row holds ${Math.min(n, 5)}${n > 5 ? `, and the bottom row holds ${n - 5}` : ""}.`,
                n === 10
                  ? `Both rows are full, so the frame holds 10.`
                  : n > 5
                    ? `5 + ${n - 5} = ${n}.`
                    : `There ${n === 1 ? "is 1 counter" : `are ${n} counters`}.`,
                `Write ${n}.`,
              ]
            : [
                "A full ten-frame holds 10, so the first frame is 10.",
                `The second frame has ${n - 10}. Count on from 10: 10 + ${n - 10} = ${n}.`,
                `${n} is 1 ten and ${n - 10 === 1 ? "1 one" : `${n - 10} ones`}${n === 20 ? ", which makes 2 tens" : ""}. Write ${n}.`,
              ];
      break;
    }
    case "number-line-hops": {
      const add = r(0, 1) === 1,
        tens = 10 * r(1, 3),
        ones = r(1, 9),
        jump = tens + ones;
      const start = add ? r(10, 99 - jump) : r(jump + 1, 98);
      const middle = add ? start + tens : start - tens,
        end = add ? middle + ones : middle - ones;
      const low = Math.min(start, end),
        high = Math.max(start, end);
      let min = Math.floor(low / 10) * 10,
        max = Math.ceil(high / 10) * 10;
      if (max === high && max < 100) max += 10;
      if (min === low && min > 0) min -= 10;
      const sign = add ? 1 : -1;
      figure = {
        kind: "scene",
        scene: numberLine({ min, max, labels: tenLabels(min, max) })
          .id("line")
          .mark(start, { color: "warm" })
          .hop(start, sign * tens, { landing: "none" })
          .then(sign * ones, { landing: "derived" })
          .scene({
            title: `Hops from ${start} on a number line`,
            steps: [
              step(
                `Start at ${start}. Each small tick is one; each long tick is a ten.`,
                act.highlight("line.mark.0"),
              ),
              step(
                `Hop ${add ? "forward" : "back"} ${tens}: ${["one ten", "two tens", "three tens"][tens / 10 - 1]} at once, to ${middle}.`,
                act.trace("line.hop.0"),
              ),
              step(
                `Then ${add ? "forward" : "back"} ${ones} by ones.`,
                act.trace("line.hop.1"),
              ),
              lessonStep(
                `${start} ${add ? "+" : "−"} ${jump} = {line.hop.1.landing}`,
                act.highlight("line.hop.1.landing"),
              ),
            ],
          }),
      };
      prompt = `Start at ${start}. Hop ${add ? "forward" : "back"} ${tens}, then ${add ? "forward" : "back"} ${ones}. Where do you land?`;
      answer = String(end);
      hint = `A hop of ${tens} moves ${tens / 10} ${tens === 10 ? "ten" : "tens"} ${add ? "right" : "left"}; then count ${ones} ${add ? "right" : "left"} by ones.`;
      explanation = [
        `Hopping ${add ? "forward adds" : "back subtracts"}. Do the hops in order.`,
        `The tens hop first: ${start} ${add ? "+" : "−"} ${tens} = ${middle}. Only the tens digit changes.`,
        `Then the ones hop: ${middle} ${add ? "+" : "−"} ${ones} = ${end}.`,
        `Together the hops ${add ? "add" : "take away"} ${jump}: ${start} ${add ? "+" : "−"} ${jump} = ${end}. You land on ${end}.`,
      ];
      break;
    }
    case "number-line-missing-hop": {
      const from = r(10, 80),
        length = r(12, Math.min(40, 95 - from)),
        forward = r(0, 1) === 1;
      const [a, b] = forward ? [from, from + length] : [from + length, from];
      figure = {
        kind: "scene",
        scene: numberLine({
          min: Math.floor(Math.min(a, b) / 10) * 10,
          max: Math.ceil((Math.max(a, b) + 1) / 10) * 10,
          labels: tenLabels(
            Math.floor(Math.min(a, b) / 10) * 10,
            Math.ceil((Math.max(a, b) + 1) / 10) * 10,
          ),
        })
          .id("line")
          .mark(a, { color: "warm" })
          .mark(b, { color: "warm" })
          .hop(a, b - a, { label: "?", landing: "none" })
          .scene({
            title: `A hop from ${a} to ${b} on a number line`,
            steps: [
              step(
                `The hop joins ${a} and ${b}. Its length is the distance between them.`,
                act.highlight("line.hop.0"),
              ),
              step(
                `Count up from the smaller end, ${Math.min(a, b)}: first to the next ten, then by tens, then by ones.`,
                act.highlight(a < b ? "line.mark.0" : "line.mark.1"),
              ),
            ],
          }),
      };
      prompt = `A hop goes from ${a} to ${b}. How long is the hop?`;
      answer = String(length);
      const low = Math.min(a, b),
        high = Math.max(a, b),
        nextTen = Math.ceil(low / 10) * 10,
        lastTen = Math.floor(high / 10) * 10;
      hint = `Count up from ${low} to ${high}: first to the next ten, then by tens, then by ones. Add the jumps.`;
      const pieces = [
        [low, nextTen],
        [nextTen, lastTen],
        [lastTen, high],
      ].filter(([x, y]) => y! > x!);
      explanation =
        pieces.length > 1
          ? [
              `Count up from the smaller number in friendly jumps, to tens and then by tens.`,
              `${pieces.map(([x, y]) => `from ${x} to ${y} is ${y! - x!}`).join("; ")}.`.replace(
                /^f/,
                "F",
              ),
              `The hop is all of those small jumps together: ${pieces.map(([x, y]) => y! - x!).join(" + ")} = ${length}.`,
              `Check: ${high} − ${low} = ${length}. The hop is ${length} long.`,
            ]
          : [
              `The length of a hop is the distance between where it starts and where it ends.`,
              `${high} − ${low} = ${length}, so the hop is ${length} long.`,
            ];
      break;
    }
    case "round-to-ten": {
      const kind = r(0, 9);
      let n: number;
      if (kind < 2)
        n = 10 * r(1, 99) + 5; // halfway
      else if (kind < 4)
        n = 100 * r(0, 9) + 90 + r(5, 9); // across a hundred
      else if (kind === 4)
        n = 10 * r(2, 99); // already a ten
      else n = r(11, 999);
      prompt = `Round ${n} to the nearest ten.`;
      answer = String(roundTo(n, 10));
      hint = `Look at the ones digit of ${n}, ${n % 10}: 5 or more rounds up to the next ten; less keeps the ten it is in.`;
      explanation = roundingSteps(n, 10, "ten");
      break;
    }
    case "round-to-hundred": {
      const kind = r(0, 9);
      let n: number;
      if (kind < 2)
        n = 100 * r(1, 9) + 50; // halfway
      else if (kind < 4)
        n = 100 * r(1, 9) + 40 + r(5, 9); // 449 stays 400
      else if (kind < 6)
        n = 900 + r(50, 99); // across a thousand
      else if (kind === 6) n = 100 * r(1, 9);
      else n = r(101, 999);
      prompt = `Round ${n} to the nearest hundred.`;
      answer = String(roundTo(n, 100));
      hint = `Look only at the tens digit of ${n}, ${Math.floor(n / 10) % 10}: 5 or more rounds up to the next hundred; less keeps the hundred it is in.`;
      explanation = roundingSteps(n, 100, "hundred");
      break;
    }
    case "round-large": {
      // These three draws stay in this order so the legacy place reproduces
      // the pre-axis problem. A later place only changes which of them is used.
      const drawnPlace = r(2, 4),
        kind = r(0, 5),
        drawnLength = r(5, 6);
      if (placeAxis === "within-10000") {
        const place = r(1, 3),
          unit = 10 ** place;
        const n =
          kind === 0
            ? r(1, 9) * 1000 + unit / 2
            : kind === 1
              ? 10_000
              : kind === 2
                ? r(1, 9) * 1000 + 9 * (unit / 10) + r(unit / 2, unit - 1)
                : r(1000, 9999);
        const bounded = Math.min(10_000, Math.max(1000, n));
        const name = singularPlace[place]!;
        const worded = roundWording(
          templateId,
          seed,
          surface as RoundSurface,
          bounded,
          unit,
          name,
          placeName[place - 1]!,
          (generatingVersion() ?? 3) < 3,
        );
        prompt = worded.prompt;
        answer = String(roundTo(worded.n, unit));
        hint = worded.hint;
        explanation = roundingSteps(worded.n, unit, name);
        break;
      }
      const place =
          placeAxis === "ten"
            ? 1
            : placeAxis === "hundred-thousand"
              ? 5
              : drawnPlace,
        unit = 10 ** place,
        length = place === 5 ? 6 : drawnLength,
        lowest = 10 ** (length - 1),
        highest = 10 ** length - 1;
      const top =
        r(Math.ceil(lowest / unit), Math.floor((highest - unit + 1) / unit)) *
        unit;
      let n: number;
      if (kind === 0)
        n = top + unit / 2; // exactly halfway
      else if (kind === 1)
        n = top + unit / 2 - 1; // 46,499 stays 46,000
      else if (kind === 2)
        // A 9 that rounds up carries: 49,700 → 50,000.
        n =
          Math.floor(top / (10 * unit)) * 10 * unit +
          9 * unit +
          r(unit / 2, unit - 1);
      else n = top + r(0, unit - 1);
      const name = singularPlace[place]!;
      const worded = roundWording(
        templateId,
        seed,
        surface as RoundSurface,
        n,
        unit,
        name,
        placeName[place - 1]!,
        placeAxis === "as-drawn" || (generatingVersion() ?? 3) < 3,
      );
      prompt = worded.prompt;
      answer = String(roundTo(worded.n, unit));
      hint = worded.hint;
      explanation = roundingSteps(worded.n, unit, name);
      break;
    }
    case "multiply-power-of-ten": {
      const k = r(1, 3),
        decimal = r(0, 2) === 0,
        places = decimal ? r(1, 2) : 0;
      const units = !decimal
        ? r(2, 99) * (r(0, 3) ? 1 : 10)
        : places === 1
          ? 10 * r(1, 9) + r(1, 9)
          : 100 * r(0, 9) + 10 * r(0, 9) + r(1, 9);
      const value = decimalText(units, places);
      const exponent = r(0, 2) === 0;
      prompt = `What is ${value} × ${exponent ? `10${superscript[k]}` : powerWord[k]}?`;
      const result = decimalText(units, places - k);
      answer = plain(result);
      hint = `Multiplying ${value} by ${powerWord[k]} makes each digit worth ${powerWord[k]} times as much: every digit moves ${k} ${k === 1 ? "place" : "places"} left.`;
      explanation = [
        ...(exponent
          ? [
              k === 1
                ? `10${superscript[k]} is just 10, a single 10.`
                : `The small ${k} means multiply ${k} copies of 10: 10${superscript[k]} = ${Array(k).fill("10").join(" × ")} = ${powerWord[k]}.`,
            ]
          : []),
        `Multiplying by 10 makes each digit worth 10 times as much, so every digit moves one place left.`,
        `Multiplying by ${powerWord[k]} is multiplying by 10 ${k === 1 ? "once" : `${k} times`}, so each digit moves ${k} ${k === 1 ? "place" : "places"} left.`,
        `So ${value} × ${powerWord[k]} = ${result}.`,
      ];
      break;
    }
    case "divide-power-of-ten": {
      const k = r(1, 3),
        trailing = r(0, k),
        size = r(0, 2);
      let core = size === 0 ? r(2, 9) : size === 1 ? r(11, 99) : r(101, 999);
      if (core % 10 === 0) core += 1;
      const units = core * 10 ** trailing;
      const value = formatWhole(units),
        exponent = r(0, 3) === 0;
      prompt = `What is ${value} ÷ ${exponent ? `10${superscript[k]}` : powerWord[k]}?`;
      const result = decimalText(units, k);
      answer = plain(result);
      hint = `Dividing ${value} by ${powerWord[k]} makes each digit worth one ${powerWord[k] === "10" ? "tenth" : powerWord[k] === "100" ? "hundredth" : "thousandth"} as much: every digit moves ${k} ${k === 1 ? "place" : "places"} right.`;
      explanation = [
        ...(exponent
          ? [
              k === 1
                ? `10${superscript[k]} is just 10, a single 10.`
                : `The small ${k} means multiply ${k} copies of 10: 10${superscript[k]} = ${Array(k).fill("10").join(" × ")} = ${powerWord[k]}.`,
            ]
          : []),
        `Dividing by 10 makes each digit worth one tenth as much, so every digit moves one place right.`,
        `Dividing by ${powerWord[k]} is dividing by 10 ${k === 1 ? "once" : `${k} times`}, so each digit moves ${k} ${k === 1 ? "place" : "places"} right.`,
        `So ${value} ÷ ${powerWord[k]} = ${result}.`,
      ];
      break;
    }
    case "digit-value-ratio": {
      const length = r(4, 6),
        high = r(1, length - 1),
        low = r(Math.max(0, high - 3), high - 1),
        digit = r(1, 9);
      const digits: number[] = [];
      for (let p = length - 1; p >= 0; p--) {
        if (p === high || p === low) digits.push(digit);
        else {
          let d = r(p === length - 1 ? 1 : 0, 8);
          if (d >= digit) d++;
          digits.push(d);
        }
      }
      const n = Number(digits.join(""));
      const shown = formatWhole(n);
      const ratio = 10 ** (high - low);
      const frame = surface as RatioSurface;
      const steps = Array(high - low)
        .fill("10")
        .join(" × ");
      if (frame === "bare")
        prompt = `In ${shown}, the first ${digit} is worth how many times as much as the second ${digit}?`;
      else if (frame === "ask")
        prompt = `Compare the two digits that are ${digit} in ${shown}. How many times as much is the first ${digit} worth?`;
      else if (frame === "places")
        prompt = `In ${shown}, the ${digit} in the ${placeName[high]} place is worth how many times as much as the ${digit} in the ${placeName[low]} place?`;
      else if (frame === "look")
        prompt = `Look at ${shown}. The first ${digit} is worth how many times the second ${digit}?`;
      else {
        const r = surfaceStream(templateId, `${seed}:story`);
        const ctx = countContext(shown, n, r);
        const endings = [
          `The first ${digit} is worth how many times as much as the second ${digit}?`,
          `How many times as much is the first ${digit} worth, compared with the second?`,
          `Compare the two digits that are ${digit}. How many times as much is the left-hand ${digit} worth?`,
        ];
        prompt = `${ctx}. ${endings[r(0, endings.length - 1)]}`;
      }
      answer = String(ratio);
      hint =
        frame === "bare"
          ? `Name the place of each ${digit} in ${shown}. Each place is worth ten times the place to its right.`
          : `Name the place of each ${digit} in ${shown}. Count the places from the right-hand ${digit} to the left-hand ${digit}. Each place to the left is worth ten times the place to its right.`;
      explanation = [
        `The first ${digit} is in the ${placeName[high]} place: ${formatWhole(digit * 10 ** high)}. The second is in the ${placeName[low]} place: ${formatWhole(digit * 10 ** low)}.`,
        high - low === 1
          ? "The places are next to each other, so the first is worth 10 times as much."
          : frame === "bare"
            ? `The places are ${high - low} apart, and each place is worth 10 times the one to its right. So the first is worth ${steps} = ${formatWhole(ratio)} times as much.`
            : `From the ${placeName[low]} place to the ${placeName[high]} place is ${high - low} steps. Each step to the left multiplies by 10, so ${steps} = ${formatWhole(ratio)}.`,
        `Check: ${formatWhole(digit * 10 ** low)} × ${formatWhole(ratio)} = ${formatWhole(digit * 10 ** high)}. The first ${digit} is worth ${formatWhole(ratio)} times as much as the second.`,
      ];
      break;
    }
  }
  return {
    public: {
      id: createHash("sha256")
        .update(JSON.stringify([templateId, 1, seed]))
        .digest("hex"),
      templateId,
      templateVersion:
        templateId === "numeral-for-quantity" &&
        !versionGatedAxes().some((axis) => axis.id === "family")
          ? 2
          : 1,
      seed,
      prompt,
      skillId:
        templateId === "digit-value-ratio" && (generatingVersion() ?? 3) < 2
          ? "powers-of-ten"
          : meta.skillId,
      response: { kind: "number", label: "Answer" },
      ...(figure ? { figure } : {}),
    },
    answer,
    hint,
    explanation,
    ...(variant ? { variant } : {}),
  };
}

export const generateNumberSenseProblem = withClauseVariants(
  numberSenseTemplates,
  generateNumberSenseProblemLegacy,
);
