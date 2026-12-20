import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import { generatedProblemSchema } from "../src/math/contracts";
import entries from "../src/content/discrete-mathematics.json";
import book from "../books/course-library/discrete.json";

test("Discrete Mathematics lessons, practice and editorial briefs stay paired", () => {
  const lessons = book.semesters.flatMap((s) =>
    s.units.flatMap((u) => u.lessons),
  );
  assert.deepEqual(
    Object.keys(entries),
    lessons.map((l) => l.title),
  );
  assert.equal(new Set(Object.values(entries).map((e) => e.id)).size, 24);
  for (const l of lessons) {
    const e = entries[l.title as keyof typeof entries];
    assert.equal(e.hints.length, l.tasks.length);
    assert.ok(e.brief && e.watch && e.hints.every(Boolean));
  }
});
test("Both targets of every discrete generator agree with independent solutions from visible givens", () => {
  const cases = [];
  for (const { id } of Object.values(entries)) {
    const targets = new Set(),
      prompts = new Set();
    for (let i = 0; i < 96; i++) {
      const seed = "discrete-" + i;
      const p = generateProblem(id, seed);
      generatedProblemSchema.parse(p);
      assert.deepEqual(generateProblem(id, seed), p);
      assert.ok(gradeAnswer(p, p.answer));
      assert.ok(!gradeAnswer(p, String(Number(p.answer) + 1)));
      targets.add(p.variant?.axes?.target);
      prompts.add(p.public.prompt);
      cases.push({ public: p.public, answer: p.answer });
    }
    assert.equal(targets.size, 2, id);
    assert.ok(prompts.size >= 12, id);
  }
  const result = spawnSync(
    "python3",
    [
      "-c",
      `
import sys,json
sys.path.insert(0,'scripts')
import discrete_mathematics_math_oracle as oracle
oracle.self_test()
for p in json.load(sys.stdin):
    try:
        oracle.review_problem(p)
    except Exception:
        print(p,file=sys.stderr)
        raise
`,
    ],
    { input: JSON.stringify(cases), encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
});
