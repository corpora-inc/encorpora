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
    const step = 0.01;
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

test("the regression needs no regression command: small data, exact answers", () => {
  for (const p of samples.get("regression-fit-compute")!) {
    assert.doesNotMatch(p.public.prompt, /calculator|[Rr]ound/);
    const figure = p.public.figure;
    assert.ok(figure?.kind === "scene");
    const [table] = figure.scene.elements;
    assert.ok(table?.type === "lineTable");
    const [, , dx, dy] = table.rows.map((row) => row.slice(1).map(Number));
    const sum = (u: number[], v: number[]) =>
      u.reduce((s, t, i) => s + t * v[i]!, 0);
    const root = Math.sqrt(sum(dx!, dx!) * sum(dy!, dy!));
    assert.equal(root, Math.round(root), "the square root is a whole number");
    const [[a], , [r]] = JSON.parse(p.answer) as [string][];
    assert.ok(Math.abs(Number(a) - sum(dx!, dy!) / sum(dx!, dx!)) < 1e-9);
    assert.ok(Math.abs(Number(r) - sum(dx!, dy!) / root) < 1e-9);
  }
});

test("complex choices do not give the answer away by their common parts", () => {
  let score = 0;
  const problems = samples.get("complex-sum-difference")!;
  for (const p of problems) {
    const options = optionsOf(p);
    const parts = options.map((o) =>
      /^\$(-?\d+) ([+-] \d*i)\$$/.exec(o.label)!,
    );
    const scores = parts.map(
      ([, re, im]) =>
        parts.filter((q) => q[1] === re).length +
        parts.filter((q) => q[2] === im).length,
    );
    const best = options.filter((_, i) => scores[i] === Math.max(...scores));
    if (best.some((o) => o.id === p.answer)) score += 1 / best.length;
  }
  assert.ok(score / problems.length <= 0.3, `${score / problems.length}`);
});

test("the geometric sum is argued on display lines, with whole exponents", () => {
  const problems = samples.get("geometric-sum-derivation")!;
  for (const p of problems) {
    assert.match(
      p.public.prompt,
      /: \$\\begin\{aligned\}.+\\end\{aligned\}\$$/,
    );
    for (const text of [p.public.prompt, ...optionsOf(p).map((o) => o.label)])
      assert.doesNotMatch(
        text,
        /\^\d{2}/,
        "an exponent of two digits is braced",
      );
  }
  const reasons = new Set(
    problems.flatMap((p) =>
      /cancel|not-one/.test(p.variant!.id) ? [p.variant!.id] : [],
    ),
  );
  assert.equal(reasons.size, 6, "six different questions about reasons");
});

test("an event inside another is described by a sentence true of it", () => {
  for (const p of samples.get("event-relationship")!) {
    if (p.variant!.id.startsWith("possible"))
      assert.equal(p.variant!.id, "possible-inside");
    for (const o of optionsOf(p))
      assert.doesNotMatch(o.label, /whenever one happens/);
  }
});

test("a range rule with no number in front gets no multiplying step", () => {
  // A rule such as -(x - 3)^2 + 4 prints a minus sign, not the number -1.
  for (const p of samples.get("rule-domain-range")!)
    for (const text of [
      p.hint,
      ...p.explanation,
      ...Object.values(p.choiceFeedback ?? {}),
    ])
      assert.doesNotMatch(
        text,
        /[Mm]ultiplying by \$-?1\$|number in front, \$-?1\$/,
      );
});

test("every triangle order has its reverse among the choices", () => {
  for (const p of samples.get("triangle-side-angle-order")!) {
    const orders = optionsOf(p).map((o) => o.label.split(", "));
    for (const order of orders)
      assert.ok(
        orders.some((o) => o.join() === [...order].reverse().join()),
        p.public.seed,
      );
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
