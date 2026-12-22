import assert from "node:assert/strict";
import test from "node:test";
import { gradeNumber } from "../src/curriculum/grade-number";
import { skills } from "../src/curriculum/catalog";
import { discreteExtensions } from "../src/curriculum/discrete-extension";

const byId = new Map(skills.map((skill) => [skill.id, skill]));
const grade = (id: string) => gradeNumber[byId.get(id)!.gradeBand];

/* Repeated misses serve a skill's direct prerequisites, however early they
   are, so a skill needs one near its own level. */

test("no skill needs one from a later grade", () => {
  // Reading a table as a matrix is filed a course after the skill that uses it.
  const known = ["aq-matrix-applications needs matrix-data"];
  const later = skills.flatMap((skill) =>
    skill.prerequisites
      .filter((id) => grade(id) > grade(skill.id))
      .map((id) => `${skill.id} needs ${id}`),
  );
  assert.deepEqual(later, known);
});

test("kindergarten through Algebra II, a missed skill is repaired near its own level", () => {
  // These stand on much earlier work, and no skill between leads to them.
  const known = new Set([
    "event-sets", // sample spaces, grade 7
    "expected-value", // a mean weighted by chance, grades 6 and 7
    "number-system-closure", // rational and irrational numbers, grade 8
    "rational-exponents", // exponent laws and roots, grade 8
    "simulation-model-checks", // probability and sampling, grade 7
  ]);
  const far = skills
    .filter(
      (skill) =>
        !/^(fa|aq|pcx)-/.test(skill.id) &&
        !discreteExtensions.has(skill.id) &&
        skill.gradeBand !== "precalculus" &&
        skill.prerequisites.length > 0 &&
        grade(skill.id) - Math.max(...skill.prerequisites.map(grade)) >= 3,
    )
    .map((skill) => skill.id);
  assert.deepEqual(new Set(far), known);
});

/** Each pair is an idea the later skill's own problems use. */
const needed: readonly [skill: string, needs: string, use: string][] = [
  [
    "fraction-comparison",
    "compare-fractions",
    "ends in a like-denominator comparison",
  ],
  ["fraction-addition", "mixed-numbers", "regroups a whole"],
  [
    "decimal-arithmetic",
    "powers-of-ten",
    "scales a decimal divisor to a whole number",
  ],
  [
    "multistep-whole-stories",
    "whole-division",
    "divides and reads the remainder",
  ],
  [
    "angle-measure",
    "lines-symmetry",
    "tells acute from obtuse to pick the scale",
  ],
  ["shape-hierarchy", "lines-symmetry", "uses parallel sides"],
  [
    "statistical-questions",
    "frequency-bar-graphs",
    "expects answers that vary",
  ],
  ["two-step-equations", "signed-multiplication", "divides by a negative"],
  ["slope", "signed-multiplication", "divides signed changes"],
  [
    "linear-models",
    "linear-equations",
    "solves with the variable on both sides",
  ],
  ["triangle-angle-theorems", "linear-equations", "sets two expressions equal"],
  ["composite-measurement", "circle-measurement", "finds the area of a ring"],
  [
    "expression-structure",
    "factor-quadratics",
    "factors a trinomial in a binomial",
  ],
  ["exponential-models", "function-evaluation", "reads f(2) = 12"],
  [
    "normal-distributions",
    "statistical-summary-comparison",
    "uses a standard deviation",
  ],
  ["logarithms", "rational-exponents", "takes the logarithm of a root"],
  ["circle-theorems", "pythagorean-theorem", "finds a tangent length"],
  ["triangle-proofs", "line-angle-proofs", "cites alternate interior angles"],
];
test("a skill lists the earlier idea its problems use", () => {
  for (const [skill, needs, use] of needed)
    assert.ok(
      byId.get(skill)!.prerequisites.includes(needs),
      `${skill} ${use}: it needs ${needs}`,
    );
});
