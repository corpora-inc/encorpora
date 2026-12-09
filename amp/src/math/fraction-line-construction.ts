import { pick, type ClauseSurface } from "./clause-kit";
import { shuffle } from "./distribution-practice";
import type { Random } from "./variation/axes";
import type { Element, NumberLine, Scene } from "./scene/spec";
import { tileFraction } from "./fraction-rectangle-tiles";

export type ConstructionModel = { a: number; b: number };
const frac = (n: number, d: number) => `\\frac{${n}}{${d}}`;
const baseLine = (max: number, point?: number): NumberLine => ({
  type: "numberLine",
  min: 0,
  max,
  step: 1,
  labels: max === 1 ? [0, 1] : [0, 1, 2],
  ...(point === undefined ? {} : { marks: [{ at: point, label: "P" }] }),
});
const picture = (elements: Element[]): Scene => ({
  v: 1,
  width: 280,
  maxHeight: 150,
  elements,
});
// Equal primitive bounds keep unit scales identical even for unequal partitions.
// numberLine caps an unpartitioned unit's scale at 120 pixels.
const partition = (cuts: number[], point?: number): Scene =>
  picture([
    {
      type: "segment",
      from: [-0.07, 0],
      to: [1.07, 0],
      arrow: "both",
      stroke: "axis",
    },
    ...[0, ...cuts, 1].map((x): Element => ({
      type: "tick",
      at: [x, 0],
      dir: [0, 1],
      length: x === 0 || x === 1 ? 14 : 8,
      stroke: "axis",
    })),
    ...[0, 1].map((x): Element => ({
      type: "text",
      at: [x, 0],
      offset: [0, 24],
      text: String(x),
    })),
    ...(point === undefined
      ? []
      : [
          {
            type: "point" as const,
            at: [point, 0] as [number, number],
            color: "ink" as const,
          },
          {
            type: "text" as const,
            at: [point, 0] as [number, number],
            offset: [0, -24] as [number, number],
            text: "P",
            font: "math" as const,
          },
        ]),
  ]);
const equalCuts = (b: number) =>
  Array.from({ length: b - 1 }, (_, i) => (i + 1) / b);
const hops = (
  count: number,
  b: number,
  start = 0,
): NonNullable<NumberLine["hops"]> =>
  Array.from({ length: count }, (_, i) => ({
    from: start + i / b,
    by: 1 / b,
    label: false,
    landing: "none",
  }));

export function fractionLineConstruction(
  r: Random,
  task: string,
  fixed?: ConstructionModel,
): ClauseSurface {
  const b = fixed?.b ?? pick(r, [2, 3, 4, 6, 8]);
  const band = r(0, 3);
  const unit = task === "unit-partition-choice";
  const a = unit
    ? 1
    : (fixed?.a ??
      (band < 2
        ? r(b + 1, Math.min(2 * b, 12))
        : band === 2 || b === 2
          ? b
          : r(2, b - 1)));
  let scenes: Scene[], reasons: string[], descriptions: string[];
  if (unit) {
    const unequal = Array.from(
      { length: b - 1 },
      (_, i) => 1 / (2 * b) + (i * (1 - 1 / (2 * b))) / (b - 1),
    );
    scenes = [
      partition(equalCuts(b), 1 / b),
      partition(equalCuts(b - 1), Math.min(2, b - 1) / (b - 1)),
      partition(unequal, unequal[0]),
      partition(equalCuts(2 * b), 1 / (2 * b)),
    ];
    reasons = [
      "",
      "Count intervals, not tick marks. The two end marks enclose the spaces between them.",
      "The spaces must have equal lengths. Here the first space is shorter than the others.",
      "The whole is from 0 to 1. Subdividing each half as if it were a whole makes pieces too small.",
    ];
    descriptions = [
      `Line from 0 to 1 with ${b} equal spaces. P is at the end of the first space.`,
      b === 2
        ? "Line from 0 to 1 with one space and no cuts. P is at the end of that space."
        : `Line from 0 to 1 with ${b - 1} equal spaces. P is at the end of space 2.`,
      `Line from 0 to 1 with ${b} spaces. The first is 1/${2 * b} long; the others share the remaining length equally. P ends the first space.`,
      `Line from 0 to 1 with ${2 * b} equal spaces. P is at the end of the first space.`,
    ];
  } else {
    const max = a > b ? 2 : 1;
    const unequal = hops(a, b).map((h, i) => ({
      ...h,
      from: i === 0 ? 0 : (i - 0.5) / b,
      by: i === 0 ? 0.5 / b : 1 / b,
    }));
    const lastCount = a > b ? a - b : a - 1;
    const lastStart = a > b ? 0 : 1 / b;
    scenes = [
      picture([{ ...baseLine(max, a / b), denominator: b, hops: hops(a, b) }]),
      picture([
        { ...baseLine(max, (a - 1) / b), denominator: b, hops: hops(a - 1, b) },
      ]),
      picture([
        { ...baseLine(max, (a - 0.5) / b), denominator: b, hops: unequal },
      ]),
      picture([
        {
          ...baseLine(max, lastStart + lastCount / b),
          denominator: b,
          hops: hops(lastCount, b, lastStart),
        },
      ]),
    ];
    reasons = [
      "",
      "The starting mark is not a jump. Count the arcs from 0, including the first jump.",
      "Every jump must have the given length. The shorter first jump changes the endpoint.",
      a > b
        ? "Do not restart the count after one whole. Keep every jump from 0."
        : "Start at 0. Reaching the right endpoint from a different starting point uses the wrong number of jumps.",
    ];
    descriptions = [
      `Line from 0 to ${max}. Starting at 0, ${a} jumps each have length 1/${b}. P marks the last landing.`,
      `Line from 0 to ${max}. Starting at 0, ${a - 1} ${a === 2 ? "jump has" : "jumps each have"} length 1/${b}. P marks the last landing.`,
      `Line from 0 to ${max}. Starting at 0, ${a} jumps have first length 1/${2 * b}, then length 1/${b}. P marks the last landing.`,
      `Line from 0 to ${max}. Starting at ${lastStart ? `1/${b}` : "0"}, ${lastCount} ${lastCount === 1 ? "jump has" : "jumps each have"} length 1/${b}. P marks the last landing.`,
    ];
  }
  const order = shuffle(
    r,
    scenes.map((scene, i) => ({
      scene,
      correct: i === 0,
      reason: reasons[i]!,
      description: descriptions[i]!,
    })),
  );
  const options = order.map(({ scene, description }, i) => ({
    id: `option-${"abcd"[i]}`,
    label: description.replaceAll("P ", "The marked point "),
    scene,
  }));
  const answer = options[order.findIndex((o) => o.correct)]!.id;
  const endpoint = tileFraction(a, b);
  return {
    prompt: unit
      ? `The whole is from 0 to 1. Which picture splits it into ${b} equal parts and marks $${frac(1, b)}$ at $P$?`
      : `Which picture shows ${a} steps of $${frac(1, b)}$ from 0, with $P$ at the endpoint? The whole is from 0 to 1.`,
    response: {
      kind: "figure-choice",
      noun: "Picture",
      label: "Choose the construction",
      options,
    },
    answer,
    ...(unit
      ? { figure: { kind: "scene" as const, scene: partition([]) } }
      : {}),
    hint: unit
      ? `Count the ${b} spaces from 0 to 1. Each space must be the same length.`
      : `Start at 0. Count ${a} jumps of $${frac(1, b)}$, even after 1.`,
    explanation: [
      `The whole from 0 to 1 has length 1. Dividing it into ${b} equal intervals makes each interval $${frac(1, b)}$ long.`,
      unit
        ? `${b - 1} interior ${b === 2 ? "cut makes" : "cuts make"} ${b} intervals. The first interval ends at $${frac(1, b)}$, where $P$ belongs.`
        : `${a} jumps of $${frac(1, b)}$ reach $${endpoint.includes("/") ? frac(...(endpoint.split("/").map(Number) as [number, number])) : endpoint}$. ${a > b ? `After ${b} jumps, the next jump continues past 1; the count does not restart.` : "Count each jump once, starting at 0."}`,
      "Tick marks are boundaries. The equal spaces between them measure the fractional lengths.",
    ],
    choiceFeedback: Object.fromEntries(
      order.flatMap((o, i) => (o.correct ? [] : [[options[i]!.id, o.reason]])),
    ),
  };
}
