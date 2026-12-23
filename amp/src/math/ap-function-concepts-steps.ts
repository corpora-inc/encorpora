import { createHash } from "node:crypto";
import type {
  GeneratedProblem,
  SemanticFigure,
  TemplateMetadata,
} from "./contracts";
import type { Random } from "./multi-part-support";
import { stepsWork, type StepField } from "./structured-work-kit";

/**
 * Written work of the function-concepts family: fixed steps of typed numbers
 * and choices from a bank of reasons or values, built by the shared
 * `stepsWork` (structured-work-kit.ts). Every field is the learner's
 * ("build"), each has one exact rule, and credit needs them all.
 *
 * This file only lets a model name a bank's options and its right option by
 * their labels; the option ids are positions and say nothing.
 */

export const workCapability = {
  requiredResponseCapability: "structured-work-v1" as const,
};

export type AnswerField =
  | { kind: "number"; caption: string; value: string }
  /** `correct` is the label of the right option of the bank. */
  | { kind: "choice"; caption: string; bank: string; correct: string };
export interface AnswerStep {
  label: string;
  fields: [AnswerField] | [AnswerField, AnswerField];
}
/** A bank lists its option labels in their shown order. */
export interface AnswerBank {
  id: string;
  label: string;
  options: readonly string[];
}
export interface StepsBuilt {
  prompt: string;
  /** The label above the steps. */
  label: string;
  banks: readonly AnswerBank[];
  steps: readonly AnswerStep[];
  figure?: SemanticFigure;
  hint: string;
  explanation: string[];
}

const LETTERS = "abcdefghijkl";
/** The longest typed number: −12.345 and room to spare. */
const NUMBER_LENGTH = 8;

export const numberField = (value: string, caption = "Number"): AnswerField => ({
  kind: "number",
  caption,
  value,
});
export const choiceField = (
  bank: string,
  correct: string,
  caption = "Choice",
): AnswerField => ({ kind: "choice", caption, bank, correct });

export function stepsProblem(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
  built: StepsBuilt,
): GeneratedProblem {
  const optionId = (bankId: string, label: string) => {
    const bank = built.banks.find((b) => b.id === bankId);
    const at = bank ? bank.options.indexOf(label) : -1;
    if (at < 0 || bank!.options.lastIndexOf(label) !== at)
      throw new Error(`${meta.id}: bank ${bankId} needs "${label}" once`);
    return LETTERS[at]!;
  };
  const work = stepsWork(
    built.steps.map((s) => ({
      label: s.label,
      fields: s.fields.map(
        (f): StepField =>
          f.kind === "number"
            ? { ...f, maxLength: NUMBER_LENGTH }
            : {
                kind: "choice",
                caption: f.caption,
                bank: f.bank,
                accept: [optionId(f.bank, f.correct)],
              },
      ),
    })),
    "build",
    r,
    built.label,
    {
      banks: built.banks.map((b) => ({
        id: b.id,
        label: b.label,
        options: b.options.map((label, i) => ({ id: LETTERS[i]!, label })),
      })),
    },
  );
  return {
    public: {
      id: createHash("sha256")
        .update(
          JSON.stringify([meta.id, meta.reprintsFrom ?? meta.version, seed]),
        )
        .digest("hex"),
      templateId: meta.id,
      templateVersion: meta.version,
      seed,
      prompt: built.prompt,
      skillId: meta.skillId,
      response: work.response,
      ...(built.figure ? { figure: built.figure } : {}),
    },
    answer: work.answer,
    workGrading: work.workGrading,
    hint: built.hint,
    explanation: built.explanation,
  };
}
