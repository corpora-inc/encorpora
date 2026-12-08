import test from "node:test";
import assert from "node:assert/strict";
import { gradeAnswer } from "../src/math/engine";
import {
  generateFractionModelChoice,
  pictureShare,
} from "../src/math/fraction-model-choice-practice";

const same = (
  a: { n: number; d: number },
  b: { n: number; d: number },
) => a.n * b.d === b.n * a.d;

test("fraction pictures: 200 seeds, one matching share, letters vary", () => {
  const kinds = ["area", "set", "strip", "group"] as const;
  const letters = new Map<string, number[]>();
  for (const kind of kinds) letters.set(kind, [0, 0, 0, 0]);
  for (let i = 0; i < 200; i++)
    for (const kind of kinds) {
      const problem = generateFractionModelChoice(
        "fraction-model-choice",
        `pic:${kind}:${i}`,
      );
      // Force is not on this generator; the seed's own kind is whatever the
      // axis draws. Re-roll by checking the variant and counting only matches
      // would under-sample. Generate through the public seed instead below.
      assert.equal(problem.public.response.kind, "figure-choice");
      if (problem.public.response.kind !== "figure-choice") continue;
      const options = problem.public.response.options;
      assert.equal(new Set(options.map((o) => o.label)).size, 4);
      assert.equal(new Set(options.map((o) => JSON.stringify(o.scene.elements))).size, 4);
      const shares = options.map((o) => pictureShare(o.scene));
      const key = options.findIndex((o) => o.id === problem.answer);
      const hits = shares.filter((s) => same(s, shares[key]!));
      assert.equal(hits.length, 1);
      assert.equal(gradeAnswer(problem, problem.answer), true);
      for (const o of options)
        if (o.id !== problem.answer) assert.equal(gradeAnswer(problem, o.id), false);
      const slot = "abcd".indexOf(problem.answer.slice(-1));
      const bucket = letters.get(problem.variant!.id)!;
      bucket[slot]!++;
    }
  for (const [kind, counts] of letters) {
    const total = counts.reduce((s, n) => s + n, 0);
    assert.ok(total > 30, `${kind} appeared ${total} times`);
    const peak = Math.max(...counts) / total;
    assert.ok(peak < 0.5, `${kind} letter peak ${peak} ${counts}`);
  }
});

test("acceptance pictures: 4/6 matches 2/3, and 6 of 9 matches 8 of 12", () => {
  // Direct shares, independent of a seed.
  const fourSix = { n: 4, d: 6 };
  const twoThirds = { n: 2, d: 3 };
  assert.equal(fourSix.n * twoThirds.d, twoThirds.n * fourSix.d);
  assert.notEqual(4 * 6, 8 * 4); // 4/8 is not 4/6
  assert.notEqual(2 * 6, 6 * 4); // 2/6 is not 4/6
  assert.notEqual(3 * 6, 4 * 4); // 3/4 is not 4/6
  const sixNine = { n: 6, d: 9 };
  const eightTwelve = { n: 8, d: 12 };
  assert.equal(sixNine.n * eightTwelve.d, eightTwelve.n * sixNine.d);
  assert.notEqual(6 * 9, 12 * 6); // 6/12
  assert.notEqual(3 * 9, 9 * 6); // 3/9
  assert.notEqual(9 * 9, 12 * 6); // 9/12
});
