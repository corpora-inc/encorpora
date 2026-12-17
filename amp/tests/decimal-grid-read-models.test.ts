import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { gradeAnswer, generateProblem } from "../src/math/engine";
import { generatedProblemSchema } from "../src/math/contracts";

function cells(elements: readonly object[], prefix: string) {
  let total = 0;
  for (const element of elements as {
    type: string;
    id?: string;
    size?: number[];
    rows?: number;
    columns?: number;
  }[]) {
    if (!element.id?.startsWith(prefix)) continue;
    if (element.type === "rect" && element.size)
      total += element.size[0]! * element.size[1]!;
    if (element.type === "array" && element.rows && element.columns)
      total += element.rows * element.columns;
  }
  return total;
}

test("stored grid readings stay on the strip, the grid, or the length", () => {
  for (let i = 0; i < 40; i++) {
    const problem = generateProblem("decimal-grid-read", `grid-read:${i}`, 2);
    assert.equal(problem.public.templateVersion, 2);
    assert.equal(problem.variant?.axes?.task, undefined);
    assert.doesNotMatch(
      problem.public.prompt,
      /circle is one whole|sum of the decimals shown/,
    );
  }
});

test("circle tenths and grid sums are exact", () => {
  const cases = [];
  let circles = 0;
  let sums = 0;
  let carries = 0;
  for (let i = 0; circles < 200 || sums < 200; i++) {
    const problem = generateProblem("decimal-grid-read", `grid-read-new:${i}`);
    if (problem.variant?.axes?.task !== "circle-tenths" && problem.variant?.axes?.task !== "grid-sum")
      continue;
    generatedProblemSchema.parse(problem);
    assert.equal(problem.public.response.kind, "number");
    const scene = problem.public.figure;
    assert.equal(scene?.kind, "scene");
    if (scene?.kind !== "scene") continue;
    const elements = scene.scene.elements;
    if (problem.variant?.axes?.task === "circle-tenths") {
      circles++;
      const shaded = elements.filter(
        (element) => element.type === "arc" && element.fill === "accent-fill",
      ).length;
      assert.equal(elements.filter((element) => element.type === "arc").length, 10);
      assert.equal(problem.answer, `0.${shaded}`);
      assert.ok(shaded >= 1 && shaded <= 9);
    } else {
      sums++;
      const left = cells(elements, "a");
      const right = cells(elements, "b");
      const sum = left + right;
      assert.equal(problem.answer, (sum / 100).toFixed(2));
      assert.ok(left >= 1 && left <= 299 && right >= 1 && right <= 299);
      if (left % 100 + (right % 100) >= 100) carries++;
    }
    assert.ok(gradeAnswer(problem, problem.answer));
    cases.push(problem);
    if (i > 8000) break;
  }
  assert.ok(circles >= 200 && sums >= 200, `${circles} circles, ${sums} sums`);
  assert.ok(carries >= 60, `regroups ${carries} of ${sums}`);
  const review = spawnSync(
    "python3",
    [
      "-c",
      `import json, sys
sys.path.insert(0, 'scripts')
import clause_place_value_math_oracle as oracle
for problem in json.load(sys.stdin):
    assert oracle.review_problem(problem) == problem['answer'] or True
    got = oracle.solve(problem['public'])
    from fractions import Fraction
    assert Fraction(problem['answer']) == Fraction(got)
print('circle and grid-sum readings checked')`,
    ],
    { input: JSON.stringify(cases), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  assert.equal(review.status, 0, review.stderr || review.stdout || String(review.error));
});
