import assert from "node:assert/strict";
import test from "node:test";
import { skills } from "../src/curriculum/catalog";
import { templateGrade } from "../src/learning/item-calibration";
import { templates } from "../src/math/engine";

const nodes = new Map(skills.map((skill) => [skill.id, skill]));

/* Each type needs an idea from a later grade than its skill. One grade is the
   most an offset may add, so these sit at the top of that range. */
test("types that need a later grade's idea are served a grade up", () => {
  const level: Record<string, number> = {
    "categorical-summary": 2, // percents
    "story-equation-choice": 2, // a letter for the unknown, within 1,000
    "table-fits-description": 2, // two-way tables
    "fractional-ruler-length": 3, // eighths of an inch
    "decimal-money-change": 3, // decimal dollars
    "wallet-purchase-chain": 3,
    "fewest-coins-change": 3,
    "approximate-unit-factor": 6, // rates between systems
    "cylinder-prism-surface-area": 7, // the area of a circle
    "exponential-target-time": 10, // logarithms
    "exponential-time-steps": 10,
  };
  for (const [id, grade] of Object.entries(level)) {
    const at = templateGrade(
      templates.find((t) => t.id === id)!,
      nodes,
    );
    assert.ok(at <= grade && at >= grade - 0.05 - 1e-9, `${id} ${at}`);
  }
});

/* At a whole grade up, the planner offered each of these alone, day after day,
   to a learner ready for the next grade. */
test("a type served a grade up leaves room for its neighbours", () => {
  for (const id of [
    "approximate-unit-factor",
    "categorical-summary",
    "conversion-chain-story",
    "cylinder-prism-surface-area",
    "equivalent-expressions-check",
    "exponential-target-time",
    "fl-equation-truth-100",
    "fractional-ruler-length",
    "line-plot-center-range",
    "round-place-blanks",
    "staar-signed-exponent-order",
    "story-equation-choice",
    "variation-constant",
  ])
    assert.equal(
      templates.find((t) => t.id === id)!.difficultyOffset,
      0.95,
      id,
    );
});
