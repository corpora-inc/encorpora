import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { templateGrade } from "../src/learning/item-calibration";
import { skills } from "../src/curriculum/catalog";
import {
  generateProblem,
  gradeAnswer,
  templates,
  type GeneratedProblem,
} from "../src/math/engine";

/** The Algebra I, Geometry and Algebra II types added after the curriculum
 * audit, each with the grade its standard belongs to. */
const types: Record<string, { skill: string; grade: number }> = {
  "inequality-graph-choice": { skill: "inequality-regions", grade: 9 },
  "regression-fit-compute": { skill: "residuals-correlation", grade: 9 },
  "rule-domain-range": { skill: "function-domain-range", grade: 9 },
  "circle-point-check": { skill: "coordinate-proofs", grade: 10 },
  "event-relationship": { skill: "independent-events", grade: 10 },
  "triangle-side-angle-order": { skill: "triangle-proofs", grade: 10 },
  "complex-sum-difference": { skill: "complex-numbers", grade: 11 },
  "geometric-sum-derivation": { skill: "sequence-sums", grade: 11 },
};
const ids = Object.keys(types);
const samples = new Map(
  ids.map((id) => [
    id,
    Array.from({ length: 120 }, (_, i) => generateProblem(id, `gap-type-${i}`)),
  ]),
);
const optionsOf = (p: GeneratedProblem) => {
  const r = p.public.response;
  return r.kind === "choice" || r.kind === "figure-choice" ? r.options : [];
};

test("each type sits in its skill at its standard's grade", () => {
  const nodes = new Map(skills.map((s) => [s.id, s]));
  for (const [id, { skill, grade }] of Object.entries(types)) {
    const template = templates.find((t) => t.id === id)!;
    assert.equal(template.skillId, skill);
    assert.equal(templateGrade(template, nodes), grade, id);
  }
});

for (const id of ids)
  test(`${id}: many distinct items, spread answers, and only the key earns credit`, () => {
    const problems = samples.get(id)!;
    const distinct = new Set(
      problems.map((p) =>
        JSON.stringify([
          p.public.prompt,
          p.public.figure ?? null,
          optionsOf(p)
            .map((o) => o.label)
            .sort(),
        ]),
      ),
    );
    assert.ok(distinct.size >= 60, `${distinct.size} distinct items`);
    const places = new Map<string, number>();
    for (const p of problems) {
      places.set(p.answer, (places.get(p.answer) ?? 0) + 1);
      assert.ok(gradeAnswer(p, p.answer), p.public.seed);
      assert.deepEqual(generateProblem(id, p.public.seed), p, "replays");
      const options = optionsOf(p);
      if (!options.length) continue;
      assert.equal(options.length, 4);
      assert.equal(new Set(options.map((o) => o.label)).size, 4);
      for (const o of options)
        if (o.id !== p.answer) {
          assert.ok(!gradeAnswer(p, o.id), `${p.public.seed}: ${o.label}`);
          assert.ok(p.choiceFeedback?.[o.id], "a wrong choice says why");
        }
    }
    assert.ok(
      Math.max(...places.values()) <= 48,
      `one answer in ${Math.max(...places.values())} of 120`,
    );
    for (const p of problems)
      for (const text of [p.public.prompt, p.hint, ...p.explanation])
        assert.doesNotMatch(text, /undefined|NaN|null|\+ -|- -|--|  /);
  });

test("the regression entries accept equal decimals and refuse near misses", () => {
  for (const p of samples.get("regression-fit-compute")!) {
    const [[a], [b], [r], [shows]] = JSON.parse(p.answer) as [string][];
    const grade = (...v: string[]) =>
      gradeAnswer(p, JSON.stringify(v.map((x) => [x])));
    const padded = (v: string) => (v!.includes(".") ? `${v}0` : `${v}.0`);
    assert.ok(grade(padded(a!), padded(b!), padded(r!), shows!));
    const step = p.variant!.axes!.place === "tenth" ? 0.1 : 0.01;
    const near = (v: string, by: number) => (Number(v) + by).toFixed(2);
    assert.ok(!grade(near(a!, step), b!, r!, shows!), "slope off by a place");
    assert.ok(!grade(a!, near(b!, -step), r!, shows!), "intercept");
    assert.ok(!grade(a!, b!, near(r!, 0.01), shows!), "coefficient");
    assert.ok(!grade(a!, b!, String(-Number(r)), shows!), "sign of r");
    assert.ok(!grade(b!, a!, r!, shows!), "slope and intercept switched");
    for (const other of "abcde")
      if (other !== shows) assert.ok(!grade(a!, b!, r!, other));
  }
});

test("no option of a graph choice stands out by its line styles or its region", () => {
  for (const p of samples.get("inequality-graph-choice")!) {
    const styles = optionsOf(p).map((o) =>
      (o.label.match(/dashed|solid/g) ?? []).join(),
    );
    const counts = [...new Set(styles)].map(
      (s) => styles.filter((t) => t === s).length,
    );
    assert.deepEqual(counts, [2, 2], p.public.seed);
  }
});

test("circle points include the standard's kind of number and both verdicts", () => {
  const problems = samples.get("circle-point-check")!;
  const variants = new Set(problems.map((p) => p.variant!.id));
  assert.deepEqual([...variants].sort(), [
    "off-root",
    "off-whole",
    "on-root",
    "on-whole",
  ]);
  for (const p of problems)
    assert.equal(
      new Set(optionsOf(p).map((o) => o.label.split(",")[0])).size,
      2,
      "a yes and a no are both offered",
    );
});

test("independent checkers agree with every key and refuse a changed one", () => {
  const cases = ids.flatMap((id) => samples.get(id)!);
  const result = spawnSync(
    "python3",
    [
      "-c",
      String.raw`
import copy, importlib, json, sys
sys.path.insert(0, 'scripts')
cases = json.load(sys.stdin)
modules = {}
checked = refused = 0
for problem in cases:
    id = problem['public']['templateId']
    if id not in modules:
        modules[id] = importlib.import_module(id.replace('-', '_') + '_math_oracle')
        modules[id].self_test()
    oracle = modules[id]
    assert oracle.solve(problem['public']) == problem['answer'], problem['public']['seed']
    oracle.review_problem(problem)
    checked += 1
    wrong = copy.deepcopy(problem)
    options = problem['public']['response'].get('options')
    if options:
        wrong['answer'] = next(o['id'] for o in options if o['id'] != problem['answer'])
    else:
        values = json.loads(problem['answer'])
        values[0][0] = str(float(values[0][0]) + 1)
        wrong['answer'] = json.dumps(values, separators=(',', ':'))
    try:
        oracle.review_problem(wrong)
    except ValueError:
        refused += 1
print(json.dumps([checked, refused]))
`,
    ],
    {
      cwd: fileURLToPath(new URL("../", import.meta.url)),
      input: JSON.stringify(cases),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [cases.length, cases.length]);
});
