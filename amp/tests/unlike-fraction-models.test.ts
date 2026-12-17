import test from "node:test";
import assert from "node:assert/strict";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import {
  reduced,
  wrongDifferences,
} from "../src/math/unlike-fraction-models";

const SEEDS = 200;

test("two shaded bars subtract to the keyed fraction and reject the usual slips", () => {
  assert.equal(reduced(7 * 4 - 1 * 8, 8 * 4), "5/8");
  assert.equal(reduced(3 * 6 - 1 * 4, 4 * 6), "7/12");
  for (const [n, d] of wrongDifferences(7, 8, 1, 4))
    assert.notEqual(reduced(Math.abs(n), d), "5/8");
  for (const [n, d] of wrongDifferences(3, 4, 1, 6))
    assert.notEqual(reduced(Math.abs(n), d), "7/12");

  let models = 0;
  let topLarger = 0;
  let nonMultiple = 0;
  const answers = new Set<string>();
  for (let i = 0; i < SEEDS; i++) {
    const seed = `bars:${i}`;
    const problem = generateProblem("unlike-fraction-difference", seed);
    const v1 = generateProblem("unlike-fraction-difference", seed, 1);
    assert.equal(v1.public.figure, undefined);
    assert.match(v1.public.prompt, /^Find \d+\/\d+ − \d+\/\d+\.$/);
    assert.equal(v1.public.id, problem.public.id);
    if (problem.variant?.id !== "two-models") continue;
    models++;
    const figure = problem.public.figure;
    assert.equal(figure?.kind, "scene");
    if (figure?.kind !== "scene") continue;
    const rects = figure.scene.elements.filter((e) => e.type === "rect");
    assert.ok(rects.every((e) => e.type === "rect" && e.stroke === "ink"));
    const byRow = new Map<number, { shaded: number; parts: number }>();
    for (const rect of rects) {
      if (rect.type !== "rect") continue;
      const y = rect.at[1];
      const row = byRow.get(y) ?? { shaded: 0, parts: 0 };
      row.parts += 1;
      if (rect.fill !== "paper") row.shaded += 1;
      byRow.set(y, row);
    }
    const [top, bottom] = [...byRow.entries()]
      .sort((p, q) => q[0] - p[0])
      .map(([, row]) => row);
    assert.ok(top && bottom);
    const answer = reduced(
      Math.abs(top.shaded * bottom.parts - bottom.shaded * top.parts),
      top.parts * bottom.parts,
    );
    assert.equal(problem.answer, answer);
    assert.equal(gradeAnswer(problem, answer), true);
    const unreduced = `${Math.abs(top.shaded * bottom.parts - bottom.shaded * top.parts)}/${top.parts * bottom.parts}`;
    assert.equal(gradeAnswer(problem, unreduced), true);
    for (const [n, d] of wrongDifferences(
      top.shaded,
      top.parts,
      bottom.shaded,
      bottom.parts,
    ))
      if (d > 0)
        assert.equal(gradeAnswer(problem, reduced(Math.abs(n), d)), false, seed);
    if (top.shaded * bottom.parts > bottom.shaded * top.parts) topLarger++;
    if (top.parts % bottom.parts !== 0 && bottom.parts % top.parts !== 0)
      nonMultiple++;
    answers.add(answer);
    assert.ok(!problem.explanation.some((line) => /regroup|borrow/i.test(line)));
    assert.equal(problem.public.response.kind, "fraction");
  }
  assert.ok(models > 40, `models ${models}`);
  assert.ok(topLarger > 0 && topLarger < models, "the larger bar is not always on top");
  assert.ok(nonMultiple > 0, "some denominators are not multiples");
  assert.ok(answers.size > 5);
});
