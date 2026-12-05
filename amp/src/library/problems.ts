import { generateProblem } from "../math/engine";
import type { GeneratedProblem, TemplateMetadata } from "../math/contracts";
import { printable } from "../workbook/compose";
import {
  problemLesson,
  type ProblemLessonView,
} from "../content/problem-lessons";
import { rawMath } from "./reading-math";

/** Problems a skill page offers to try (design §4.4). */
export const TRY_COUNT = 3;
/** Worked examples a skill page shows, one per problem type. */
export const EXAMPLE_COUNT = 6;

/** The problem types a page draws from: those that print legibly
 * (workbook/compose.ts `printable`), else all of them. */
function drawable(types: readonly TemplateMetadata[]) {
  const printed = types.filter(printable);
  return printed.length ? printed : [...types];
}

/** The three problems to try: the skill's problem types in catalog order,
 * one each, cycling when it has fewer than three. Each is a fresh, seeded
 * instance, so a build is stable and a page never changes between builds of
 * the same content. */
export function tryProblems(
  skillId: string,
  types: readonly TemplateMetadata[],
): GeneratedProblem[] {
  const pool = drawable(types);
  if (!pool.length) throw new Error(`${skillId} has no problem types`);
  return Array.from({ length: TRY_COUNT }, (_, i) =>
    generateProblem(pool[i % pool.length]!.id, `library-${skillId}-${i}`),
  );
}

/** A choice's question that needs its options to be read: one that says
 * what each option holds ("Each choice lists…"), or asks for several of a
 * list ("Which 3 of these numbers…"), which the answer can't stand in for. */
const NEEDS_OPTIONS = /\beach (?:choice|option)\b/i;
const PICKS_FROM_LIST = /\b(?:of these|the following|from the list)\b/i;

/** The blanks of a sentence to complete, each an empty box. */
const BLANK = "□";

/** What a worked example shows as it reads on a page (design §4.3): its
 * question, the sentence to complete with empty boxes for its blanks, its
 * figure, the steps and the answer, every one typeset. Never the options a
 * learner picks from, nor a blank's number. */
export type ReadingExample = {
  templateId: string;
  title: string;
  prompt: string;
  /** A sentence to complete, its blanks as empty boxes. */
  sentence?: string;
  figure?: ProblemLessonView["example"]["figure"];
  steps: string[];
  answer: string;
};

export function readingExample(view: ProblemLessonView): ReadingExample {
  const { example } = view;
  const sentence = example.parts?.sentence
    ?.map((part) => ("text" in part ? part.text : BLANK))
    .join("");
  return {
    templateId: view.templateId,
    title: view.title,
    prompt: example.prompt,
    ...(sentence ? { sentence } : {}),
    ...(example.figure ? { figure: example.figure } : {}),
    steps: example.steps,
    answer: example.answer,
  };
}

/** Why an example would not read well on its own; empty when it does. */
export function unreadable(view: ProblemLessonView): string[] {
  const reading = readingExample(view);
  const { example } = view;
  const reasons: string[] = [];
  if (
    example.choices &&
    !example.figure &&
    (NEEDS_OPTIONS.test(example.prompt) ||
      // Several picked (multi-select answers are joined with "; ").
      (PICKS_FROM_LIST.test(example.prompt) && example.answer.includes("; ")))
  )
    reasons.push(`its question needs its options: ${example.prompt}`);
  // Labelled blanks with no sentence read only as a list of choices, unless
  // the answer says each blank's label and value.
  if (example.parts && !example.parts.sentence && !/: /.test(example.answer))
    reasons.push(`its blanks have no sentence: ${example.answer}`);
  for (const text of [
    reading.prompt,
    reading.sentence ?? "",
    ...reading.steps,
    reading.answer,
  ])
    for (const raw of rawMath(text)) reasons.push(`reads raw: ${raw}`);
  return reasons;
}

/** Instances tried per problem type for one that reads well. */
const TRIES = 4;

/** One worked example per problem type, up to EXAMPLE_COUNT: the short
 * lesson's own worked instance (content/problem-lessons.ts), never one of
 * the problems to try. A type whose instances don't read well on their own
 * (`unreadable`) is left out, and the next type takes its place. */
export function workedExamples(
  skillId: string,
  types: readonly TemplateMetadata[],
): ProblemLessonView[] {
  const shown: ProblemLessonView[] = [];
  for (const type of drawable(types)) {
    if (shown.length === EXAMPLE_COUNT) break;
    for (let i = 0; i < TRIES; i++) {
      const view = problemLesson(
        type.id,
        `library-${skillId}-example${i ? `-${i}` : ""}`,
      );
      if (!unreadable(view).length) {
        shown.push(view);
        break;
      }
    }
  }
  return shown;
}
