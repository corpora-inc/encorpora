import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { polynomialModelFeatures } from "../src/math/polynomial-model-features-practice";
import { rationalModelFeatures } from "../src/math/rational-model-features-practice";
import { generateProblem } from "../src/math/engine";
import { methods } from "../src/content/problem-methods";
import { principles } from "../src/content/problem-principles";
import { lessons } from "../src/content/lessons";
import { publicationProblems } from "../src/content/publications";
import { typographyIssues, ownerContexts } from "./fixtures/math-typography";
import { fixedHint, unnamedGivens, revealsAnswer } from "./fixtures/hint-rules";

const ids = ["polynomial-model-features", "rational-model-features"];

test("model features use the production independent oracle dispatcher for every context and task", () => {
  const problems = [];
  for (const task of ["graph", "table", "sketch"] as const) {
    for (const context of ["box", "track"] as const)
      for (let i = 0; i < 20; i++)
        problems.push(
          polynomialModelFeatures.generate(`route:${i}`, { context, task })
            .problem,
        );
    for (const context of ["average-cost", "dose"] as const)
      for (let i = 0; i < 20; i++)
        problems.push(
          rationalModelFeatures.generate(`route:${i}`, { context, task })
            .problem,
        );
  }
  const run = spawnSync(
    "python3",
    [
      "-c",
      `
import json, runpy, sys
sys.path.insert(0, 'scripts')
review = runpy.run_path('scripts/independent-math-review.py')
problems = json.loads(sys.stdin.readline())
for problem in problems:
    public = problem['public']
    route = review['FAMILY_ORACLE_FOR'][public['templateId']]
    assert route.reviews_choice(public['templateId'], public['response']['kind'] == 'choice')
    assert review['solve'](public) == problem['answer']
    route.review_problem(problem)
print(len(problems))
`,
    ],
    {
      input: JSON.stringify(problems) + "\n",
      encoding: "utf8",
      timeout: 60_000,
    },
  );
  assert.equal(run.status, 0, run.stderr || String(run.error));
  assert.equal(Number(run.stdout), problems.length);
});

test("model feature lessons build twelve print problems and teach each task", () => {
  for (const id of ids) {
    const lesson = lessons.find((l) => l.templateIds.includes(id))!;
    assert.ok(lesson);
    const worksheet = publicationProblems(lesson);
    assert.equal(worksheet.length, 12);
    assert.ok(worksheet.every((p) => p.public.templateId === id));
    assert.deepEqual(
      new Set(worksheet.map((p) => p.variant?.axes?.task)),
      new Set(["graph", "table", "sketch"]),
    );
    assert.ok(methods[id]!.method.length >= 2);
    assert.ok(methods[id]!.watch);
    assert.ok(principles[id]);
  }
});

test("model feature teaching uses typeset mathematics and instance-specific hints", () => {
  for (const id of ids) {
    assert.equal(fixedHint(id), false);
    assert.equal(unnamedGivens(id), false);
    const texts: { owner: string; where: string; text: string }[] = [];
    const add = (text: string) =>
      texts.push({ owner: id, where: "model feature", text });
    for (let i = 0; i < 100; i++) {
      const p = generateProblem(id, `typography:${i}`);
      assert.equal(revealsAnswer(p, false), false);
      [
        p.public.prompt,
        p.hint,
        ...p.explanation,
        ...Object.values(p.choiceFeedback ?? {}),
      ].forEach(add);
      if (
        p.public.response.kind === "choice" ||
        p.public.response.kind === "figure-choice"
      )
        p.public.response.options.forEach((o) => add(o.label));
    }
    const method = methods[id]!;
    [
      method.goal,
      method.intuition!,
      ...method.method,
      method.watch!,
      principles[id]!,
    ].forEach(add);
    const lesson = lessons.find((l) => l.templateIds.includes(id))!;
    [
      lesson.summary,
      ...lesson.objectives,
      ...lesson.pitfalls,
      lesson.parentGuide,
      lesson.workedExample.prompt,
      ...lesson.workedExample.steps,
      lesson.workedExample.answer,
    ].forEach(add);
    [...lesson.sections, ...(lesson.closingSections ?? [])].forEach((s) =>
      s.paragraphs.forEach(add),
    );
    const context = ownerContexts(texts).get(id);
    const issues = texts.flatMap(({ text }) =>
      typographyIssues(text, context).map((issue) => `${issue.rule}: ${text}`),
    );
    assert.deepEqual([...new Set(issues)], []);
  }
});
