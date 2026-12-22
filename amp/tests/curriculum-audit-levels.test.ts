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
  for (const [id, grade] of Object.entries(level))
    assert.equal(
      templateGrade(
        templates.find((t) => t.id === id)!,
        nodes,
      ),
      grade,
      id,
    );
});
