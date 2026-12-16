import { segments } from "../../content/math-segments";
import { checkLine, relationParts, valueOf } from "../../math/arithmetic-line";
import { gradeAnswer } from "../../math/engine";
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
  if ([reply.text, ...reply.next].some(strayDollar)) return "a dollar sign";
  if (falseArithmetic(reply.text)) return "false arithmetic";
  const kind = problem.public.response.kind;
  if (kind === "number" || kind === "fraction") {
    const right = valueOf(problem.answer);
    for (const [, tex, words] of reply.text.matchAll(STATED)) {
      const written = (tex ?? words)!;
      const value = valueOf(written);
      if (value === null || right === null) continue;
      if (
        Math.abs(value - right) > 1e-9 * Math.max(1, Math.abs(right)) &&
        !gradeAnswer(problem, written.trim())
      )
        return "states another answer";
    }
  }
  return null;
}

const STATED =
  /\b(?:correct|right) answer is\s+(?:\$([^$]+)\$|([−-]?\d[\d,]*(?:\.\d+)?(?:\s*\/\s*\d+|\s+\d+\/\d+)?))/gi;

/** The page reads "$…$" as math, so a price's dollar sign swallows the words
 * after it. Math holds no words of prose, and signs come in pairs. */
function strayDollar(text: string) {
  if (text.includes("\\$") || (text.split("$").length - 1) % 2) return true;
  return [...text.matchAll(/\$([^$]+)\$/g)].some(([, tex]) =>
    // Capitals name points: angle $WXZ$.
    /[a-z]{2}/.test(
      tex!.replace(/\\(?:text|mathrm)\{[^{}]*\}|\\[a-zA-Z]+/g, " "),
    ),
  );
}

const REMAINDER =
  /(\d[\d,]*)\s*(?:\\div|÷|\/)\s*(\d[\d,]*)\s*=\s*(\d[\d,]*)\s*\$?\s*(?:\\text\{)?,?\s*(?:(?:R|with (?:a )?remainder(?: of)?|remainder(?: of)?)\b|(?:with|and)\b(?=[\s}$]*\d+\$?\s+left))[\s}]*\$?\s*(\d+)/gi;
const whole = (text: string) => Number(text.replaceAll(",", ""));

/** Reads the math the page typesets (`content/math-segments.ts`). */
function falseArithmetic(text: string): boolean {
  let wrong = false;
  const rest = text.replace(REMAINDER, (found, a, b, q, r) => {
    if (whole(a) !== whole(b) * whole(q) + whole(r)) wrong = true;
    // The signs around what is left still pair up.
    return (found.split("$").length - 1) % 2 ? " $ " : " ";
  });
  if (wrong) return true;
  const parts = segments(rest);
  return parts.some((part, i) => {
    if (!part.math) return false;
    const tex = part.text.replace(/(\d)\s*x\s*(?=\d)/g, "$1\\times ");
    const sides = relationParts(tex);
    if (sides.length < 3) return false;
    const before = parts[i - 1]?.text ?? "";
    const after = parts[i + 1]?.text ?? "";
    // "3 rows of 4 = 12" and "half of 10 = 5": the left side began in words.
    const begun =
      (/[a-z]\s*$/i.test(before) && /^\s*[\d.,]+\s*$/.test(sides[0]!)) ||
      /\b(?:of|times|plus|minus)\s*$/i.test(before);
    // "30 + 30 = 1 hour", "40 + 30 = 7 tens": the right side ends in words.
    const last = sides.at(-1)!.trim();
    const unit =
      /^\s*(?:ten|hundred|thousand|dozen)s?\b/i.test(after) ||
      (last === "1" && /^\s*[a-z]/i.test(after));
    const line = sides.slice(begun ? 2 : 0, unit ? -2 : undefined).join("");
    return checkLine(line, "exact") !== null;
  });
}

/** Follow-ups fit to be buttons. A bad one is dropped, not the reply. */
export function followUps(reply: ExplainReply, asked: readonly string[]) {
  const before = new Set(asked.map((q) => q.toLowerCase()));
  return reply.next
    .map((question) => question.trim())
    .filter((q) => q.endsWith("?") && wordCount(q) <= 12 && q.length <= 70)
    .filter((q) => !before.has(q.toLowerCase()));
}
