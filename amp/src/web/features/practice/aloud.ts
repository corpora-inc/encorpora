import type { PublicProblem } from "../../../math/contracts";
import { namesLetter } from "../../../math/figure-panels";
import { spokenMath } from "../../MathText";

/** Signs a voice skips or reads wrong, in the words a teacher says. */
const SIGNS: readonly [RegExp, string][] = [
  // A sign shown beside its own name ("the equal sign (=)", "the box □").
  [/\s*\([=×+−÷]\)/g, ""],
  [/\bbox\s*□/g, "box"],
  [/\b1¢/g, "1 cent"],
  [/(\d)\s*¢/g, "$1 cents"],
  [/\s*¢/g, " cent"],
  [/\s*…\s*/g, ", and so on, "],
  [/\s*(?:□|_{2,})\s*/g, " blank "],
  [/\s*[−–]\s*(?=\d|blank)/g, " minus "],
  [/\s*\+\s*/g, " plus "],
  [/\s*=\s*/g, " equals "],
  [/\s*×\s*/g, " times "],
  [/\s*÷\s*/g, " divided by "],
  [/\s*<\s*/g, " is less than "],
  [/\s*>\s*/g, " is greater than "],
];

/** A line of a problem as it is said out loud. */
export function sayable(text: string): string {
  let said = spokenMath(
    text
      .replaceAll("\\square", "□")
      // A written column is looked at: read out, it is a string of digits.
      .replace(/\$\\begin\{array\}[^$]*\$/g, "")
      .replace(/\$[^$]+\$/g, (math) => math.replaceAll("-", "−")),
  );
  for (const [sign, words] of SIGNS) said = said.replace(sign, words);
  return said.replace(/\s+/g, " ").trim();
}

/** What Listen reads: the question, then each choice in words by the letter
 * beside it. A choice that is itself a letter, or a picture, is seen. */
export function problemAloud(problem: PublicProblem): string[] {
  const lines = [sayable(problem.prompt)];
  if (problem.response.kind === "choice") {
    const { options } = problem.response;
    // Named by a letter already ("A, the bottle"): the screen adds none.
    const lettered = options.some(({ label }) => namesLetter(label));
    options.forEach(({ label }, i) =>
      lines.push(lettered ? sayable(label) : `${"ABCD"[i]}. ${sayable(label)}`),
    );
  }
  return lines;
}

/** What Listen reads once the answer is in: how it went and the answer, then
 * the steps on screen, one breath each. `answer` is left out where the
 * picture is the answer. */
export function explanationAloud(
  outcome: {
    correct: boolean;
    skipped?: boolean;
    explanation: readonly string[];
  },
  answer: string | null,
): string[] {
  const lead = outcome.correct
    ? "That’s right."
    : [
        outcome.skipped ? "" : "Not quite.",
        answer ? `The answer is ${sayable(answer).replace(/[.]$/, "")}.` : "",
      ]
        .filter(Boolean)
        .join(" ");
  return [lead, ...outcome.explanation.map(sayable)].filter(Boolean);
}
