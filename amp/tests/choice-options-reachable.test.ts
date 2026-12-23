import test from "node:test";
import assert from "node:assert/strict";
import type { PublicProblem } from "../src/math/contracts";
import { generateProblem, templates } from "../src/math/engine";
import { letteredOptions, namesLetter } from "../src/math/figure-panels";
import { answerSheetQuery } from "../src/web/answer-sheet";
import { mediaMatches, practiceViewports } from "./fixtures/viewport-media";

/**
 * Every choice a problem asks for can be made. Each template's variants are
 * drawn, and every single or multiple choice among them is checked: it
 * offers more labelled options than it asks for; options that only name a
 * letter ("Prism $A$") name one the figure draws or the prompt defines; and
 * a multi-select whose options are figure letters keeps them on the page
 * under the figure wherever any answer is docked there: only a phone too
 * short for both moves them to the sheet (which then shows the figure; the
 * render test checks that). Below 900 pixels every other multi-select with
 * a figure uses the sheet, whose figure starts folded away, so the letters
 * were choices with nothing to choose by, behind one action under the
 * drawing (the try flow's "Volume of a rectangular prism" at 606 pixels
 * wide: six prisms and no options on the page).
 */

const SEEDS = 8;

/** Each template's distinct variants and answer formats among its seeds. */
function variants(templateId: string): PublicProblem[] {
  const seen = new Map<string, PublicProblem>();
  for (let i = 0; i < SEEDS; i++) {
    const problem = generateProblem(templateId, `choice-reach:${i}`);
    const key = `${problem.variant?.id ?? ""}|${problem.public.response.kind}`;
    if (!seen.has(key)) seen.set(key, problem.public);
  }
  return [...seen.values()];
}

const choiceProblems = templates.flatMap((template) =>
  variants(template.id).filter(
    (p) => p.response.kind === "choice" || p.response.kind === "multi-select",
  ),
);

test("the catalog has choice problems to check", () => {
  assert.ok(choiceProblems.length > 500, `${choiceProblems.length}`);
  assert.ok(choiceProblems.some((p) => p.templateId === "prism-volume-select"));
});

test("every choice offers more labelled options than it asks for", () => {
  const faults: string[] = [];
  for (const p of choiceProblems) {
    const r = p.response;
    if (r.kind !== "choice" && r.kind !== "multi-select") continue;
    const asked = r.kind === "multi-select" ? r.selectionCount : 1;
    const labels = r.options.map((o) => o.label.trim()).filter(Boolean);
    if (new Set(labels).size <= asked || labels.length !== r.options.length)
      faults.push(`${p.templateId}: ${labels.length} labels for ${asked}`);
  }
  assert.deepEqual(faults, []);
});

test("a lettered option names a letter the figure draws or the prompt defines", () => {
  const faults: string[] = [];
  for (const p of choiceProblems) {
    const r = p.response;
    if (r.kind !== "choice" && r.kind !== "multi-select") continue;
    const named = letteredOptions(r.options);
    if (!named) continue;
    const figure = JSON.stringify(p.figure ?? null);
    const missing = named.letters.filter(
      (letter) =>
        !new RegExp(`"\\$?${letter}\\$?"`).test(figure) &&
        !new RegExp(`\\$${letter}\\$|\\b${letter}\\b:`).test(p.prompt),
    );
    if (missing.length) faults.push(`${p.templateId}: ${missing.join(", ")}`);
  }
  assert.deepEqual(faults, []);
});

test("an option that is a letter name is told from a sentence, a unit and a formula", () => {
  // A list with one such option draws no A, B, C, D badges (the badge A
  // beside the option "B": same-area-border-choice on a phone).
  for (const label of [
    "A",
    "$B$",
    "Set B",
    "Point $R$",
    "Number line C",
    "A and C",
    "$A$ or $B$",
  ])
    assert.equal(namesLetter(label), true, label);
  for (const label of [
    "They are equal",
    "Same cost",
    "110 N",
    "$4\\pi$ L",
    "$\\tan A$",
    "$2LW$",
    "A rectangle",
    "Each term of B is 3 more than the matching term of A.",
    "Draw the line through $O$ and $T$",
  ])
    assert.equal(namesLetter(label), false, label);
  // The two rectangles named A and B, beside "They are equal".
  const problem = generateProblem("same-area-border-choice", "d-1").public;
  assert.equal(problem.response.kind, "choice");
  if (problem.response.kind === "choice")
    assert.ok(problem.response.options.some((o) => namesLetter(o.label)));
});

test("figure-letter multi-selects leave no media query to hide their options", () => {
  // The workspace measures the page and moves them to the sheet only where
  // the figure cannot read beside them; a viewport rule cannot know that.
  const faults = new Set<string>();
  for (const p of choiceProblems) {
    const r = p.response;
    if (r.kind !== "multi-select" || !p.figure || !letteredOptions(r.options))
      continue;
    const query = answerSheetQuery(p);
    const hidden = practiceViewports.filter(
      ([w, h]) => query !== null && mediaMatches(query, w, h),
    );
    if (hidden.length)
      faults.add(
        `${p.templateId}: behind the answer action at ${hidden.map(([w, h]) => `${w}x${h}`).join(", ")}`,
      );
  }
  assert.deepEqual([...faults], []);
});
