import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { gradeAnswer, generateProblem } from "../src/math/engine";
import { generatedProblemSchema } from "../src/math/contracts";
import {
  productModels,
  quotientDrawIsLegal,
  quotientModels,
} from "../src/math/decimal-grid-operation-choice-practice";

test("0.6 times 0.4 and 1.44 divided by 4 match the model counts", () => {
  const product = productModels(6, 4);
  const byKind = Object.fromEntries(product.map((model) => [model.kind, model.squares]));
  assert.equal(byKind.overlap, 24);
  assert.equal(byKind.union, 76);
  assert.equal(byKind.place, 240);
  assert.equal(byKind.columns, 60);
  assert.equal(new Set(product.map((model) => model.squares)).size, 4);

  assert.equal(quotientDrawIsLegal(144, 4), true);
  const quotient = quotientModels(144, 4);
  assert.deepEqual(
    quotient.map((model) => [model.shaded, model.groups, model.groupSize]),
    [
      [144, 4, 36],
      [144, 36, 4],
      [44, 4, 11],
      [140, 4, 35],
    ],
  );
  // A dividend in tenths is misread as hundredths, not rounded to tenths.
  assert.equal(quotientDrawIsLegal(120, 4), true);
  assert.deepEqual(
    quotientModels(120, 4).map((model) => [model.shaded, model.groups, model.groupSize]),
    [
      [120, 4, 30],
      [120, 30, 4],
      [20, 4, 5],
      [12, 4, 3],
    ],
  );
  const groupValue = (model: (typeof quotient)[number]) => model.groupSize / 100;
  assert.equal(groupValue(quotient[0]!), 0.36);
  assert.ok(quotient.slice(1).every((model) => groupValue(model) !== 0.36));
});

test("every tenths pair has four distinct product models", () => {
  for (let a = 1; a <= 9; a++)
    for (let b = 1; b <= 9; b++) {
      const models = productModels(a, b);
      assert.equal(models.length, 4);
      assert.equal(new Set(models.map((model) => model.squares)).size, 4);
      assert.equal(models.filter((model) => model.kind === "overlap").length, 1);
      assert.ok(models.every((model) => model.kind === "overlap" || model.feedback));
    }
});

type Drawn = {
  type: string;
  id?: string;
  size?: number[];
  rows?: number;
  columns?: number;
  points?: [number, number][];
};

function area(element: Drawn): number {
  if (element.type === "rect" && element.size)
    return element.size[0]! * element.size[1]!;
  if (element.type === "array" && element.rows && element.columns)
    return element.rows * element.columns;
  if (element.type === "polygon" && element.points) {
    const p = element.points;
    const twice = p.reduce(
      (sum, [x, y], i) => sum + x * p[(i + 1) % p.length]![1] - p[(i + 1) % p.length]![0] * y,
      0,
    );
    return Math.round(Math.abs(twice) / 2);
  }
  return 0;
}

function namedArea(elements: readonly object[], prefix: string) {
  return elements
    .map((element) => element as Drawn)
    .filter((element) => element.id?.startsWith(prefix))
    .reduce((sum, element) => sum + area(element), 0);
}

function statedCount(label: string): number {
  const hundredths = label.match(/(\d+) hundredths/);
  assert.ok(hundredths, label);
  return Number(hundredths[1]);
}

test("operation-choice seeds agree with an independent count", () => {
  const cases = [];
  let products = 0;
  let quotients = 0;
  for (let i = 0; i < 200; i++) {
    const problem = generateProblem(
      "decimal-grid-operation-choice",
      `grid-op-${i}`,
    );
    generatedProblemSchema.parse(problem);
    assert.equal(problem.public.response.kind, "figure-choice");
    if (problem.public.response.kind !== "figure-choice") continue;
    const options = problem.public.response.options;
    assert.equal(options.length, 4);
    assert.equal(new Set(options.map((option) => option.label)).size, 4);
    options.forEach((option) => {
      const count = statedCount(option.label);
      const overlap = option.label.match(
        /^(\d+) columns? tinted one color and (\d+) rows? tinted another/,
      );
      if (overlap) {
        assert.equal(namedArea(option.scene.elements, "outline"), count);
        assert.equal(namedArea(option.scene.elements, "cols"), Number(overlap[1]) * 10);
        assert.equal(namedArea(option.scene.elements, "rows"), Number(overlap[2]) * 10);
        return;
      }
      const groups = option.label.match(
        /^(\d+) hundredths are shaded in (\d+) equal groups of (\d+)\.$/,
      );
      if (groups) {
        const packs = option.scene.elements
          .map((element) => element as Drawn)
          .filter((element) => element.id?.startsWith("pack"));
        if (packs.length) {
          assert.ok(packs.every((element) => element.columns === Number(groups[3])));
          assert.equal(
            packs.reduce((sum, element) => sum + (element.rows ?? 0), 0),
            Number(groups[2]),
          );
          assert.equal(
            packs.reduce((sum, element) => sum + area(element), 0),
            count,
          );
          return;
        }
        const totals = new Map<string, number>();
        for (const element of option.scene.elements.map((item) => item as Drawn)) {
          const id = element.id?.match(/^g(\d+)/);
          if (!id || area(element) === 0) continue;
          totals.set(id[1]!, (totals.get(id[1]!) ?? 0) + area(element));
        }
        assert.equal(totals.size, Number(groups[2]));
        assert.ok([...totals.values()].every((value) => value === Number(groups[3])));
        assert.equal(
          [...totals.values()].reduce((sum, value) => sum + value, 0),
          count,
        );
        return;
      }
      const drawn = option.scene.elements
        .map((element) => element as Drawn)
        .filter((element) => element.type === "rect" || element.type === "array")
        .reduce((sum, element) => sum + area(element), 0);
      assert.equal(drawn, count, option.label);
    });
    const product = problem.public.prompt.match(
      /^Which model shows 0\.(\d) × 0\.(\d)\?$/,
    );
    let correct = 0;
    if (product) {
      products++;
      const want = Number(product[1]) * Number(product[2]);
      for (const option of options) {
        const overlap = option.label.match(
          /^(\d+) columns? tinted one color and (\d+) rows? tinted another/,
        );
        const isAnswer = Boolean(
          overlap &&
            Number(overlap[1]) === Number(product[1]) &&
            Number(overlap[2]) === Number(product[2]) &&
            statedCount(option.label) === want,
        );
        if (isAnswer) {
          correct++;
          assert.equal(option.id, problem.answer);
        } else assert.notEqual(statedCount(option.label) === want && overlap, true);
      }
    } else {
      quotients++;
      const found = problem.public.prompt.match(
        /^Which model shows (\d+\.\d{2}) ÷ (\d+)\?$/,
      );
      assert.ok(found, problem.public.prompt);
      const dividend = Math.round(Number(found[1]) * 100);
      const k = Number(found[2]);
      const share = dividend / k;
      for (const option of options) {
        const groups = option.label.match(
          /^(\d+) hundredths are shaded in (\d+) equal groups of (\d+)\.$/,
        );
        assert.ok(groups, option.label);
        const shaded = Number(groups[1]);
        const count = Number(groups[2]);
        const size = Number(groups[3]);
        assert.equal(count * size, shaded);
        const isAnswer = shaded === dividend && count === k && size === share;
        if (isAnswer) {
          correct++;
          assert.equal(option.id, problem.answer);
        } else assert.notEqual(size / 100, share / 100);
      }
    }
    assert.equal(correct, 1);
    assert.equal(
      Object.keys(problem.choiceFeedback ?? {}).length,
      3,
    );
    assert.ok(gradeAnswer(problem, problem.answer));
    cases.push(problem);
  }
  assert.ok(products >= 40 && quotients >= 40, `${products} products, ${quotients} quotients`);
  const review = spawnSync(
    "python3",
    [
      "-c",
      `import json, sys
sys.path.insert(0, 'scripts')
import decimal_grid_operation_choice_math_oracle as oracle
assert oracle.self_test()['ok']
for problem in json.load(sys.stdin):
    assert oracle.review_problem(problem) == problem['answer']
print('200 operation models checked')`,
    ],
    { input: JSON.stringify(cases), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  assert.equal(review.status, 0, review.stderr || review.stdout || String(review.error));
});
