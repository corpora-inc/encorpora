import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { gradeAnswer, generateProblem } from "../src/math/engine";
import { generatedProblemSchema } from "../src/math/contracts";
import {
  hundredthLines,
  shadedCards,
  tenthLines,
} from "../src/math/decimal-model-choose-practice";

test("0.7 is 7 tenths from 0 on a line cut into 10", () => {
  const lines = tenthLines(7);
  assert.equal(lines[0]!.cents, 70);
  assert.deepEqual(
    lines.map((line) => line.cents),
    [70, 30, (7 / 12) * 100, 700],
  );
  assert.equal(new Set(lines.map((line) => line.cents)).size, 4);
});

function shown(scene: { elements: readonly object[] }): number {
  const elements = scene.elements as {
    type: string;
    id?: string;
    fill?: string;
    size?: number[];
    marks?: { at: number }[];
  }[];
  const line = elements.find((element) => element.type === "numberLine");
  if (line?.marks?.[0]) return line.marks[0].at;
  const strips = elements.filter(
    (element) => element.id?.startsWith("t") && element.fill === "accent-fill",
  );
  if (strips.length)
    return (
      strips.length / elements.filter((element) => element.id?.startsWith("t")).length
    );
  const grids = elements.filter(
    (element) => element.id?.startsWith("h") && element.type === "rect",
  );
  if (grids.length)
    return (
      grids.reduce((sum, element) => sum + element.size![0]! * element.size![1]!, 0) /
      100
    );
  throw new Error("no model");
}

test("every shaded model has three distinct wrong readings", () => {
  for (const cents of [10, 20, 30, 40, 60, 70, 80, 90])
    assert.equal(new Set(shadedCards(cents).map((card) => card.cents)).size, 4);
  for (let tens = 1; tens <= 9; tens++)
    for (let ones = 1; ones <= 9; ones++) {
      const cards = shadedCards(tens * 10 + ones);
      assert.equal(new Set(cards.map((card) => card.cents)).size, 4);
      // No wrong grid is a square or two from the answer's grid.
      assert.ok(
        cards
          .slice(1)
          .every(
            (card) =>
              card.label.startsWith("A strip") ||
              Math.abs(card.cents - cards[0]!.cents) > 2,
          ),
      );
    }
  for (let k = 1; k <= 9; k++) {
    if (k === 5) continue;
    for (const lines of [tenthLines(k), hundredthLines(k)])
      assert.equal(new Set(lines.map((line) => line.cents)).size, 4);
  }
});

test("model-choice seeds show the stated decimal exactly once", () => {
  const cases = [];
  const kinds = new Set<string>();
  for (let i = 0; i < 240; i++) {
    const problem = generateProblem("decimal-model-choose", `model-choose-${i}`);
    generatedProblemSchema.parse(problem);
    assert.equal(problem.public.response.kind, "figure-choice");
    if (problem.public.response.kind !== "figure-choice") continue;
    const asked = problem.public.prompt.match(/ (0\.\d{1,2})\?$/);
    assert.ok(asked, problem.public.prompt);
    const target = Number(asked[1]);
    kinds.add(problem.public.prompt.slice(0, 24));
    const options = problem.public.response.options;
    assert.equal(options.length, 4);
    assert.equal(new Set(options.map((option) => option.label)).size, 4);
    const hits = options.filter(
      (option) => Math.abs(shown(option.scene) - target) < 1e-9,
    );
    assert.equal(hits.length, 1, problem.public.prompt);
    assert.equal(hits[0]!.id, problem.answer);
    assert.equal(Object.keys(problem.choiceFeedback ?? {}).length, 3);
    assert.ok(gradeAnswer(problem, problem.answer));
    cases.push(problem);
  }
  assert.ok(kinds.size >= 2, [...kinds].join(" | "));
  const review = spawnSync(
    "python3",
    [
      "-c",
      `import json, sys
sys.path.insert(0, 'scripts')
import decimal_model_choose_math_oracle as oracle
assert oracle.self_test()['ok']
for problem in json.load(sys.stdin):
    assert oracle.review_problem(problem) == problem['answer']
print('240 decimal models checked')`,
    ],
    { input: JSON.stringify(cases), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  assert.equal(review.status, 0, review.stderr || review.stdout || String(review.error));
});
