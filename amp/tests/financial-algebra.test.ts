import { readFileSync } from "node:fs";
import {
  financialCoursePages,
  moneyGroups,
} from "../src/curriculum/financial-evidence";
import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { family, tasks } from "../src/families/financial-algebra";
import { guide, newSkills } from "../src/curriculum/financial-algebra";
import { layoutScene, sceneSchema } from "../src/math/scene";
import { missingTargets, visibleSteps } from "../src/math/scene/timeline";

test("both semesters have independent entry points and a gap-free FL crosswalk", () => {
  const ids = guide.units.flatMap((u) => u.templateIds);
  assert.equal(ids.length, new Set(ids).size);
  const expected = [3, 6, 12, 6].flatMap((n, i) =>
    Array.from({ length: n }, (_, j) => `MA.912.FL.${i + 1}.${j + 1}`),
  );
  assert.deepEqual(
    new Set(guide.benchmarks.map((b) => b.id)),
    new Set([...expected, ...financialCoursePages.keys()]),
  );
  assert.equal(financialCoursePages.size, 39);
  assert.equal(guide.benchmarks.length, 44);
  assert.equal(
    [...financialCoursePages.keys()].filter((id) => id.includes(".FL.")).length,
    22,
  );
  assert.equal(moneyGroups.length, 4);
  assert.equal(new Set(moneyGroups.flat()).size, moneyGroups.flat().length);
  for (const id of moneyGroups.flat()) assert.ok(ids.includes(id), id);
  for (const b of guide.benchmarks) {
    assert.ok(b.templateIds.length && b.teacherEvidence, b.id);
    for (const id of b.templateIds) assert.ok(ids.includes(id), id);
  }
  for (const task of tasks) {
    assert.ok(ids.includes(task.id), task.id);
    assert.ok(
      guide.benchmarks.some((b) => b.templateIds.includes(task.id)),
      task.id,
    );
    assert.ok(task.video && task.coach, task.id);
  }
  for (const semester of [1, 2]) {
    const templates = new Set(
      guide.units
        .filter((u) => u.semester === semester)
        .flatMap((u) => u.templateIds),
    );
    const skills = new Set(
      tasks.filter((t) => templates.has(t.id)).map((t) => t.skill),
    );
    for (const skill of newSkills.filter((s) => skills.has(s.id))) {
      for (const prereq of skill.prerequisites) {
        if (newSkills.some((s) => s.id === prereq))
          assert.ok(skills.has(prereq), skill.id);
      }
    }
  }
});

test("visible cash flows independently determine the answers to both variants", () => {
  const rows = [];
  for (const t of tasks) {
    const seen = new Set();
    for (let i = 0; i < 32; i++) {
      const {
        public: visible,
        answer,
        hint,
        explanation,
        variant,
      } = family.practice.generate(t.id, "audit-" + i);
      assert.ok(!("walkthrough" in visible), t.id);
      assert.ok(!("answer" in visible), t.id);
      assert.ok(Number.isSafeInteger(Number(answer)), visible.prompt);
      const text = [visible.prompt, hint, ...explanation].join("\n");
      assert.doesNotMatch(text, /\b1\$? dollars\b|undefined|NaN|#\{/);
      seen.add(variant?.axes?.target);
      rows.push({ public: visible, answer });
    }
    assert.deepEqual(seen, new Set(t.targets), t.id);
  }
  const result = spawnSync(
    "python3",
    [
      "-B",
      "-c",
      `
import json,sys
sys.path.insert(0, "scripts")
import financial_algebra_math_oracle as oracle
oracle.self_test()
rows = json.load(sys.stdin)
assert oracle.SUPPORTED == {p["public"]["templateId"] for p in rows}
for row in rows:
    oracle.review_problem(row)
    try:
        oracle.review_problem(dict(row, answer=str(int(row["answer"])+1)))
    except ValueError:
        pass
    else:
        raise AssertionError(row)
`,
    ],
    { input: JSON.stringify(rows), encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
});

test("worked ledgers fit small screens and reveal their cells only during the solution", () => {
  for (const task of tasks)
    for (const alt of [false, true]) {
      const sample = task.make((_, hi) => hi, alt);
      assert.equal(Boolean(sample.figure), Boolean(task.document), task.id);
      assert.ok((sample.walkthrough.steps?.length ?? 0) >= 2, task.id);
      if (sample.figure)
        assert.equal(sample.figure.scene.steps?.length ?? 0, 0, task.id);
      for (const raw of [sample.walkthrough, sample.figure?.scene]) {
        if (!raw) continue;
        const scene = sceneSchema.parse(raw);
        const steps = scene.steps ?? [];
        assert.deepEqual(visibleSteps(steps, "hint"), [], task.id);
        for (const width of [272, 360]) {
          const layout = layoutScene({ ...scene, width }, { reveal: true });
          assert.deepEqual(layout.dropped, [], task.id);
          assert.deepEqual(missingTargets(layout, steps), [], task.id);
          const labels = layout.items.filter((i) => i.k === "text");
          for (const [i, item] of labels.entries()) {
            const a = item.box;
            assert.ok(
              a.x0 >= 0 &&
                a.y0 >= 0 &&
                a.x1 <= layout.width &&
                a.y1 <= layout.height,
              task.id + " clips " + item.id,
            );
            for (const other of labels.slice(i + 1)) {
              const b = other.box;
              assert.ok(
                a.x1 <= b.x0 || a.x0 >= b.x1 || a.y1 <= b.y0 || a.y0 >= b.y1,
                task.id + " overlaps " + item.id + " and " + other.id,
              );
            }
          }
        }
      }
    }
});

test("the amortization illustration carries the first balance into month two", () => {
  const task = tasks.find((t) => t.id === "fa-amortization")!;
  for (let i = 0; i < 40; i++) {
    const problem = family.practice.generate(task.id, "schedule-" + i);
    const [principal, rate, payment] = problem.public.prompt
      .match(/\d+/g)!
      .map(Number);
    const table = problem.walkthrough!.elements.find(
      (el) => el.type === "table",
    );
    assert.ok(table && table.type === "table");
    let balance = principal;
    for (const { cells } of table.rows) {
      const interest = (rate * balance) / 100;
      balance += interest - payment;
      assert.deepEqual(cells, [interest, payment - interest, balance]);
    }
    assert.equal(table.rows.length, 2);
  }
});

function readRows(file: string) {
  return readFileSync(
    new URL("../docs/financial-algebra/" + file, import.meta.url),
    "utf8",
  )
    .trimEnd()
    .split("\n")
    .slice(1)
    .map((line) => line.split("\t"));
}

test("component and released-item evidence names actual classroom tasks and source pages", () => {
  const components = readRows("components.tsv");
  const byId = new Map(guide.benchmarks.map((b) => [b.id, b]));
  assert.equal(components.length, byId.size);
  assert.deepEqual(new Set(components.map(([id]) => id)), new Set(byId.keys()));
  for (const [id, page, strand, type, check, evidence, rule] of components) {
    assert.equal(page, String(financialCoursePages.get(id) ?? ""), id);
    assert.equal(Boolean(strand), id.includes(".FL."), id);
    assert.ok(byId.get(id)?.templateIds.includes(type), id + " " + type);
    assert.ok(check && evidence && rule, id);
  }
  const all = guide.units.flatMap((u) => u.templateIds);
  for (const [source, item, operation, id, transfer] of readRows(
    "assessment.tsv",
  )) {
    assert.ok(source && item && operation && transfer);
    assert.ok(all.includes(id), source + " " + item + " " + id);
  }
});

test("a changed invoice quantity must invalidate the matching worked answer", () => {
  const task = tasks.find((t) => t.id === "fa-invoice")!;
  const sample = task.make((lo) => lo, false);
  const result = spawnSync(
    "python3",
    [
      "-B",
      "-c",
      `
import json,sys
sys.path.insert(0,"scripts")
import financial_algebra_math_oracle as solver
public=json.load(sys.stdin)
answer=solver.solve(public)
rows=public["figure"]["scene"]["elements"][0]["rows"]
rows[0]["cells"][0]+=1
assert solver.solve(public)==answer+rows[0]["cells"][1]
`,
    ],
    {
      input: JSON.stringify({
        templateId: task.id,
        prompt: sample.prompt,
        figure: sample.figure,
        response: { kind: "number" },
      }),
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 0, result.stderr);
});

test("the spreadsheet lab and its four what-if examples reconcile to the teacher keys", () => {
  const result = spawnSync(
    "python3",
    [
      "-B",
      "-c",
      `
import ast,csv,operator
from fractions import Fraction
with open("docs/financial-algebra/financial-lab.csv",encoding="utf8") as f:
    rows=list(csv.reader(f))
assert len(rows)==35 and all(len(row)==4 for row in rows)
operations={ast.Add:operator.add,ast.Sub:operator.sub,ast.Mult:operator.mul,ast.Div:operator.truediv}
def calc(changes):
    values={"C30":Fraction(rows[29][2])}
    def parse(node):
        if isinstance(node,ast.Constant):
            return Fraction(node.value)
        if isinstance(node,ast.Name):
            return values[node.id]
        assert isinstance(node,ast.BinOp)
        return operations[type(node.op)](parse(node.left),parse(node.right))
    for i,(_,v,*_) in enumerate(rows,1):
        if v:
            values["B"+str(i)]=Fraction(changes[i]) if i in changes else parse(ast.parse(v.lstrip("="),mode="eval").body)
    return [values["B"+str(i)] for i in (7,8,15,16,17,23,25,26,34,35)]
assert calc({})==[440,22,875,475,400,90,280,Fraction(9000,280),15000,15600]
assert calc({1:10,3:10,13:325,20:"2.5",31:"6.5"})==[460,23,875,575,300,45,240,Fraction(4500,240),15000,15000]
`,
    ],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
});
