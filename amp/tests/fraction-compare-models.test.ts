import test from "node:test";
import assert from "node:assert/strict";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import { fractionChoice } from "../src/math/fraction-choice-practice";
import { specTableTruth } from "../src/math/fraction-compare-models";

const cmp = (n1: number, d1: number, n2: number, d2: number) =>
  n1 * d2 - n2 * d1;
const fracs = (text: string) =>
  [...text.matchAll(/\\frac\{(\d+)\}\{(\d+)\}/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);
const truth = (label: string) => {
  const m = label
    .replaceAll("$", "")
    .match(/\\frac\{(\d+)\}\{(\d+)\} ([<>=]) \\frac\{(\d+)\}\{(\d+)\}/);
  assert.ok(m, label);
  const gap = cmp(Number(m[1]), Number(m[2]), Number(m[4]), Number(m[5]));
  return m[3] === "<" ? gap < 0 : m[3] === ">" ? gap > 0 : gap === 0;
};

test("spec table case: one true comparison of those improper fractions", () => {
  const spec = specTableTruth();
  assert.equal(truth(spec.answer), true);
  for (const label of spec.falseOnes) assert.equal(truth(label), false);
});

test("drawn and table comparisons: 200 seeds, one true choice, old version unchanged in shape", () => {
  const tasks = [
    "sets-statement",
    "two-totals",
    "model-anchor",
    "table-improper",
  ] as const;
  const seen = new Map<string, number>();
  const ranks = { min: 0, mid: 0, max: 0 };
  const signs = [0, 0];
  let mixedWholes = 0;
  for (let i = 0; i < 200; i++) {
    for (const shown of tasks) {
      const { problem: p } = fractionChoice.generate(`cmp:${shown}:${i}`, {
        shown,
      });
      assert.equal(p.variant?.id, shown);
      assert.equal(p.public.response.kind, "choice");
      if (p.public.response.kind !== "choice") continue;
      const options = p.public.response.options;
      assert.equal(options.length, 4);
      assert.equal(new Set(options.map((o) => o.label)).size, 4);
      assert.equal(
        options.filter((o) => o.id === p.answer).length,
        1,
      );
      assert.equal(gradeAnswer(p, p.answer), true);
      for (const o of options)
        if (o.id !== p.answer) assert.equal(gradeAnswer(p, o.id), false);
      seen.set(shown, (seen.get(shown) ?? 0) + 1);
      if (shown === "sets-statement" || shown === "table-improper") {
        const flags = options.map((o) => truth(o.label));
        assert.deepEqual(
          options.filter((_, k) => flags[k]).map((o) => o.id),
          [p.answer],
        );
        // The key's sign is never a giveaway: in sets it is on exactly two
        // choices; in tables it is "<" or ">" about equally often.
        const op = (label: string) => label.match(/ ([<>=]) /)![1]!;
        const keyOp = op(options.find((o) => o.id === p.answer)!.label);
        if (shown === "sets-statement")
          assert.equal(options.filter((o) => op(o.label) === keyOp).length, 2);
        else signs[keyOp === "<" ? 0 : 1]!++;
      }
      if (shown === "table-improper") {
        const wholes = fracs(p.public.prompt).map(([n, d]) => Math.floor(n! / d!));
        if (new Set(wholes).size > 1) mixedWholes++;
      }
      if (shown === "model-anchor") {
        const values = options.map((o) => {
          const [n, d] = fracs(o.label)[0]!;
          return n / d;
        });
        const key = values[options.findIndex((o) => o.id === p.answer)]!;
        const below = values.filter((v) => v < key).length;
        if (below === 0) ranks.min++;
        else if (below === 3) ranks.max++;
        else ranks.mid++;
      }
    }
  }
  for (const shown of tasks) assert.equal(seen.get(shown), 200);
  assert.ok(signs[0]! > 60 && signs[1]! > 60, `table key signs ${signs}`);
  // Most tables have lengths with different whole-number parts.
  assert.ok(mixedWholes > 120, `tables with different wholes ${mixedWholes}`);
  // "Less than the shaded part" makes the key the smallest, and "greater"
  // makes it the largest. Splitting the ask keeps each extreme under 60%.
  assert.ok(ranks.min > 50 && ranks.min < 150, JSON.stringify(ranks));
  assert.ok(ranks.max > 50 && ranks.max < 150, JSON.stringify(ranks));
  const old = generateProblem("fraction-choice-compare", "cmp:old", 1);
  assert.equal(old.public.templateVersion, 1);
  assert.equal(old.variant?.axes?.shown, undefined);
  assert.match(old.public.prompt, /Which of these fractions is|Which height is the greatest/);
});
