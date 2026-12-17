import test from "node:test";
import assert from "node:assert/strict";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import { quarterPairs } from "../src/math/benchmark-quarter-interval";

const value = (n: number, d: number) => n / d;

test("quarter intervals contain only the keyed leftover", () => {
  const phrases = new Set<string>();
  const slots = new Set<string>();
  let seen = 0;
  for (let i = 0; i < 200; i++) {
    const problem = generateProblem("benchmark-fraction-estimate", `q:${i}`);
    if (problem.variant?.id !== "left-interval") continue;
    seen++;
    const prompt = problem.public.prompt;
    assert.match(prompt, /Use benchmark fractions/);
    const found = [...prompt.matchAll(/\\frac\{(\d+)\}\{(\d+)\}/g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
    ]);
    assert.equal(found.length, 2, prompt);
    const left = 1 - (value(found[0]![0], found[0]![1]) + value(found[1]![0], found[1]![1]));
    assert.ok(left > 0 && left < 1, prompt);
    const response = problem.public.response;
    assert.equal(response.kind, "choice");
    if (response.kind !== "choice") continue;
    const labels = response.options.map((o) => o.label);
    assert.equal(new Set(labels).size, 4);
    assert.ok(labels.every((label) => label.startsWith("a little ")));
    const bounds = (label: string) => {
      const more = /a little more than (.+) but less than (.+)/.exec(label);
      const less = /a little less than (.+) but more than (.+)/.exec(label);
      const num = (token: string) => {
        const frac = /\\frac\{(\d+)\}\{(\d+)\}/.exec(token);
        if (frac) return Number(frac[1]) / Number(frac[2]);
        return Number(token.replaceAll("$", ""));
      };
      if (more) return [num(more[1]!), num(more[2]!)] as const;
      assert.ok(less, label);
      return [num(less![2]!), num(less![1]!)] as const;
    };
    const hits = response.options.filter((o) => {
      const [lo, hi] = bounds(o.label);
      return left > lo && left < hi;
    });
    assert.deepEqual(
      hits.map((o) => o.id),
      [problem.answer],
      prompt,
    );
    assert.equal(gradeAnswer(problem, problem.answer), true);
    phrases.add(hits[0]!.label);
    slots.add(problem.answer);
    const v2 = generateProblem("benchmark-fraction-estimate", `q:${i}`, 2);
    assert.notEqual(v2.variant?.id, "left-interval");
  }
  assert.ok(seen > 20, `interval draws ${seen}`);
  assert.equal(phrases.size, 3, `phrases ${[...phrases]}`);
  assert.ok(slots.size > 1, "the interval is not always the same slot");
  const shows = (pair: (typeof quarterPairs)[number], n: number, d: number, which: "exact" | "near") =>
    pair[which].show.n === n && pair[which].show.d === d;
  assert.ok(
    quarterPairs.some(
      (pair) =>
        (shows(pair, 1, 4, "exact") && shows(pair, 5, 11, "near")) ||
        (shows(pair, 5, 11, "exact") && shows(pair, 1, 4, "near")),
    ),
  );
  assert.ok(
    quarterPairs.some(
      (pair) =>
        pair.exact.show.d === pair.near.show.d &&
        pair.exact.show.d !== pair.exactBench.d,
    ),
    "an unreduced benchmark beside a fraction with the same denominator is in the pool",
  );
});
