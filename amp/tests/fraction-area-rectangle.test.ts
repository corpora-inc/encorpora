import test from "node:test";
import assert from "node:assert/strict";
import { generateProblem, gradeAnswer } from "../src/math/engine";

const fracs = (text: string) =>
  [...text.matchAll(/\\frac\{(\d+)\}\{(\d+)\}/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

test("rectangle area choices match the product and do not share one form", () => {
  const ranks = [0, 0, 0, 0];
  let seen = 0;
  let eighths = 0;
  for (let i = 0; i < 400; i++) {
    // Version 2 introduced the area task; version 3 adds tile tasks above it.
    const problem = generateProblem("multiply-fractions", `area:${i}`, 2);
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
    assert.equal(gcd(a, b), 1);
    assert.equal(gcd(c, d), 1);
    const g = gcd(a * c, b * d);
    const key = { n: (a * c) / g, d: (b * d) / g };
    if (b === 8 || d === 8) eighths++;
    const parsed = options.map((o) => {
      const [n, bottom] = fracs(o.label)[0]!;
      assert.equal(gcd(n, bottom), 1);
      assert.match(o.label, /square inch$/);
      // Every area is less than one square inch, and no choice repeats a
      // side length printed in the prompt.
      assert.ok(n < bottom, o.label);
      assert.ok(!(n === a && bottom === b) && !(n === c && bottom === d), o.label);
      return { n, d: bottom };
    });
    const answer = parsed[options.findIndex((o) => o.id === problem.answer)]!;
    assert.deepEqual(answer, key);
    const wrong = parsed.filter((_, k) => options[k]!.id !== problem.answer);
    assert.ok(wrong.some((f) => f.d === key.d));
    assert.ok(wrong.some((f) => f.n !== key.n && f.d !== key.d));
    assert.equal(gradeAnswer(problem, problem.answer), true);
    for (const o of options)
      if (o.id !== problem.answer) assert.equal(gradeAnswer(problem, o.id), false);
    const below = parsed.filter(
      (f) => f.n * key.d < key.n * f.d,
    ).length;
    ranks[below]!++;
  }
  assert.ok(seen > 80, `area draws ${seen}`);
  // Grade 5 sides include eighths.
  assert.ok(eighths > 5, `sides in eighths ${eighths}`);
  for (const count of ranks)
    assert.ok(count / seen < 0.6, `${ranks} of ${seen}`);
  const old = generateProblem("multiply-fractions", "area:0", 1);
  assert.equal(old.public.response.kind, "fraction");
  assert.equal(old.variant, undefined);
  assert.match(old.public.prompt, /^What is \d+\/\d+ × \d+\/\d+\?$/);
});
