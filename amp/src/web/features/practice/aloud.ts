import type { PublicProblem } from "../../../math/contracts";
import { namesLetter } from "../../../math/figure-panels";
import { spokenMath } from "../../MathText";

/** Signs a voice skips or reads wrong, in the words a teacher says. */
const SIGNS: readonly [RegExp, string][] = [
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
  let said = spokenMath(text.replaceAll("\\square", "□"));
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
