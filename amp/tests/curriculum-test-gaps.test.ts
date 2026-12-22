import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { problemLesson } from "../src/content/problem-lessons";
import { testGapMethods } from "../src/content/test-gap-methods";
import {
  generateProblem,
  gradeAnswer,
  templates,
  type GeneratedProblem,
} from "../src/math/engine";
import { testGapEntries, testGapProblem } from "../src/math/test-gaps";
import { agreement } from "../src/math/test-gaps/kit";
import { typographyIssues } from "./fixtures/math-typography";

/** Tasks from the released tests, on the types that nearly asked them. */
const SEEDS = 120;
const only = process.env.GAP_TYPES?.split(",");
const tasks = Object.entries(testGapEntries)
  .filter(([id]) => !only || only.includes(id))
  .flatMap(([id, e]) => e.tasks.map((task) => ({ id, task })));
const meta = (id: string) => templates.find((t) => t.id === id)!;
const cases = tasks.map(({ id, task }) => ({
  id,
  task,
  problems: Array.from({ length: SEEDS }, (_, i) =>
    testGapProblem(meta(id), `gap-${i}`, task)!,
  ),
}));

/** The best score of a guesser who looks only at the choices: ranks them by
 * `look`, highest or lowest, and splits ties. */
function looksScore(
  problems: GeneratedProblem[],
  look: (labels: string[]) => number[],
) {
  const score = (sign: number) =>
    problems.reduce((sum, p) => {
      const r = p.public.response;
      assert.ok(r.kind === "choice" || r.kind === "figure-choice");
      const values = look(r.options.map((o) => o.label)).map((v) => sign * v);
      const best = Math.max(...values);
      const ids = r.options.filter((_, i) => values[i] === best);
      return sum + (ids.some((o) => o.id === p.answer) ? 1 / ids.length : 0);
    }, 0) / problems.length;
  return Math.max(score(1), score(-1));
}

for (const { id, task, problems } of cases)
  test(`${id}: ${task} is varied, graded exactly and not known by its looks`, () => {
    const items = new Set(
      problems.map((p) =>
        JSON.stringify([
          p.public.prompt,
          p.public.figure,
          p.public.response.kind === "choice"
            ? p.public.response.options.map((o) => o.label).sort()
            : "",
        ]),
      ),
    );
    assert.ok(items.size >= 60, `${items.size} distinct items`);
    const answers = new Map<string, number>();
    for (const p of problems) {
      answers.set(p.answer, (answers.get(p.answer) ?? 0) + 1);
      assert.equal(gradeAnswer(p, p.answer), true, p.public.prompt);
      const r = p.public.response;
      if (r.kind === "choice" || r.kind === "figure-choice") {
        for (const o of r.options)
          if (o.id !== p.answer) {
            assert.equal(gradeAnswer(p, o.id), false);
            assert.ok(p.choiceFeedback?.[o.id], "each slip is named");
          }
        assert.equal(r.options.length, 4);
        const right = r.options.find((o) => o.id === p.answer)!.label;
        assert.ok(!p.hint.includes(right), `hint answers: ${p.hint}`);
      } else {
        const n = Number(p.answer);
        if (Number.isFinite(n))
          for (const wrong of [n + 1, n - 1])
            assert.equal(gradeAnswer(p, `${wrong}`), false);
        const printed: string[] = p.public.prompt.match(/\d+/g) ?? [];
        assert.ok(!printed.includes(p.answer), `printed: ${p.public.prompt}`);
        const hinted: string[] = p.hint.match(/\d+/g) ?? [];
        assert.ok(!hinted.includes(p.answer), p.hint);
      }
      for (const text of [p.public.prompt, p.hint, ...p.explanation])
        assert.deepEqual(typographyIssues(text), [], text);
    }
    assert.ok(Math.max(...answers.values()) <= 0.4 * SEEDS, "answers spread");
    const chosen = problems.filter((p) =>
      ["choice", "figure-choice"].includes(p.public.response.kind),
    );
    if (!chosen.length) return;
    const shared = looksScore(chosen, agreement);
    assert.ok(shared <= 0.42, `most or least shared parts: ${shared}`);
    if (chosen[0]!.public.response.kind !== "choice") return;
    const size = looksScore(chosen, (labels) => labels.map((l) => l.length));
    assert.ok(size <= 0.42, `longest or shortest: ${size}`);
  });

test("the independent checker derives every answer", () => {
  const run = spawnSync(
    "python3",
    [
      "-c",
      `
import json, sys
sys.path.insert(0, 'scripts')
import test_gap_oracle as oracle
for problem in json.load(sys.stdin):
    assert oracle.handles(problem['public']), problem['public']['prompt']
    try:
        oracle.review_problem(problem)
    except Exception as error:
        raise SystemExit(f"{problem['variant']['id']}: {error!r}\\n{json.dumps(problem)[:3000]}")
`,
    ],
    {
      cwd: fileURLToPath(new URL("../", import.meta.url)),
      input: JSON.stringify(cases.flatMap((c) => c.problems)),
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    },
  );
  assert.equal(run.status, 0, run.stderr);
});

test("each task has its own lesson, with an example of the task", () => {
  for (const { id, task, problems } of cases) {
    const method = testGapMethods[task];
    assert.ok(method, task);
    const p = problems[0]!;
    const lesson = problemLesson(
      id,
      "gap-lesson",
      p.public.prompt,
      p.public.response,
      p,
    );
    assert.equal(lesson.goal, method.goal);
    assert.equal(lesson.principle, method.principle);
    assert.notEqual(lesson.example.prompt, "");
    for (const text of [
      method.goal,
      method.intuition!,
      ...method.method,
      method.watch!,
      method.principle,
    ])
      assert.deepEqual(typographyIssues(text), [], text);
  }
});

/** SHA-256 of what each type drew before its tasks, from the commit before. */
const before = JSON.parse(
  readFileSync(
    new URL("./fixtures/test-gap-replay.json", import.meta.url),
    "utf8",
  ),
) as Record<string, { version: number; digest: string }>;
test("problems saved before the tasks replay exactly", () => {
  for (const id of new Set(tasks.map((t) => t.id))) {
    const { version, digest } = before[id]!;
    assert.equal(testGapEntries[id]!.since, version + 1);
    const hash = createHash("sha256");
    for (let i = 0; i < 40; i++)
      hash.update(JSON.stringify(generateProblem(id, `replay-${i}`, version)));
    assert.equal(hash.digest("hex"), digest, id);
  }
});

test("half of the draws are the type's earlier problems", () => {
  for (const id of new Set(tasks.map((t) => t.id))) {
    const drawn = Array.from({ length: 200 }, (_, i) =>
      generateProblem(id, `mix-${i}`),
    ).filter((p) =>
      testGapEntries[id]!.tasks.includes(p.variant?.axes?.clause ?? ""),
    ).length;
    assert.ok(drawn >= 70 && drawn <= 130, `${id}: ${drawn} of 200`);
  }
});
