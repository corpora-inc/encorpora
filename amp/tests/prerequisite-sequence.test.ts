import assert from "node:assert/strict";
import test from "node:test";
import { archetypes } from "../src/curriculum/archetypes";
import { auditGraph } from "../src/curriculum/audit";
import { skills } from "../src/curriculum/catalog";
import { templateArchetypes } from "../src/curriculum/template-archetypes";
import type { Skill } from "../src/curriculum/types";
import { templates } from "../src/math/engine";

const byId = new Map(skills.map((skill) => [skill.id, skill]));
const graph = auditGraph({ templates, archetypes, templateArchetypes });

/* `npm run audit:curriculum -- --graph` prints every list read here.
   Repeated misses serve a skill's direct prerequisites, however early they
   are, so a skill needs one near its own level. */

test("no skill needs one from a later grade, and every one above kindergarten builds on something", () => {
  assert.deepEqual(graph.laterPrerequisites, []);
  assert.deepEqual(graph.missingPrerequisites, []);
});

test("a missed skill is repaired near its own level", () => {
  // These stand on much earlier work, and no skill between leads to them.
  const known = new Set([
    "discrete-iteration", // order of operations and common divisors, grade 6
    "election-tallies", // reading a table of counts, grade 4
    "expected-value", // a mean weighted by chance, grades 6 and 7
    "fair-random-decisions", // counting equally likely outcomes, grade 7
    "graph-links", // reading pairs of stops, grade 4
    "logical-arguments", // comparing implications, Algebra I
    "matrix-data", // reading rows and columns of a table, grade 8
    "model-validation", // residuals of a fitted line, Algebra I
    "network-optimization", // comparing route lengths, Algebra I
    "paired-records", // counting in a list, grade 1
    "pcx-model-constraints", // the turning point of a parabola, Algebra I
    "pcx-rate-patterns", // average rates of change, Algebra I
    "permutations-combinations", // when order matters, Algebra I
    "qualitative-graphs", // reading a point on a graph, grade 5
    "rational-exponents", // exponent laws and roots, grade 8
    "set-equivalence", // finite sets, grade 7, and remainders, grade 6
    "simulation-model-checks", // probability and sampling, grade 7
    "voting-methods", // first choices and approvals, Algebra I
  ]);
  assert.deepEqual(
    new Set(graph.farPrerequisites.map((line) => line.split(" ")[0])),
    known,
  );
});

test("a relation is listed at both ends and never repeats a prerequisite", () => {
  assert.deepEqual(graph.oneWayRelations, []);
  assert.deepEqual(graph.relationsRepeatingPrerequisites, []);
});

test("no skill has two problem types with one title", () => {
  assert.deepEqual(graph.duplicateTypeTitles, []);
});

test("a standard is not practiced years before its grade", () => {
  // These types sit in a skill below the idea they ask for.
  const known = new Set([
    "5.NBT.B.7 on money-values (2)", // change from decimal amounts
    "6.RP.A.3 on categorical-data (1)", // percents of a survey
    "8.SP.A.4 on categorical-data (1)", // two-way tables
  ]);
  assert.deepEqual(new Set(graph.earlyStandards), known);
});

test("every problem type names the tasks it practices, and no task has two names", () => {
  assert.deepEqual(graph.typesWithoutArchetype, []);
  assert.deepEqual(graph.duplicateArchetypes, []);
});

test("the graph audit names each fault", () => {
  const skill = (
    id: string,
    gradeBand: Skill["gradeBand"],
    needs: string[],
  ) => ({
    ...structuredClone(byId.get("slope")!),
    id,
    gradeBand,
    prerequisites: needs,
    connections: [] as Skill["connections"],
    alignments: [] as Skill["alignments"],
  });
  const relation = { explanation: "x", templateIds: ["x"] };
  const first = skill("first", "1", []);
  const late = skill("late", "8", []);
  const far = skill("far", "6", ["first"]);
  const early = skill("early", "7", ["late"]);
  far.connections = [
    { ...relation, skillId: "first", kind: "related", direction: "backward" },
  ];
  first.alignments = [
    { standardId: "4.G.A.1", facet: "x", basis: "editorial" },
  ];
  const type = (id: string) => ({
    id,
    title: "Same",
    skillId: "first",
    gradeBand: "6–8" as const,
  });
  const report = auditGraph({
    skills: [first, late, far, early],
    templates: [type("a"), type("b")],
    archetypes: [
      { id: "x", summary: "One task" },
      { id: "y", summary: "one task" },
    ],
    templateArchetypes: { a: ["x"] },
  });
  assert.deepEqual(report.laterPrerequisites, ["early (7) needs late (8)"]);
  assert.deepEqual(report.missingPrerequisites, ["first (1)", "late (8)"]);
  assert.deepEqual(report.farPrerequisites, ["far (6) needs only first (1)"]);
  assert.deepEqual(report.unusedSkills, ["far (6)", "early (7)"]);
  assert.deepEqual(report.oneWayRelations, ["far related first"]);
  assert.deepEqual(report.relationsRepeatingPrerequisites, ["far + first"]);
  assert.deepEqual(report.duplicateTypeTitles, ["first: same (a, b)"]);
  assert.equal(report.misplacedTypes.length, 2);
  assert.deepEqual(report.earlyStandards, ["4.G.A.1 on first (1)"]);
  assert.deepEqual(report.typesWithoutArchetype, ["b"]);
  assert.deepEqual(report.duplicateArchetypes, ["x = y"]);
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
  ["special-right-triangles", "similarity-proofs", "scales one triangle"],
  ["slope-proofs", "slope", "compares two slopes"],
  ["irrational-numbers", "approximate-roots", "tells exact roots from others"],
  ["polynomial-zeros", "quadratic-equations", "solves the quadratic left over"],
  ["arrays", "three-addends", "adds equal rows"],
  ["line-plots", "categorical-data", "counts marks in a display"],
];
test("a skill lists the earlier idea its problems use", () => {
  for (const [skill, needs, use] of needed)
    assert.ok(
      byId.get(skill)!.prerequisites.includes(needs),
      `${skill} ${use}: it needs ${needs}`,
    );
});
