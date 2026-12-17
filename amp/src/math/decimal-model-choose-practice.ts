import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { count, isAre } from "./agreement";
import { wordingSince } from "./variation/axes";
import { fixed } from "./decimal-models";
import { figureOptionIds } from "./figure-choice";
import {
  asScene,
  decimalLine,
  hundredthsGrid,
  tenthsStrip,
} from "./decimal-grid-scenes";
import type { Scene } from "./scene/spec";

const figures = {
  requiredResponseCapability: "figure-choice-v1",
  requiredFigureCapability: "scenes-v1",
} as const;

export const decimalModelChooseTemplates: readonly TemplateMetadata[] = [
  {
    id: "decimal-model-choose",
    version: 2,
    reprintsFrom: 1,
    title: "Choose the model of a decimal",
    skillId: "decimal-fractions",
    gradeBand: "3–5",
    ...figures,
    description:
      "Choose the number line, tenths strip, or hundredths grid that shows a stated decimal from 0.01 to 0.99.",
  },
];

function random(id: string, seed: string) {
  let counter = 0;
  return (low: number, high: number) => {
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

interface Card {
  label: string;
  scene: Scene;
  /** The decimal the drawing shows, in hundredths. */
  cents: number;
  feedback: string;
}

function lineCard(
  min: number,
  max: number,
  parts: number,
  steps: number,
  cents: number,
  feedback: string,
): Card {
  const from = min === 0 && max === 10 ? "0 to 10" : min === 0 && max === 0.1 ? "0 to 0.1" : "0 to 1";
  const label =
    max === 10
      ? `A number line from ${from}, with point ${wordingSince(2) ? "$P$" : "P"} at ${steps}.`
      : `A number line from ${from}, cut into ${parts} equal parts, with point ${wordingSince(2) ? "$P$" : "P"} ${count(steps, "part")} from 0.`;
  return {
    label,
    scene: decimalLine(min, max, parts, steps),
    cents,
    feedback,
  };
}

/** Four number lines for a tenth 0.k, k not 5. */
export function tenthLines(k: number): Card[] {
  return [
    lineCard(0, 1, 10, k, k * 10, ""),
    lineCard(
      0,
      1,
      10,
      10 - k,
      (10 - k) * 10,
      "That point is counted from 1, not from 0.",
    ),
    lineCard(
      0,
      1,
      k < 7 ? 8 : 12,
      k,
      (k / (k < 7 ? 8 : 12)) * 100,
      `The line is cut into ${k < 7 ? 8 : 12} parts, not 10. Count the parts before you place the point.`,
    ),
    lineCard(
      0,
      10,
      10,
      k,
      k * 100,
      "That line counts wholes. 0." + k + " is a tenth, between 0 and 1.",
    ),
  ];
}

/** Four number lines for 0.0k, k not 5. */
export function hundredthLines(k: number): Card[] {
  return [
    lineCard(0, 0.1, 10, k, k, ""),
    lineCard(
      0,
      0.1,
      10,
      10 - k,
      10 - k,
      "That point is counted from 0.1, not from 0.",
    ),
    lineCard(
      0,
      0.1,
      k < 7 ? 8 : 12,
      k,
      (k / (k < 7 ? 80 : 120)) * 100,
      `The line is cut into ${k < 7 ? 8 : 12} parts, so each part is not one hundredth.`,
    ),
    lineCard(
      0,
      10,
      10,
      k,
      k * 100,
      "That reads the hundredths digit as a whole number.",
    ),
  ];
}

function strip(
  n: number,
  cents: number,
  feedback: string,
  parts = 10,
): Card {
  return {
    label: `A strip of ${parts} equal parts with ${count(n, "part")} shaded.`,
    scene: asScene(tenthsStrip(n, parts), 260, 120),
    cents,
    feedback,
  };
}

function grid(n: number, feedback: string): Card {
  return {
    label: `A hundredths grid with ${count(n, "square")} shaded.`,
    scene: asScene(hundredthsGrid(n), 220, 220),
    cents: n,
    feedback,
  };
}

/** The model of a tenth 0.k (k not 5) or a two-digit hundredth, then three
 * wrong readings, each a different amount. */
export function shadedCards(cents: number): Card[] {
  const wrong: Card[] = [];
  const push = (card: Card) => {
    if (card.cents === cents || card.cents < 1 || card.cents > 100) return;
    if (wrong.some((have) => have.cents === card.cents)) return;
    wrong.push(card);
  };
  if (cents % 10 === 0) {
    const k = cents / 10;
    const parts = k < 7 ? 8 : 12;
    push(strip(10 - k, (10 - k) * 10, "That counts the unshaded parts."));
    push(grid(k, "Those squares are hundredths, not tenths."));
    push(
      strip(
        k,
        (k / parts) * 100,
        `That strip is cut into ${parts} parts, not 10, so each part is not a tenth.`,
        parts,
      ),
    );
    if (wrong.length < 3) throw new Error(`Shaded models collide at ${cents}`);
    return [strip(k, cents, ""), ...wrong.slice(0, 3)];
  }
  const tens = Math.floor(cents / 10);
  const ones = cents % 10;
  if (tens < 1) throw new Error("Shaded hundredths have two digits");
  // Near half, the unshaded count is a square or two away: too alike to see.
  if (Math.abs(100 - 2 * cents) > 4)
    push(grid(100 - cents, "That counts the unshaded squares."));
  push(
    grid(
      ones * 10 + tens,
      "The tenths and hundredths digits have traded places.",
    ),
  );
  push(
    strip(
      tens,
      tens * 10,
      "That keeps only the tenths and drops the hundredths.",
    ),
  );
  push(
    grid(
      ones,
      `That shows only the hundredths digit. The ${count(tens, "tenth")} ${tens === 1 ? "is" : "are"} ${tens * 10} more squares.`,
    ),
  );
  if (wrong.length < 3) throw new Error(`Shaded models collide at ${cents}`);
  return [grid(cents, ""), ...wrong.slice(0, 3)];
}

function problem(
  templateId: string,
  seed: string,
  skillId: string,
  prompt: string,
  hint: string,
  explanation: string[],
  cards: Card[],
  order: number[],
): GeneratedProblem {
  const shown = order.map((index) => cards[index]!);
  const options = shown.map((card, index) => ({
    id: figureOptionIds[index]!,
    label: card.label,
    scene: card.scene,
  }));
  const answer = options[shown.findIndex((card) => card.feedback === "")]!.id;
  return {
    public: {
      id: createHash("sha256")
        .update(JSON.stringify([templateId, 1, seed]))
        .digest("hex"),
      templateId,
      templateVersion: 1,
      seed,
      prompt,
      skillId,
      response: {
        kind: "figure-choice",
        label: "Choose the model",
        noun: "Picture",
        options,
      },
    },
    answer,
    hint,
    explanation,
    choiceFeedback: Object.fromEntries(
      shown.flatMap((card, index) =>
        card.feedback ? [[figureOptionIds[index]!, card.feedback] as const] : [],
      ),
    ),
  };
}

export function generateDecimalModelChoose(
  templateId: string,
  seed: string,
): GeneratedProblem {
  const meta = decimalModelChooseTemplates.find((t) => t.id === templateId);
  if (!meta) throw new Error(`Unknown template ${templateId}`);
  if (typeof seed !== "string" || seed.length < 1 || seed.length > 128)
    throw new Error("Seed must contain 1–128 characters");
  const r = random(templateId, seed);
  const task = r(0, 2);
  const shuffle = (n: number) => {
    const order = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) {
      const j = r(0, i);
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    return order;
  };
  if (task === 0) {
    const k = [1, 2, 3, 4, 6, 7, 8, 9][r(0, 7)]!;
    return problem(
      templateId,
      seed,
      meta.skillId,
      `Which number line shows a point at ${fixed(k, 1)}?`,
      `${fixed(k, 1)} is ${wordingSince(2) ? count(k, "tenth") : `${k} tenths`}. The line from 0 to 1 needs 10 equal parts. Count ${k} from 0.`,
      [
        `${fixed(k, 1)} is ${wordingSince(2) ? count(k, "tenth") : `${k} tenths`}.`,
        "Cut the line from 0 to 1 into 10 equal parts.",
        `Point ${wordingSince(2) ? "$P$" : "P"} is ${k} of those parts from 0.`,
        "A line cut into 8 parts, or a line from 0 to 10, is a different scale.",
      ],
      tenthLines(k),
      shuffle(4),
    );
  }
  if (task === 1) {
    const k = [1, 2, 3, 4, 6, 7, 8, 9][r(0, 7)]!;
    return problem(
      templateId,
      seed,
      meta.skillId,
      `Which number line shows a point at ${fixed(k, 2)}?`,
      `${fixed(k, 2)} is ${wordingSince(2) ? count(k, "hundredth") : `${k} hundredths`}. On a line from 0 to 0.1, each of 10 equal parts is one hundredth.`,
      [
        `${fixed(k, 2)} is ${wordingSince(2) ? count(k, "hundredth") : `${k} hundredths`}, between 0 and 0.1.`,
        "Ten equal parts of that tenth make hundredths.",
        `Point ${wordingSince(2) ? "$P$" : "P"} is ${wordingSince(2) ? count(k, "hundredth") : `${k} hundredths`} from 0.`,
      ],
      hundredthLines(k),
      shuffle(4),
    );
  }
  const cents =
    r(0, 1) === 0
      ? [10, 20, 30, 40, 60, 70, 80, 90][r(0, 7)]!
      : r(1, 9) * 10 + r(1, 9);
  const shown = cents % 10 === 0 ? fixed(cents / 10, 1) : fixed(cents, 2);
  return problem(
    templateId,
    seed,
    meta.skillId,
    `Which model shows ${shown}?`,
    `${shown} names how many equal parts are shaded. Tenths use a strip of 10. Hundredths use a grid of 100.`,
    [
      `${shown} is ${wordingSince(2) ? count(cents, "hundredth") : `${cents} hundredths`}.`,
      cents % 10 === 0
        ? wordingSince(2)
          ? `That is ${count(cents / 10, "tenth")}, so ${count(cents / 10, "part")} of a 10-part strip ${isAre(cents / 10)} shaded.`
          : `That is ${cents / 10} tenths, so ${cents / 10} parts of a 10-part strip are shaded.`
        : `A hundredths grid shades ${cents} of its 100 squares.`,
      "The other models shade a different amount.",
    ],
    shadedCards(cents),
    shuffle(4),
  );
}
