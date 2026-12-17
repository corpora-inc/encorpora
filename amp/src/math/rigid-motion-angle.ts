import { shuffle, type Random } from "./distribution-practice";
import { protractor, scene } from "./scene/author";
import type { Element } from "./scene/spec";
import {
  gradeStructuredWork,
  gradingFits,
  normalizeStructuredWork,
  structuralProblem,
  type StructuredWorkResponse,
  type WorkGrading,
} from "./structured-work";

/** Read a non-right angle on a protractor before and after one rigid motion. */
export type AngleMotion = "slide" | "flip" | "turn-ccw" | "turn-cw";
export type AngleModel = {
  degrees: number;
  motion: AngleMotion;
  /** Ray directions on the original protractor, then on the image. */
  original: readonly [number, number];
  image: readonly [number, number];
  letters: readonly [string, string, string, string, string, string];
  slide: string;
};

const MEASURES = [30, 40, 50, 60, 70, 80, 100, 110, 120, 130, 140, 150];
const ACUTE = MEASURES.filter((degree) => degree < 90);
const NAMES = [
  ["A", "B", "C", "D", "E", "F"],
  ["P", "Q", "R", "S", "T", "U"],
  ["J", "K", "L", "M", "N", "O"],
  ["E", "F", "G", "H", "I", "J"],
  ["R", "S", "T", "U", "V", "W"],
  ["B", "C", "D", "F", "G", "H"],
] as const;
const SLIDES = [
  "3 units right and 2 units down",
  "4 units left and 1 unit up",
  "2 units right and 3 units up",
  "5 units left and 2 units down",
  "2 units left and 4 units down",
];

const opening = (rays: readonly [number, number]) =>
  Math.abs(rays[1] - rays[0]);

/** An absolute ray direction must not equal the opening, or that wrong
 * reading would match the keyed measure. */
function raysOk(rays: readonly [number, number], degrees: number) {
  return (
    rays[0] !== rays[1] &&
    rays.every(
      (ray) => ray >= 0 && ray <= 180 && ray !== degrees && ray !== 180 - degrees,
    ) &&
    opening(rays) === degrees
  );
}

export function drawAngle(r: Random): AngleModel {
  for (let attempt = 0; attempt < 60; attempt++) {
    const motion = (["slide", "flip", "turn-ccw", "turn-cw"] as const)[r(0, 3)]!;
    const pool = motion.startsWith("turn") ? ACUTE : MEASURES;
    const degrees = pool[r(0, pool.length - 1)]!;
    const starts: number[] = [];
    if (motion === "slide" || motion === "flip") {
      for (let start = 0; start <= 180 - degrees; start += 10) starts.push(start);
    } else if (motion === "turn-ccw") {
      for (let start = 0; start <= 90 - degrees; start += 10) starts.push(start);
    } else {
      for (let start = 90; start <= 180 - degrees; start += 10) starts.push(start);
    }
    const usable = starts.filter((start) => {
      const original: [number, number] = [start, start + degrees];
      const image: [number, number] =
        motion === "slide"
          ? original
          : motion === "flip"
            ? [180 - original[0], 180 - original[1]]
            : motion === "turn-ccw"
              ? [original[0] + 90, original[1] + 90]
              : [original[0] - 90, original[1] - 90];
      return raysOk(original, degrees) && raysOk(image, degrees);
    });
    if (!usable.length) continue;
    const start = usable[r(0, usable.length - 1)]!;
    // Vary which ray is listed first.
    const swap = r(0, 1) === 1;
    const pair = (a: number, b: number): [number, number] =>
      swap ? [b, a] : [a, b];
    const original = pair(start, start + degrees);
    const image: [number, number] =
      motion === "slide"
        ? original
        : motion === "flip"
          ? pair(180 - start, 180 - (start + degrees))
          : motion === "turn-ccw"
            ? pair(start + 90, start + degrees + 90)
            : pair(start - 90, start + degrees - 90);
    if (!raysOk(original, degrees) || !raysOk(image, degrees)) continue;
    const letters = NAMES[r(0, NAMES.length - 1)]!;
    return {
      degrees,
      motion,
      original,
      image,
      letters,
      slide: SLIDES[r(0, SLIDES.length - 1)]!,
    };
  }
  throw new Error("No non-right angle fits both protractors");
}

type Claim = { label: string; correct?: true };

function claims(model: AngleModel): Claim[] {
  const kept =
    "The measures stay equal, because the motion moves both rays together and the opening stays the same.";
  const upward =
    "The measures stay equal only because both rays point upward, so a downward ray would open differently.";
  const moved =
    "The measures change, because moving the vertex to a new place changes the opening.";
  const supplement =
    "The measures become the supplement, because the rays switch onto the other protractor scale.";
  const added =
    "The measures increase by 90 degrees, because turning the angle adds the turn to its opening.";
  const third = model.motion.startsWith("turn") ? added : supplement;
  return [
    { label: kept, correct: true },
    { label: upward },
    { label: moved },
    { label: third },
  ];
}

function work(r: Random, model: AngleModel) {
  const bank = shuffle(r, claims(model));
  if (new Set(bank.map((claim) => claim.label)).size !== bank.length)
    throw new Error("Angle claims collided");
  const longestWrong = Math.max(
    ...bank.filter((claim) => !claim.correct).map((claim) => claim.label.length),
  );
  const key = bank.find((claim) => claim.correct)!;
  if (key.label.length > longestWrong) throw new Error("Keyed claim is the longest");
  const ids = ["a", "b", "c", "d"];
  const correctId = ids[bank.findIndex((claim) => claim.correct)]!;
  const [a, b, c, d, e, f] = model.letters;
  const response: StructuredWorkResponse = {
    kind: "structured-work",
    label: "Your measurements",
    layout: "steps",
    mode: "build",
    banks: [
      {
        id: "claims",
        label: "What the measurements show",
        options: bank.map((claim, index) => ({
          id: ids[index]!,
          label: claim.label,
        })),
      },
    ],
    rows: [
      {
        id: "r1",
        label: `Measure of angle ${a}${b}${c}, in degrees`,
        fields: [{ kind: "number", label: "Degrees", maxLength: 3 }],
      },
      {
        id: "r2",
        label: `Measure of angle ${d}${e}${f}, in degrees`,
        fields: [{ kind: "number", label: "Degrees", maxLength: 3 }],
      },
      {
        id: "r3",
        label: "What the measurements show",
        fields: [{ kind: "choice", label: "Claim", bank: "claims" }],
      },
    ],
  };
  const workGrading: WorkGrading = {
    mode: "fields",
    fields: [
      [{ kind: "number", value: String(model.degrees) }],
      [{ kind: "number", value: String(model.degrees) }],
      [{ kind: "choice", accept: [correctId] }],
    ],
  };
  const answer = JSON.stringify([
    [String(model.degrees)],
    [String(model.degrees)],
    [correctId],
  ]);
  const problem = structuralProblem(response);
  if (problem) throw new Error(problem);
  if (!gradingFits(response, workGrading)) throw new Error("Rule does not fit");
  if (normalizeStructuredWork(response, answer) !== answer)
    throw new Error("Answer key is not canonical");
  if (!gradeStructuredWork(response, workGrading, answer))
    throw new Error("Answer key is not credited");
  return { response, workGrading, answer };
}

function panel(
  id: string,
  rays: readonly [number, number],
  letters: readonly [string, string, string],
  at: [number, number],
  caption: string,
  captionAt: [number, number],
): Element[] {
  return [
    protractor([rays[0], rays[1]], [letters[0], letters[1], letters[2]], at)
      .id(id)
      .element(),
    {
      type: "text",
      id: `${id}-name`,
      at: captionAt,
      text: caption,
      font: "sans",
      bold: true,
      halo: true,
      align: [1, 0],
      place: [
        [-8, 0, 1, 0],
        [-8, 12, 1, 1],
        [-8, -12, 1, -1],
      ],
    },
  ];
}

export function rigidMotionAngle(r: Random, _task: string, fixed?: AngleModel) {
  const model = fixed ?? drawAngle(r);
  const built = work(r, model);
  const [a, b, c, d, e, f] = model.letters;
  const motion =
    model.motion === "slide"
      ? `slid ${model.slide}`
      : model.motion === "flip"
        ? "flipped across a vertical line"
        : model.motion === "turn-ccw"
          ? "turned $90^\\circ$ counterclockwise"
          : "turned $90^\\circ$ clockwise";
  const read = (rays: readonly [number, number]) => {
    const [low, high] = [...rays].sort((x, y) => x - y);
    return `The rays read $${low}^\\circ$ and $${high}^\\circ$ on the inner scale. The opening is $${high} - ${low} = ${high - low}$ degrees.`;
  };
  const figure = {
    kind: "scene" as const,
    scene: scene(
      // One protractor's height plus room for the ray letters: no empty band.
      ...panel("before", model.original, [a, b, c], [0, 1.6], "Before", [-1.15, 1.6]),
      ...panel("after", model.image, [d, e, f], [0, 0], "After", [-1.15, 0]),
    ).build({
      width: 360,
      maxHeight: 680,
      title: "Angles on two protractors",
      note: "Outer numbers count from 0 on the left. Inner numbers count from 0 on the right.",
    }),
  };
  return {
    prompt: `Angle $${a}${b}${c}$ is ${motion} to form angle $${d}${e}${f}$. Use the scales to measure each angle. What do the measurements show?`,
    response: built.response,
    answer: built.answer,
    workGrading: built.workGrading,
    hint: `Read both rays on one scale. Subtract their readings. Repeat for the image, which was ${motion}.`,
    explanation: [
      read(model.original),
      read(model.image),
      `Both openings are ${model.degrees} degrees. Subtracting on the outer scale gives the same difference. An answer of ${180 - model.degrees} degrees is the supplement, which completes a straight angle with this one; it is not this opening.`,
      model.motion.startsWith("turn")
        ? "Each ray turned 90 degrees. The difference of the two readings did not change, so the turn is not added to the opening."
        : model.motion === "flip"
          ? "A flip across a vertical line replaces each direction with 180 degrees minus that direction. The difference of the two readings stays the same."
          : "A slide moves the vertex and keeps each ray's direction. The opening is unchanged.",
      "These measurements illustrate that this rigid motion keeps the angle measure. A picture of one example is not a proof for every angle.",
    ],
    figure,
    model,
  };
}
