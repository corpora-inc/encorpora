import { shuffle } from "./distribution-practice";
import {
  figureOptionIds,
  figureOptionLetters,
  type FigureChoiceNoun,
} from "./figure-choice";
import {
  serializeMultiPart,
  type MultiPartChoiceResponse,
} from "./multi-part-choice";
import type { SemanticFigure } from "./contracts";
import type { Scene } from "./scene/spec";
import type { Random } from "./variation/axes";
import type { Surface } from "./variation/compose";

/** Redraw the model: `generateVaried` retries on this message. */
export function need(ok: unknown): asserts ok {
  if (!ok) throw new Error("Need three retries");
}

const wholeNumbers = (text: string) =>
  (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
/** The answer is not one of the numbers printed in these texts, so copying a
 * number from the question is never right by luck. */
export const notPrinted = (answer: number, ...texts: string[]) =>
  need(!texts.some((t) => wholeNumbers(t).includes(answer)));

export interface Card {
  /** What is drawn, never whether it is right. */
  description: string;
  scene: Scene;
  /** Absent on the correct card. */
  feedback?: string;
}
/** A figure choice: the cards are shuffled, then lettered by position. */
export function cardSurface(
  r: Random,
  s: {
    prompt: string;
    label: string;
    noun: FigureChoiceNoun;
    figure?: SemanticFigure;
    correct: Card;
    wrong: Card[];
    hint: string;
    /** Given the correct card's name, such as "Graph B". */
    explanation: (name: string) => string[];
  },
): Surface {
  const all = [s.correct, ...s.wrong];
  need(new Set(all.map((c) => c.description)).size === all.length);
  need(
    new Set(all.map((c) => JSON.stringify(c.scene.elements))).size ===
      all.length,
  );
  const order = shuffle(r, [...all]);
  const id = (c: Card) => figureOptionIds[order.indexOf(c)]!;
  return {
    prompt: s.prompt,
    response: {
      kind: "figure-choice",
      label: s.label,
      noun: s.noun,
      options: order.map((c) => ({
        id: id(c),
        label: c.description,
        scene: c.scene,
      })),
    },
    answer: id(s.correct),
    hint: s.hint,
    explanation: s.explanation(
      `${s.noun} ${figureOptionLetters[order.indexOf(s.correct)]!}`,
    ),
    choiceFeedback: Object.fromEntries(
      s.wrong.map((c) => [id(c), c.feedback!]),
    ),
    ...(s.figure ? { figure: s.figure } : {}),
  };
}

/** Labeled parts, each answered by one choice; the first option is correct. */
export function partsSurface(
  r: Random,
  s: {
    prompt: string;
    figure: SemanticFigure;
    blanks: { id: string; label: string; options: string[] }[];
    hint: string;
    explanation: string[];
  },
): Surface {
  const key: Record<string, string> = {};
  const response: MultiPartChoiceResponse = {
    kind: "multi-part-choice",
    label: "Choose an answer for each part",
    layout: "slots",
    blanks: s.blanks.map((b) => {
      need(new Set(b.options).size === b.options.length);
      const order = shuffle(r, [...b.options]);
      key[b.id] = "abcdef"[order.indexOf(b.options[0]!)]!;
      return {
        id: b.id,
        label: b.label,
        options: order.map((label, i) => ({ id: "abcdef"[i]!, label })),
      };
    }),
  };
  return {
    prompt: s.prompt,
    response,
    answer: serializeMultiPart(response, key),
    hint: s.hint,
    explanation: s.explanation,
    figure: s.figure,
  };
}
