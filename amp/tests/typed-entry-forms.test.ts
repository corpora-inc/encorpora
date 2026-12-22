import { test } from "node:test";
import assert from "node:assert/strict";
import {
  generateProblem,
  gradeAnswer,
  isValidResponse,
} from "../src/math/engine";
import { acceptedAnswer } from "../src/math/answer-format";
import type { GeneratedProblem } from "../src/math/contracts";

/* "x = -13/5" and "-2 3/5" are ways to write a number, not other answers. */

const base = generateProblem("grouped-linear-equation", "entry");
const problem = (
  answer: string,
  patch: { prompt?: string; label?: string; sat?: true } = {},
): GeneratedProblem => {
  const { entryPolicy: _none, ...rest } = base;
  return {
    ...rest,
    answer,
    ...(patch.sat ? { entryPolicy: "sat-spr" as const } : {}),
    public: {
      ...base.public,
      prompt: patch.prompt ?? "Solve $5(x + 3) = 2$.",
      response: { kind: "fraction", label: patch.label ?? "Value of $x$" },
    },
  };
};
const valid = (p: GeneratedProblem, s: string) =>
  isValidResponse(p.public, s, p.entryPolicy);

test("the asked letter and mixed numbers are read, sign and all", () => {
  const p = problem("-13/5");
  for (const typed of [
    "-13/5",
    "x=-13/5",
    "x = -13/5",
    "x = −2.6",
    "-2 3/5",
    "−2 3/5",
    "-2 6/10",
    "x = -2 3/5",
  ]) {
    assert.ok(acceptedAnswer(typed), typed);
    assert.ok(valid(p, typed), typed);
    assert.ok(gradeAnswer(p, typed), typed);
  }
  assert.ok(gradeAnswer(problem("1234"), "x = 1,234"));
  assert.ok(gradeAnswer(problem("13/5", { label: "Answer" }), "2 3/5"));
});

test("near misses are read as what they say, and are wrong", () => {
  const p = problem("-13/5");
  for (const typed of [
    "2 3/5",
    "x = 2 3/5",
    "x = 13/5",
    "-2 2/5",
    "-23/5",
    "-1 3/5", // −2 + 3/5 is −7/5, and −1 3/5 is −8/5: neither is the key
    "-2.5",
    "x = -2.61",
  ]) {
    assert.ok(valid(p, typed), typed);
    assert.equal(gradeAnswer(p, typed), false, typed);
  }
  // −2 3/5 is never −2 + 3/5.
  assert.equal(gradeAnswer(problem("-7/5"), "-2 3/5"), false);
  // A rounded decimal stays wrong.
  assert.equal(gradeAnswer(problem("1/3"), "0.3333333333"), false);
  assert.equal(gradeAnswer(problem("1/3"), "x = 0.3333333333"), false);
});

test("anything else is sent back to be rewritten, never graded right", () => {
  const p = problem("-13/5");
  for (const typed of [
    "y = -13/5",
    "X = -13/5",
    "x = x = -13/5",
    "x -13/5",
    "= -13/5",
    "x =",
    "2x = -26/5",
    "-13/5 = x",
    "x > -13/5",
    "-2 -3/5",
    "-1 8/5",
    "-2 3/0",
    "0 3/5",
    "-2 0/5",
    "2 3",
    "-2 3.0/5",
    "-2 + 3/5",
  ]) {
    assert.equal(valid(p, typed), false, typed);
    assert.equal(gradeAnswer(p, typed), false, typed);
  }
  // No letter was asked for.
  assert.equal(valid(problem("3", { label: "Answer" }), "x = 3"), false);
  assert.equal(valid(problem("3", { label: "Slope" }), "m = 3"), false);
});

test("where the prompt names a form, a mixed number is not that form", () => {
  for (const prompt of [
    "What is 13/5 written as a decimal?",
    "Write $2.\\overline{3}$ as a fraction in simplest form.",
    "Enter the answer as an improper fraction, a decimal or a whole number.",
    "Find the length to the nearest tenth.",
    "Round 2.61 to the nearest tenth.",
    "What decimal is at point $P$?",
  ]) {
    const p = problem("13/5", { prompt, label: "Answer" });
    assert.equal(valid(p, "2 3/5"), false, prompt);
    assert.ok(gradeAnswer(p, "13/5"), prompt);
  }
  for (const prompt of [
    "Enter the answer as a fraction, a decimal or a whole number.",
    "How long is the pencil, to the nearest eighth of an inch?",
    "Give a decimal or exact fraction.",
    "Count a partial containerful as a fraction.",
  ])
    assert.ok(
      gradeAnswer(problem("13/5", { prompt, label: "Answer" }), "2 3/5"),
      prompt,
    );
  assert.equal(
    valid(problem("13/5", { label: "Decimal" }), "2 3/5"),
    false,
  );
  // The SAT's entry rules take no mixed number: refused, not marked wrong.
  assert.equal(valid(problem("7/2", { sat: true }), "3 1/2"), false);
});

test("served problems: a mixed number is right only for its own value", () => {
  let right = 0;
  for (const id of ["grouped-linear-equation", "both-sides-linear-equation"])
    for (let i = 0; i < 80; i++) {
      const p = generateProblem(id, `entry-${i}`);
      const m = /^(-?)(\d+)\/(\d+)$/.exec(p.answer);
      assert.ok(gradeAnswer(p, `x = ${p.answer}`), p.answer);
      if (!m || Number(m[2]) < Number(m[3])) continue;
      const [n, d] = [Number(m[2]), Number(m[3])];
      const mixed = `${m[1]}${Math.floor(n / d)} ${n % d}/${d}`;
      assert.ok(gradeAnswer(p, mixed), `${mixed} is ${p.answer}`);
      const other = mixed.startsWith("-") ? mixed.slice(1) : `-${mixed}`;
      assert.equal(gradeAnswer(p, other), false);
      right++;
    }
  assert.ok(right >= 20);
});

test("the input asks for another form before any request, as the server would", () => {
  const x = problem("3").public;
  assert.equal(acceptedAnswer("x = 3", x), true);
  assert.equal(acceptedAnswer("y = 3", x), false);
  assert.equal(acceptedAnswer("2 3/5", x), true);
  const decimal = problem("2.6", { label: "Decimal" }).public;
  assert.equal(acceptedAnswer("2 3/5", decimal), false);
  assert.equal(acceptedAnswer("2.6", decimal), true);
});
