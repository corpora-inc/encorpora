import { z } from "zod";
import { problemLesson } from "../../content/problem-lessons";
import { templates } from "../../math/engine";
import { answerText } from "../../math/selection-response";
import type { GeneratedProblem } from "../../math/contracts";
import type { AiMessage } from "../client";
import type { ExplainQuestionId } from "./contracts";

export { explainQuestions, type ExplainQuestionId } from "./contracts";

/** An answered (or skipped) problem. Nothing here says whose it is. */
export type AnsweredProblem = {
  problem: GeneratedProblem;
  /** As stored with the attempt, so the engine has already accepted it.
   * Null for a skip. */
  response: string | null;
  correct: boolean;
  /** The worked steps the learner was shown. */
  steps: readonly string[];
};
/** An earlier question of this problem and its reply. */
export type ExplainTurn = { question: string; reply: ExplainReply };

export const explainReplySchema = z.strictObject({
  text: z.string().min(1).max(900),
  next: z.array(z.string().min(1).max(80)).max(3),
});
export type ExplainReply = z.infer<typeof explainReplySchema>;

export const MAX_EXPLAIN_TURNS = 6;
/** A figure longer than this as data says less than it costs. */
const FIGURE_LIMIT = 6000;

type Band = "K–2" | "3–5" | "6–8" | "9–12";
export const wordLimits: Record<Band, number> = {
  "K–2": 45,
  "3–5": 70,
  "6–8": 100,
  "9–12": 120,
};
const bands = new Map(templates.map((t) => [t.id, t.gradeBand as Band]));
export const bandOf = (problem: GeneratedProblem): Band =>
  bands.get(problem.public.templateId) ?? "6–8";

const said = (problem: GeneratedProblem, raw: string): string => {
  try {
    return answerText(problem.public.response, raw);
  } catch {
    // An older stored form this version can't put in words. It is left out:
    // only text the engine has read is ever sent.
    return "(not available)";
  }
};

/** A few generated problems have no lesson example to draw; their worked
 * steps are enough to explain them. */
function lessonOf(problem: GeneratedProblem) {
  const { templateId, seed, prompt, response } = problem.public;
  try {
    return problemLesson(templateId, seed, prompt, response, problem);
  } catch (error) {
    console.error(`No lesson for ${templateId}`, error);
    return null;
  }
}

/** The request's facts, built field by field from the problem: its text, its
 * figure, its worked steps and the answer given. No name, id, birth year,
 * seed, date or history is read here, so none can be sent
 * (16 CFR 312.2, "personal information"; tests/ai-explain.test.ts proves it
 * over every template). */
export function explainContext(answered: AnsweredProblem): string {
  const { problem, response, correct, steps } = answered;
  const shown = problem.public;
  const lesson = lessonOf(problem);
  const options =
    shown.response.kind === "choice" || shown.response.kind === "multi-select"
      ? shown.response.options.map((option) => option.label)
      : [];
  const figure = shown.figure ? JSON.stringify(shown.figure) : "";
  const band = bandOf(problem);
  const list = (items: readonly string[]) =>
    items.map((item) => `- ${item}`).join("\n");
  return [
    `Grade band: ${band}. Write at most ${wordLimits[band]} words.`,
    `Problem:\n${shown.prompt}`,
    options.length ? `Choices:\n${list(options)}` : "",
    figure && figure.length <= FIGURE_LIMIT
      ? `Figure, as data:\n${figure}`
      : figure
        ? "The problem has a figure that is not described here. Do not describe it."
        : "",
    `Correct answer: ${said(problem, problem.answer)}`,
    response === null
      ? "The learner skipped the problem."
      : `The learner answered: ${said(problem, response)} (${correct ? "correct" : "not correct"})`,
    `Worked steps the learner can already see:\n${list(steps)}`,
    lesson ? `The method:\n${list(lesson.method)}` : "",
    lesson?.watch
      ? `Common error, and what to do instead: ${lesson.watch}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Which questions make sense for this answer, in the order shown. */
export function questionsFor(answered: {
  response: string | null;
  correct: boolean;
}): ExplainQuestionId[] {
  return answered.response !== null && !answered.correct
    ? ["why-wrong", "smaller-steps"]
    : ["why-works", "smaller-steps"];
}

export function explainMessages(
  answered: AnsweredProblem,
  earlier: readonly ExplainTurn[],
  question: string,
): AiMessage[] {
  const [first = question, ...rest] = [
    ...earlier.map((turn) => turn.question),
    question,
  ];
  const messages: AiMessage[] = [
    {
      role: "user",
      content: `${explainContext(answered)}\n\nQuestion: ${first}`,
    },
  ];
  rest.forEach((next, i) => {
    messages.push(
      { role: "assistant", content: JSON.stringify(earlier[i]!.reply) },
      { role: "user", content: `Question: ${next}` },
    );
  });
  return messages;
}
