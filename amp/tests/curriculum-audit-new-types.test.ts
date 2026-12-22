import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { skills } from "../src/curriculum/catalog";
import { gradeNumber, templateGrade } from "../src/learning/item-calibration";
import {
  generateProblem,
  gradeAnswer,
  templates,
  type GeneratedProblem,
} from "../src/math/engine";
import { serializeMultiPart } from "../src/math/multi-part-choice";
import { cornersFromSides } from "../src/math/polygon-perimeter-practice";
import { factsOf, shapes } from "../src/math/shape-two-properties-practice";

/** The types the grade 2 to 8 audit asked for: each id, its skill and the
 * grade its standard names. */
const added = [
  ["polygon-perimeter", "perimeter", "3"],
  ["equal-fraction-why", "equivalent-fractions", "3"],
  ["comparing-story-20", "addition-stories", "1"],
  ["comparing-story-100", "two-step-stories", "2"],
  ["graph-from-table", "picture-bar-graphs", "2"],
  ["scaled-graph-from-table", "scaled-graphs", "3"],
  ["trend-line-equation", "scatterplots", "8"],
  ["shape-two-properties", "shape-hierarchy", "5"],
  ["factor-rational-out", "linear-expressions", "7"],
] as const;
const SEEDS = 120;
const cases = new Map(
  added.map(([id]) => [
    id as string,
    Array.from({ length: SEEDS }, (_, i) => generateProblem(id, `gap-${i}`)),
  ]),
);
const nodes = new Map(skills.map((s) => [s.id, s]));

/** Every answer a learner could submit by choosing, other than the key. */
function otherChoices(p: GeneratedProblem): string[] {
  const r = p.public.response;
  if (r.kind === "choice" || r.kind === "figure-choice")
    return r.options.map((o) => o.id).filter((id) => id !== p.answer);
  if (r.kind !== "multi-part-choice") return [];
  const [first, second] = r.blanks;
  return first!.options
    .flatMap((a) =>
      second!.options.map((b) =>
        serializeMultiPart(r, { [first!.id]: a.id, [second!.id]: b.id }),
      ),
    )
    .filter((answer) => answer !== p.answer);
}

for (const [id, skill, grade] of added)
  test(`${id}: in ${skill}, at grade ${grade}, varied and graded exactly`, () => {
    const template = templates.find((t) => t.id === id)!;
    assert.equal(template.skillId, skill);
    assert.ok(
      Math.abs(templateGrade(template, nodes) - gradeNumber[grade]) < 0.5,
      "the item's level is its standard's grade",
    );
    const problems = cases.get(id)!;
    const items = new Set(
      problems.map((p) =>
        JSON.stringify([p.public.prompt, p.public.figure, p.public.response]),
      ),
    );
    assert.ok(items.size >= 60, `${items.size} distinct items`);
    const answers = new Map<string, number>();
    for (const p of problems) {
      answers.set(p.answer, (answers.get(p.answer) ?? 0) + 1);
      assert.equal(gradeAnswer(p, p.answer), true, p.public.prompt);
      for (const wrong of otherChoices(p))
        assert.equal(gradeAnswer(p, wrong), false, p.public.prompt);
      if (p.public.response.kind !== "number") continue;
      const n = Number(p.answer);
      assert.equal(gradeAnswer(p, `${n}.0`), true, "same number, a decimal");
      for (const wrong of [n + 1, n - 1, -n])
        assert.equal(gradeAnswer(p, `${wrong}`), false);
      const printed: string[] = p.public.prompt.match(/\d+/g) ?? [];
      assert.ok(!printed.includes(p.answer), `printed: ${p.public.prompt}`);
      const hinted: string[] = p.hint.match(/\d+/g) ?? [];
      assert.ok(!hinted.includes(p.answer), p.hint);
    }
    assert.ok(Math.max(...answers.values()) <= 0.4 * SEEDS, "answers spread");
    assert.ok(answers.size >= 4);
  });

test("the independent checkers derive every new answer", () => {
  const run = spawnSync(
    "python3",
    [
      "-c",
      `
import importlib, json, sys
sys.path.insert(0, 'scripts')
oracles = {}
for name in ('polygon_perimeter', 'equal_fraction_why', 'comparing_story', 'graph_from_table', 'trend_line_equation', 'shape_two_properties', 'factor_rational_out'):
    module = importlib.import_module(name + '_math_oracle')
    module.self_test()
    oracles.update({t: module for t in module.SUPPORTED})
for problem in json.load(sys.stdin):
    module = oracles[problem['public']['templateId']]
    module.review_problem(problem)
    assert module.solve(problem['public']) == problem['answer']
`,
    ],
    {
      cwd: fileURLToPath(new URL("../", import.meta.url)),
      input: JSON.stringify([...cases.values()].flat()),
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  assert.equal(run.status, 0, run.stderr);
});

test("polygon-perimeter reaches 3 to 8 sides, equal sides, a grid and a missing side", () => {
  const problems = cases.get("polygon-perimeter")!;
  assert.deepEqual(
    new Set(problems.map((p) => p.variant?.id)),
    new Set(["add", "missing", "equal", "equal-side", "grid"]),
  );
  const names = problems.flatMap(
    (p) => /this ([a-z]+)/.exec(p.public.prompt)?.[1] ?? [],
  );
  assert.deepEqual([...new Set(names)].sort(), [
    "heptagon",
    "hexagon",
    "octagon",
    "pentagon",
    "quadrilateral",
    "triangle",
  ]);
  // Drawn to scale: the corners give back the stated lengths.
  const sides = [7, 4, 6, 9, 5];
  const corners = cornersFromSides(sides);
  sides.forEach((s, i) => {
    const [a, b] = [corners[i]!, corners[(i + 1) % sides.length]!];
    assert.ok(Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - s) < 1e-6);
  });
});

test("comparing stories put the unknown in all three places, with both words", () => {
  for (const id of ["comparing-story-20", "comparing-story-100"]) {
    const seen = new Set(
      cases
        .get(id)!
        .map((p) => `${p.variant?.axes?.unknown}-${p.variant?.axes?.word}`),
    );
    assert.equal(seen.size, 6, [...seen].join(", "));
  }
});

test("the trend line is drawn with no marked point", () => {
  for (const p of cases.get("trend-line-equation")!) {
    const figure = p.public.figure;
    assert.ok(figure?.kind === "scene");
    const [plot] = figure.scene.elements;
    assert.ok(plot?.type === "graph" && plot.scatter?.fit);
    assert.equal(plot.points, undefined);
    assert.doesNotMatch(p.public.prompt, /\(/);
  }
});

test("shape properties are read from the corners", () => {
  const facts = (name: string) =>
    factsOf(shapes.find((s) => s.name === name)!.corners);
  assert.deepEqual(facts("square"), {
    sides: 4,
    parallel: 2,
    right: 4,
    equal: true,
  });
  assert.deepEqual(facts("right triangle"), {
    sides: 3,
    parallel: 0,
    right: 1,
    equal: false,
  });
  assert.deepEqual(facts("regular hexagon"), {
    sides: 6,
    parallel: 3,
    right: 0,
    equal: true,
  });
  assert.equal(facts("right kite").right, 2);
});
