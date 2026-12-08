import test from "node:test";
import assert from "node:assert/strict";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import { cardKindOf } from "../src/math/financial-terms-practice";

const SEEDS = 200;

test("financial-terms-classify: card rows and college money are graded independently", () => {
  const kinds = new Set<string>();
  const firstSlots = new Set<string>();
  const aidLabels = new Set<string>();
  const aidSlots = new Set<string>();
  let cards = 0;
  let aid = 0;
  for (let i = 0; i < SEEDS; i++) {
    const seed = `fin-terms:${i}`;
    const problem = generateProblem("financial-terms-classify", seed);
    assert.deepEqual(generateProblem("financial-terms-classify", seed), problem);
    const response = problem.public.response;
    if (response.kind === "multi-part-choice") {
      cards++;
      assert.equal(response.layout, "table");
      assert.equal(response.blanks.length, 4);
      const columns = new Set<string>();
      for (const blank of response.blanks) {
        assert.deepEqual(
          blank.options.map((o) => o.label),
          ["Debit card", "Credit card"],
        );
        const kind = cardKindOf(blank.label);
        assert.ok(kind, blank.label);
        columns.add(kind!);
        const picked = blank.options.find((o) => o.label === kind)!;
        const key = JSON.parse(problem.answer) as Record<string, string>;
        assert.equal(key[blank.id], picked.id);
      }
      assert.equal(columns.size, 2, seed);
      const key = JSON.parse(problem.answer) as Record<string, string>;
      assert.equal(gradeAnswer(problem, problem.answer), true);
      assert.equal(
        gradeAnswer(problem, JSON.stringify({ ...key, r1: key.r1 === "a" ? "b" : "a" })),
        false,
      );
      kinds.add(response.blanks.map((b) => cardKindOf(b.label)).join("|"));
      firstSlots.add(cardKindOf(response.blanks[0]!.label)!);
    } else {
      aid++;
      assert.equal(response.kind, "choice");
      if (response.kind !== "choice") continue;
      const labels = response.options.map((o) => o.label);
      assert.deepEqual(
        [...labels].sort(),
        ["Grant", "Savings", "Student loan", "Work-study"],
      );
      assert.equal(new Set(labels).size, 4);
      const correct = response.options.find((o) => o.id === problem.answer)!;
      assert.ok(!problem.public.prompt.includes(correct.label), seed);
      assert.ok(!problem.hint.includes(correct.label), seed);
      aidLabels.add(correct.label);
      aidSlots.add(problem.answer);
      assert.equal(gradeAnswer(problem, problem.answer), true);
      const wrong = response.options.find((o) => o.id !== problem.answer)!;
      assert.equal(gradeAnswer(problem, wrong.id), false);
    }
  }
  assert.ok(cards > 40, `cards ${cards}`);
  assert.ok(aid > 40, `aid ${aid}`);
  assert.ok(firstSlots.size === 2, "first card row is not always the same kind");
  assert.ok(kinds.size > 4, "card patterns vary");
  assert.ok(aidLabels.size === 4, `aid labels ${[...aidLabels]}`);
  assert.ok(aidSlots.size > 1, "the college-money answer is not always the same slot");
});

test("financial-terms-classify version 1 stays on the card table", () => {
  for (let i = 0; i < 40; i++) {
    const problem = generateProblem("financial-terms-classify", `v1:${i}`, 1);
    assert.equal(problem.public.templateVersion, 1);
    assert.equal(problem.public.response.kind, "multi-part-choice");
    assert.equal(problem.variant, undefined);
  }
});

test("the acceptance card rows resolve to debit, credit, credit, debit", () => {
  assert.equal(
    cardKindOf("The money comes straight out of a checking account."),
    "Debit card",
  );
  assert.equal(
    cardKindOf("You borrow the bank's money and repay it later."),
    "Credit card",
  );
  assert.equal(
    cardKindOf("Interest may be charged if the balance is not paid in full."),
    "Credit card",
  );
  assert.equal(
    cardKindOf("You can spend only what is in your account."),
    "Debit card",
  );
});
