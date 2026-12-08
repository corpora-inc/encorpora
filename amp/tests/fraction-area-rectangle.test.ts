import test from "node:test";
import assert from "node:assert/strict";
import { generateProblem, gradeAnswer } from "../src/math/engine";

const fracs = (text: string) =>
  [...text.matchAll(/\\frac\{(\d+)\}\{(\d+)\}/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);

test("rectangle area choices share a denominator and match the product", () => {
  const ranks = [0, 0, 0, 0];
  let seen = 0;
  for (let i = 0; i < 400; i++) {
    const problem = generateProblem("multiply-fractions", `area:${i}`);
    if (problem.variant?.id !== "area") continue;
    seen++;
    assert.equal(problem.public.response.kind, "choice");
    if (problem.public.response.kind !== "choice") continue;
    const options = problem.public.response.options;
    assert.equal(new Set(options.map((o) => o.label)).size, 4);
    const prompt = fracs(problem.public.prompt);
    assert.equal(prompt.length, 2);
    const [a, b] = prompt[0]!;
    const [c, d] = prompt[1]!;
    const key = a * c;
    const den = b * d;
    const parsed = options.map((o) => {
      const [n, bottom] = fracs(o.label)[0]!;
      assert.equal(bottom, den);
      assert.match(o.label, /square inch$/);
      return n;
    });
    const answer = parsed[options.findIndex((o) => o.id === problem.answer)]!;
    assert.equal(answer, key);
    assert.equal(gradeAnswer(problem, problem.answer), true);
    for (const o of options)
      if (o.id !== problem.answer) assert.equal(gradeAnswer(problem, o.id), false);
    const below = parsed.filter((n) => n < key).length;
    ranks[below]!++;
  }
  assert.ok(seen > 80, `area draws ${seen}`);
  for (const count of ranks)
    assert.ok(count / seen < 0.6, `${ranks} of ${seen}`);
  const old = generateProblem("multiply-fractions", "area:0", 1);
  assert.equal(old.public.response.kind, "fraction");
  assert.equal(old.variant, undefined);
  assert.match(old.public.prompt, /^What is \d+\/\d+ × \d+\/\d+\?$/);
});
