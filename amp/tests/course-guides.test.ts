import test from "node:test";
import assert from "node:assert/strict";
import { runSolver } from "./fixtures/solver-input";
import { skills } from "../src/curriculum/catalog";
import { templates, generateProblem, gradeAnswer } from "../src/math/engine";
import { generatedProblemSchema } from "../src/math/contracts";
import { courseIndex, courses } from "../src/curriculum/courses";
import {
  isCourse,
  inCourse,
  courseQuery,
} from "../src/curriculum/course-filter";
import { selectionObjectives } from "../src/curriculum/selection";
import manifest from "../src/curriculum/course-index.json";
import { problemLesson } from "../src/content/problem-lessons";
import { lessons } from "../src/content/lessons";

const bySkill = new Map(skills.map((s) => [s.id, s]));
const byType = new Map(templates.map((t) => [t.id, t]));
const index = courseIndex();
test("course search and print use exactly the same native lesson lists", () => {
  assert.deepEqual(index, manifest, "Run npm run build:lesson-index");
  for (const [slug, guide] of Object.entries(courses)) {
    assert.ok(isCourse(slug));
    assert.equal(courseQuery(guide.title), slug);
    const ids: string[] = index[slug]!;
    assert.equal(new Set(ids).size, ids.length, slug);
    assert.deepEqual(
      new Set(guide.units.map((u) => u.semester)),
      new Set([1, 2]),
    );
    for (const u of guide.units) {
      assert.ok(
        u.templateIds.length &&
          u.review.length &&
          u.task &&
          u.solution &&
          u.rubric.length >= 2,
        u.title,
      );
      for (const id of u.review) assert.ok(bySkill.has(id), id);
    }
    assert.equal(
      new Set(guide.benchmarks.map((b) => b.id)).size,
      guide.benchmarks.length,
    );
    for (const b of guide.benchmarks) {
      assert.ok(b.goal && (b.templateIds.length || b.teacherEvidence), b.id);
      for (const id of b.templateIds)
        assert.ok(ids.includes(id), slug + " " + b.id + " " + id);
    }
    for (const id of ids) {
      assert.ok(inCourse(slug, id), id);
      assert.ok(byType.has(id), id);
      const lesson = problemLesson(id, "guide");
      assert.ok(lesson.method.length && lesson.example.steps.length, id);
      const p = generateProblem(id, "course-practice");
      assert.ok(gradeAnswer(p, p.answer), id);
    }
  }
  assert.equal(courses.discrete.benchmarks.length, 37);
  assert.equal(courses.aqr.benchmarks.length, 43);
  assert.equal(courses["financial-algebra"].benchmarks.length, 44);
  assert.deepEqual(
    new Set(
      courses["financial-algebra"].benchmarks
        .map((b) => b.id)
        .filter((id) => id.startsWith("MA.912.FL.")),
    ),
    new Set(
      [3, 6, 12, 6].flatMap((count, i) =>
        Array.from({ length: count }, (_, j) => `MA.912.FL.${i + 1}.${j + 1}`),
      ),
    ),
  );
});

test("new practice has selection weights and paths through actual prerequisites", () => {
  for (const type of templates.filter((t) => /^(pcx|aq|fa)-/.test(t.id))) {
    const slug = type.id.startsWith("fa-")
      ? "financial-algebra"
      : type.id.startsWith("aq-")
        ? "aqr"
        : "precalculus";
    assert.ok(index[slug]!.includes(type.id), type.id);
    assert.equal(
      selectionObjectives.filter((o) => o.skills.includes(type.skillId)).length,
      1,
      type.skillId,
    );
    const reached = new Set([type.skillId]);
    for (const key of reached) {
      const skill = bySkill.get(key);
      assert.ok(skill, key);
      for (const id of skill.prerequisites) reached.add(id);
    }
    assert.ok(
      [...reached].some((key) => bySkill.get(key)?.gradeBand === "K"),
      type.id,
    );
  }
});
for (const [prefix, module] of [
  ["aq-", "aqr"],
  ["fa-", "financial_algebra"],
  ["pcx-", "precalculus_extension"],
] as const) {
  test(
    module +
      " answers and worked examples agree with independent prompt solvers",
    () => {
      const checks = [];
      for (const t of templates.filter((t) => t.id.startsWith(prefix))) {
        const targets = new Set();
        const prompts = new Set();
        for (let i = 0; i < 64; i++) {
          const p = generateProblem(t.id, "course-" + i);
          generatedProblemSchema.parse(p);
          assert.ok(gradeAnswer(p, p.answer), t.id);
          assert.ok(!gradeAnswer(p, String(Number(p.answer) + 1)), t.id);
          assert.ok(
            p.hint && p.explanation.length && p.walkthrough?.steps?.length,
            t.id,
          );
          if (!i) assert.deepEqual(generateProblem(t.id, "course-0"), p);
          targets.add(p.variant?.axes?.target);
          prompts.add(p.public.prompt);
          checks.push({ public: p.public, answer: p.answer });
        }
        assert.ok(targets.size >= 2 && prompts.size >= 8, t.id);
        const e = lessons.find((l) =>
          l.templateIds.includes(t.id),
        )?.workedExample;
        assert.ok(e?.figure, t.id);
        checks.push({
          public: {
            templateId: t.id,
            prompt: e.prompt,
            figure: e.figure,
            response: { kind: "number" },
          },
          answer: e.answer,
        });
      }
      assert.ok(checks.length);
      const result = runSolver(
        "python3",
        [
          "-c",
          `
import sys,json
sys.path.insert(0,"scripts")
import ${module}_math_oracle as oracle
oracle.self_test()
cases=json.load(sys.stdin)
assert set(oracle.SUPPORTED)=={c["public"]["templateId"] for c in cases}
for case in cases:
    try: oracle.review_problem(case)
    except Exception:
        print(case["public"]["templateId"],case["public"]["prompt"],file=sys.stderr)
        raise
`,
        ],
        checks,
      );
      assert.equal(result.status, 0, result.stderr);
    },
  );
}
