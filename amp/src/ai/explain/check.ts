import { checkLine } from "../../math/arithmetic-line";
import { gradeAnswer, normalizeAnswer } from "../../math/engine";
import { voiceProblem, wordCount } from "../voice";
import {
  bandOf,
  wordLimits,
  type AnsweredProblem,
  type ExplainReply,
} from "./request";

/** A model runs a little over; a reply this much over is not short. */
const SLACK = 1.4;

/** Why a reply must not be shown, or null. The engine has the last word on
 * the math: every numeric relation must be true, and an answer the reply
 * states must be one the engine marks correct. */
export function explainProblem(
  answered: AnsweredProblem,
  reply: ExplainReply,
): string | null {
  const { problem } = answered;
  const voice = voiceProblem([reply.text, ...reply.next].join("\n"), "learner");
  if (voice) return `voice: ${voice}`;
  if (wordCount(reply.text) > wordLimits[bandOf(problem)] * SLACK)
    return "too long";
  const math = [...reply.text.matchAll(/\$([^$]+)\$/g)].map((m) => m[1]!);
  const plain = reply.text
    .replace(/\$[^$]+\$/g, " ")
    .match(/[\d.,/()\s+\-−×÷*·]+=[\d.,/()\s+\-−×÷*·]*\d/g);
  for (const line of [...math, ...(plain ?? []).map(asTex)])
    if (checkLine(line)) return "false arithmetic";
  const kind = problem.public.response.kind;
  if (kind === "number" || kind === "fraction")
    for (const [, stated] of reply.text.matchAll(
      /\b(?:correct|right) answer is \$?(-?[\d.,/]*\d)/gi,
    )) {
      const value = stated!.replaceAll(",", "");
      if (normalizeAnswer(value) !== null && !gradeAnswer(problem, value))
        return "states another answer";
    }
  return null;
}

const asTex = (text: string) =>
  text
    .trim()
    .replace(/^[.,)\s]+/, "")
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replaceAll("×", "\\times ")
    .replaceAll("÷", "\\div ")
    .replaceAll("·", "\\cdot ");

/** Follow-ups fit to be buttons. A bad one is dropped, not the reply. */
export function followUps(reply: ExplainReply, asked: readonly string[]) {
  const before = new Set(asked.map((q) => q.toLowerCase()));
  return reply.next
    .map((question) => question.trim())
    .filter((q) => q.endsWith("?") && wordCount(q) <= 12 && q.length <= 70)
    .filter((q) => !before.has(q.toLowerCase()));
}
