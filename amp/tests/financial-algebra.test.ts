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
    guide.benchmarks.map((b) => b.id),
    expected,
  );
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
      const scene = sceneSchema.parse(sample.walkthrough);
      const steps = scene.steps!;
      assert.ok(steps.length >= 2, task.id);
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
