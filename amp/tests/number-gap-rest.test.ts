import test from "node:test";
import assert from "node:assert/strict";
import { generateProblem } from "../src/math/engine";
import { compositeCountWrongs } from "../src/math/k8-number-gap-variants";

const choice = (id: string, seed: string) => {
  const problem = generateProblem(id, seed);
  const response = problem.public.response;
  assert.equal(response.kind, "choice");
  if (response.kind !== "choice") throw new Error("choice");
  const labels = response.options.map((o) => o.label);
  assert.equal(new Set(labels).size, labels.length, `${id} ${seed} ${labels}`);
  const correct = response.options.find((o) => o.id === problem.answer)!;
  assert.equal(
    response.options.filter((o) => o.id === problem.answer).length,
    1,
  );
  return { problem, labels, correct: correct.label, slot: problem.answer };
};

test("the composite-count example has answer 3 and wrongs 2, 5 and 0", () => {
  const wrongs = compositeCountWrongs([21, 29, 33, 41, 49]);
  assert.deepEqual(
    wrongs.slice(0, 3).sort((a, b) => a - b),
    [0, 2, 5],
  );
});

test("ones digits for 2, 5 and 10 stay exact over 200 seeds", () => {
  const slots = new Set<string>();
  const digits = new Set<string>();
  let seen = 0;
  for (let i = 0; i < 700 && seen < 200; i++) {
    const { problem, labels, correct, slot } = choice(
      "divisibility-rule-check",
      `ones:${i}`,
    );
    if (!/ones place/.test(problem.public.prompt)) continue;
    seen++;
    const d = Number(/divisible by (\d+)/.exec(problem.public.prompt)![1]);
    const prefix = /(\d+)▢/.exec(problem.public.prompt)![1]!;
    const works = labels.filter((digit) => Number(prefix + digit) % d === 0);
    assert.deepEqual(works, [correct]);
    assert.equal(labels.length, 4);
    slots.add(slot);
    if (d === 2) digits.add(correct);
    assert.ok(!problem.hint.includes(`digit ${correct}`));
  }
  assert.equal(seen, 200);
  assert.ok(slots.size > 1);
  assert.ok(digits.size > 1, `even digits ${[...digits]}`);
});

test("composite counts stay exact over 200 seeds and do not stick to one slot", () => {
  const slots = new Set<string>();
  const counts = new Set<number>();
  const ranks = new Set<string>();
  let seen = 0;
  for (let i = 0; i < 700 && seen < 200; i++) {
    const { problem, labels, correct, slot } = choice(
      "prime-composite-sort",
      `comp:${i}`,
    );
    if (!/How many of these numbers are composite/.test(problem.public.prompt))
      continue;
    seen++;
    const list = /composite: ([\d, ]+)\?/
      .exec(problem.public.prompt)![1]!
      .split(", ")
      .map(Number);
    assert.equal(list.length, 5);
    const count = list.filter((n) => {
      if (n < 2) return false;
      for (let d = 2; d * d <= n; d++) if (n % d === 0) return true;
      return false;
    }).length;
    assert.equal(Number(correct), count);
    const values = labels.map(Number);
    slots.add(slot);
    counts.add(count);
    if (count === Math.max(...values)) ranks.add("max");
    else if (count === Math.min(...values)) ranks.add("min");
    else ranks.add("mid");
  }
  assert.equal(seen, 200);
  assert.ok(slots.size > 1);
  assert.ok(counts.size >= 3, `counts ${[...counts]}`);
  assert.ok(ranks.size > 1, `ranks ${[...ranks]}`);
});

const cents = (label: string) => {
  const m = /^([\d,]+)(?:\.(\d\d))? dollars?$/.exec(label);
  assert.ok(m, label);
  return Number(m[1]!.replace(/,/g, "")) * 100 + Number(m[2] ?? "0");
};

test("resale profit is sale minus every cost over 200 seeds", () => {
  const slots = new Set<string>();
  const ranks = new Set<string>();
  let seen = 0;
  let quarters = 0;
  for (let i = 0; i < 700 && seen < 200; i++) {
    const { problem, labels, correct, slot } = choice(
      "profit-cost-breakeven",
      `resale:${i}`,
    );
    if (!/What is the profit\?/.test(problem.public.prompt)) continue;
    seen++;
    const amounts = [
      ...problem.public.prompt.matchAll(/[\d,]+(?:\.\d\d)?/g),
    ].map((m) => Math.round(Number(m[0].replace(/,/g, "")) * 100));
    const sale = amounts[amounts.length - 1]!;
    const spent = amounts.slice(0, -1).reduce((s, n) => s + n, 0);
    assert.equal(cents(correct), sale - spent);
    assert.ok(cents(correct) > 0);
    const values = labels.map(cents);
    assert.ok(values.includes(spent));
    assert.ok(values.includes(sale));
    const answer = cents(correct);
    assert.ok(
      values.some((value) => value < answer),
      labels.join(" | "),
    );
    assert.ok(
      values.some((value) => value > answer),
      labels.join(" | "),
    );
    if (problem.public.prompt.includes(".")) quarters++;
    slots.add(slot);
    if (answer === Math.max(...values)) ranks.add("max");
    else if (answer === Math.min(...values)) ranks.add("min");
    else ranks.add("mid");
    assert.ok(!problem.hint.includes(correct));
  }
  assert.equal(seen, 200);
  assert.ok(quarters > 30, `quarters ${quarters}`);
  assert.ok(slots.size > 1);
  assert.equal([...ranks].join(), "mid");
});
