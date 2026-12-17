import type { PublicProblem } from "../math/contracts";
import { letteredOptions, panelChoice } from "../math/figure-panels";

/** Phones too short to keep the keypad docked under the problem. Taller
 * phones, tablets and desktops answer inline with no extra tap. */
export const compactAnswerQuery = "(max-width: 650px) and (max-height: 640px)";

/** Responses answered in the problem itself (a grid, cards, blanks, built
 * work), which never use the answer sheet. */
const answeredInProblem = new Set<PublicProblem["response"]["kind"]>([
  "point-plot",
  "trend-line-fit",
  "line-plot-build",
  "multi-part-choice",
  "figure-choice",
  "structured-work",
  "equal-addends",
  "counter-builder",
  "peg-board",
  "shape-composer",
]);

/** A multi-select whose options only name the figure's lettered parts
 * ("Prism $A$" … "Prism $F$"): without the figure they say nothing. */
export function figureLetterChoices(problem: PublicProblem): boolean {
  const response = problem.response;
  return (
    response.kind === "multi-select" &&
    !!problem.figure &&
    !!letteredOptions(response.options)
  );
}

/**
 * The media query under which a problem's answer moves into the answer
 * sheet, behind one answer action under the problem; null when it never
 * does and the answer is always entered on the page.
 *
 * Diagram questions need room above a six-statement answer sheet, so below
 * the side-by-side width (899px) a multi-select with a figure, and tap-to-mark
 * counting, keep their answer in the sheet. Every other answer goes there
 * only on phones too short to dock it (compactAnswerQuery).
 *
 * Figure-letter choices are short and mean nothing apart from the figure.
 * No media query decides for them: the workspace keeps them on the page,
 * with the figure laid out to the height left, and moves them to the
 * sheet (figure first) only where the figure cannot read in that height.
 */
export function answerSheetQuery(problem: PublicProblem): string | null {
  const response = problem.response;
  if (answeredInProblem.has(response.kind) || panelChoice(problem)) return null;
  // Measured by the workspace: the page whenever figure and options fit.
  if (figureLetterChoices(problem)) return null;
  return (response.kind === "multi-select" && problem.figure) ||
    response.kind === "unit-square-marking"
    ? "(max-width: 899px)"
    : compactAnswerQuery;
}
