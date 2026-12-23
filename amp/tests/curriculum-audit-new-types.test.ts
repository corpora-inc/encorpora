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
import {
  draw,
  factsOf,
  placed,
  shapes,
  turns,
} from "../src/math/shape-two-properties-practice";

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
    (p) =>
      /this ((?:7-sided )?[a-z]+) /.exec(
        `${p.public.prompt} `.replaceAll(/[?,]/g, " "),
      )?.[1] ?? [],
  );
  assert.deepEqual([...new Set(names)].filter((n) => n !== "figure").sort(), [
    "7-sided figure",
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
  const forms = (id: string) =>
    cases.get(id)!.map((p) => {
      const axes = p.variant!.axes!;
      return axes.form ?? `${axes.unknown}-${axes.word}`;
    });
  for (const id of ["comparing-story-20", "comparing-story-100"])
    assert.equal(new Set(forms(id)).size, 6, id);
  // Grade 1 meets the two forms left to grade 2, but seldom.
  const hard = (id: string) =>
    forms(id).filter((f) => f === "larger-fewer" || f === "smaller-more")
      .length / SEEDS;
  assert.ok(hard("comparing-story-20") < 0.22);
  assert.ok(hard("comparing-story-100") > 0.22);
});

test("the trend line is drawn with no marked point", () => {
  for (const p of cases.get("trend-line-equation")!) {
    const figure = p.public.figure;
    assert.ok(figure?.kind === "scene");
    const [plot] = figure.scene.elements;
    assert.ok(plot?.type === "graph" && plot.scatter?.fit);
    assert.equal(plot.points, undefined);
    // Labels a unit apart are hidden where the line crosses the axis.
    assert.ok(Array.isArray(plot.tick) && plot.tick[0] === 2);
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

test("a turned or flipped shape keeps every property and every mark", () => {
  // Corners are rounded after the turn, so equal sides differ in the sixth
  // decimal place. Every shape, at every turn and flip the type can draw.
  let drawn = 0;
  for (const shape of shapes) {
    const facts = factsOf(shape.corners);
    for (const degrees of turns)
      for (const flip of [1, -1] as const) {
        const corners = placed(shape.corners, degrees, flip);
        const where = `${shape.name} turned ${degrees}, flip ${flip}`;
        assert.deepEqual(factsOf(corners), facts, where);
        const marks = draw(corners).elements.map((e) => e.id ?? "");
        assert.equal(
          marks.filter((id) => id.startsWith("equal")).length,
          facts.equal ? facts.sides : 0,
          `equal side marks: ${where}`,
        );
        assert.equal(
          marks.filter((id) => id.startsWith("right")).length,
          facts.right,
          `right angle marks: ${where}`,
        );
        drawn++;
      }
  }
  assert.equal(drawn, shapes.length * turns.length * 2);
  // A problem that drew the regular pentagon unequal before the fix.
  const stale = generateProblem("shape-two-properties", "stale-9");
  assert.ok(stale.public.response.kind === "figure-choice");
  for (const option of stale.public.response.options) {
    const polygon = option.scene.elements.find((e) => e.type === "polygon");
    assert.ok(polygon?.type === "polygon");
    // Measured here, not by the type's own test for equal sides.
    const points = polygon.points;
    const lengths = points.map((p, i) => {
      const q = points[(i + 1) % points.length]!;
      return Math.hypot(q[0] - p[0], q[1] - p[1]);
    });
    const spread = Math.max(...lengths) - Math.min(...lengths);
    assert.ok(spread < 1e-4 || spread > 0.05, "never a near miss");
    const equal = spread < 1e-4;
    assert.equal(
      option.label.includes("All its sides are the same length."),
      equal,
      option.label,
    );
    assert.equal(
      option.scene.elements.filter((e) => e.id?.startsWith("equal")).length,
      equal ? points.length : 0,
      option.label,
    );
  }
});

/** How often a guesser is right who never reads the question: take the choice
 * whose parts come up most often among the choices, splitting ties. */
const commonPartScore = (problems: GeneratedProblem[]) =>
  problems.reduce((sum, p) => {
    const r = p.public.response;
    assert.ok(r.kind === "figure-choice");
    const parts = r.options.map((o) =>
      o.label.match(/(\d+ and a half|half a|\d+)( symbols?)? for/g)!,
    );
    const scores = parts.map((own) =>
      own.reduce(
        (n, v, i) => n + parts.filter((other) => other[i] === v).length,
        0,
      ),
    );
    const best = r.options.filter((_, i) => scores[i] === Math.max(...scores));
    return sum + (best.some((o) => o.id === p.answer) ? 1 / best.length : 0);
  }, 0) / problems.length;

test("the right graph is not the one that agrees most with the others", () => {
  for (const id of ["graph-from-table", "scaled-graph-from-table"]) {
    const score = commonPartScore(cases.get(id)!);
    assert.ok(score <= 0.35, `${id}: ${score.toFixed(2)}`);
  }
});

test("grade 3 polygons keep to grade 3 numbers", () => {
  let long = 0;
  for (const p of cases.get("polygon-perimeter")!) {
    assert.doesNotMatch(p.public.prompt, /heptagon/);
    const id = p.variant!.id;
    if (id === "equal-side") assert.ok(Number(p.answer) <= 10);
    if ((id === "add" || id === "missing") && p.public.figure?.kind === "scene")
      long += Number(
        p.public.figure.scene.elements.some(
          (e) => e.type === "polygon" && e.points.length >= 7,
        ),
      );
  }
  assert.ok(long <= 0.12 * SEEDS, `${long} long additions`);
});

test("equal fractions can have one half as the answer, with a real choice", () => {
  const halves = cases.get("equal-fraction-why")!.filter((p) => {
    const r = p.public.response;
    assert.ok(r.kind === "multi-part-choice");
    const options = r.blanks[0]!.options;
    assert.ok(options.length >= 3);
    const key = JSON.parse(p.answer).equal as string;
    return options.find((o) => o.id === key)!.label === "$\\frac{1}{2}$";
  });
  assert.ok(halves.length >= 5, `${halves.length} halves`);
});
