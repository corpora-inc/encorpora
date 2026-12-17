import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { gradeAnswer, generateProblem } from "../src/math/engine";
import { generatedProblemSchema } from "../src/math/contracts";
import { selectModels } from "../src/math/decimal-product-models-select-practice";

test("0.3 times 0.8 keeps both orientations and rejects 0.4 times 0.6", () => {
  const models = selectModels(3, 8, 4, 6);
  const overlaps = models.filter((model) => model.kind === "overlap");
  assert.deepEqual(
    overlaps.map((model) => [model.left, model.right, model.squares]),
    [
      [3, 8, 24],
      [8, 3, 24],
      [4, 6, 24],
    ],
  );
  assert.equal(models.find((model) => model.kind === "union")!.squares, 86);
  assert.equal(models.find((model) => model.kind === "added")!.squares, 38);
});

test("product-select seeds keep exactly the asked factor pair", () => {
  const cases = [];
  for (let i = 0; i < 200; i++) {
    const problem = generateProblem("decimal-product-models-select", `product-select-${i}`);
    generatedProblemSchema.parse(problem);
    assert.equal(problem.public.response.kind, "multi-select");
    if (problem.public.response.kind !== "multi-select") continue;
    const prompt = problem.public.prompt.match(
      /^Select the 2 models that show 0\.(\d) × 0\.(\d) = 0\.(\d{2})\.$/,
    );
    assert.ok(prompt);
    const a = Number(prompt[1]);
    const b = Number(prompt[2]);
    assert.equal(Number(prompt[3]), a * b);
    const scene = problem.public.figure;
    assert.equal(scene?.kind, "scene");
    if (scene?.kind !== "scene") continue;
    // Read each lettered grid from its rectangles; no caption names a model.
    const byLetter = new Map<string, Record<string, { at?: number[]; size?: number[]; text?: string; type: string }>>();
    for (const element of scene.scene.elements) {
      const id = element.id ?? "";
      assert.match(id, /^[A-E]/);
      const parts = byLetter.get(id[0]!) ?? {};
      parts[id.slice(1)] = element as never;
      byLetter.set(id[0]!, parts);
    }
    assert.equal(byLetter.size, 5);
    const chosen = new Set<string>();
    for (const [letter, parts] of byLetter) {
      assert.equal(parts.name?.text, letter);
      assert.equal(parts.lines?.type, "path");
      const outline = parts.outline;
      if (!outline) continue;
      const columns = outline.size![0]!;
      const rows = outline.size![1]!;
      assert.deepEqual(parts.cols?.size, [columns, 10]);
      assert.deepEqual(parts.rows?.size, [10, rows]);
      if (
        (columns === a && rows === b) ||
        (columns === b && rows === a)
      )
        chosen.add(`Model ${letter}`);
      else assert.notDeepEqual([columns, rows].sort(), [a, b].sort());
    }
    const note = scene.scene.note ?? "";
    assert.doesNotMatch(note, /\d+ hundredths|0\.\d/);
    assert.equal(chosen.size, 2);
    const answer = new Set(JSON.parse(problem.answer) as string[]);
    const labels = new Set(
      problem.public.response.options
        .filter((option) => answer.has(option.id))
        .map((option) => option.label),
    );
    assert.deepEqual(labels, chosen);
    assert.equal(problem.public.response.options.length, 5);
    assert.ok(gradeAnswer(problem, problem.answer));
    cases.push(problem);
  }
  const review = spawnSync(
    "python3",
    [
      "-c",
      `import json, sys
sys.path.insert(0, 'scripts')
import decimal_product_models_select_math_oracle as oracle
assert oracle.self_test()['ok']
for problem in json.load(sys.stdin):
    assert oracle.review_problem(problem) == problem['answer']
print('200 product selections checked')`,
    ],
    { input: JSON.stringify(cases), encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
  );
  assert.equal(review.status, 0, review.stderr || review.stdout || String(review.error));
});
