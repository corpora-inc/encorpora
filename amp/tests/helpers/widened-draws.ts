import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import katex from "katex";
import type { GeneratedProblem } from "../../src/math/contracts";
import { generateProblem, gradeAnswer, templates } from "../../src/math/engine";

/*
 * Shared checks for an existing problem type whose draw grew: it got a new
 * version, and every problem stored at an older version still reprints
 * exactly. Each tests/widened-*.test.ts file holds the digests taken from its
 * generator before it was widened.
 */

/** A digest of whole problems that is the same on every machine: numbers that
 * come from sines, roots or logs can differ in the last binary digit, so they
 * are compared to nine decimals. Text is exact. */
export function replayDigest(problems: Iterable<GeneratedProblem>): string {
  const hash = createHash("sha256");
  for (const problem of problems)
    hash.update(
      JSON.stringify(problem, (_, value: unknown) =>
        typeof value === "number" ? Number(value.toFixed(9)) : value,
      ),
    );
  return hash.digest("hex").slice(0, 16);
}

export const SEEDS = 300;
export const draws = (id: string, version?: number) =>
  Array.from({ length: SEEDS }, (_, i) =>
    generateProblem(id, `wide:${i}`, version),
  );

/**
 * The type is at `version`; each older version reprints its 40 frozen seeds
 * (`replay:0` … `replay:39`); and a seed that draws no added form is still
 * the problem of the version before. `kept` is the share of seeds that do.
 */
export function assertReprints(
  id: string,
  version: number,
  frozen: Record<number, string>,
  kept: number,
) {
  const meta = templates.find((t) => t.id === id)!;
  assert.equal(meta.version, version, id);
  assert.equal(meta.reprintsFrom ?? meta.version, 1, id);
  for (let old = 1; old < version; old++) {
    assert.ok(frozen[old], `${id}: version ${old} is frozen`);
    const saved = Array.from({ length: 40 }, (_, i) =>
      generateProblem(id, `replay:${i}`, old),
    );
    assert.equal(replayDigest(saved), frozen[old], `${id} v${old}`);
    for (const problem of saved)
      assert.equal(problem.public.templateVersion, old);
  }
  let same = 0;
  const now = draws(id);
  const before = draws(id, version - 1);
  now.forEach((problem, i) => {
    const old = before[i]!;
    assert.equal(problem.public.templateVersion, version);
    assert.equal(problem.public.id, old.public.id, "the public id is stable");
    if (problem.public.prompt !== old.public.prompt) return;
    same++;
    assert.deepEqual(problem.public.response, old.public.response);
    assert.deepEqual(problem.public.figure, old.public.figure);
    assert.equal(problem.answer, old.answer);
    assert.equal(problem.hint, old.hint);
    assert.deepEqual(problem.explanation, old.explanation);
    assert.deepEqual(problem.choiceFeedback, old.choiceFeedback);
  });
  // The added forms take their stated share of seeds and no more.
  assert.ok(
    Math.abs(same / SEEDS - kept) < 0.1,
    `${id}: ${same} of ${SEEDS} seeds kept their problem, expected about ${kept * SEEDS}`,
  );
}

/** Every math span of a problem typesets. */
export function checkTex(problem: GeneratedProblem) {
  const response = problem.public.response;
  const texts = [
    problem.public.prompt,
    problem.hint,
    ...problem.explanation,
    ...Object.values(problem.choiceFeedback ?? {}),
    ...(response.kind === "choice" ? response.options.map((o) => o.label) : []),
  ];
  for (const text of texts) {
    assert.equal((text.match(/\$/g) ?? []).length % 2, 0, text);
    for (const [, span] of text.matchAll(/\$([^$]+)\$/g))
      assert.doesNotThrow(
        () => katex.renderToString(span!, { throwOnError: true }),
        `${problem.public.templateId}: ${span}`,
      );
  }
}

/** The key of a choice problem, its labels, and a check of grading and
 * feedback: four distinct labels, one right, a reason on each wrong one. */
export function choice(problem: GeneratedProblem) {
  const response = problem.public.response;
  assert.equal(response.kind, "choice", problem.public.prompt);
  if (response.kind !== "choice") throw new Error("choice");
  const labels = response.options.map((o) => o.label);
  assert.equal(labels.length, 4);
  assert.equal(new Set(labels).size, 4, labels.join(" | "));
  assert.equal(gradeAnswer(problem, problem.answer), true);
  const feedback: string[] = [];
  for (const option of response.options) {
    if (option.id === problem.answer) continue;
    assert.equal(gradeAnswer(problem, option.id), false);
    assert.ok(problem.choiceFeedback?.[option.id], option.label);
    feedback.push(problem.choiceFeedback![option.id]!);
  }
  assert.equal(new Set(feedback).size, 3, "each wrong choice has its own reason");
  const index = response.options.findIndex((o) => o.id === problem.answer);
  const key = labels[index]!;
  assert.ok(!problem.public.prompt.includes(key), "the prompt shows the key");
  assert.ok(!problem.hint.includes(key), "the hint shows the key");
  return { labels, index, key, wrong: labels.filter((_, i) => i !== index) };
}

/** Every position holds the key sometimes, and none most of the time. */
export function spread(counts: number[], label: string) {
  const total = counts.reduce((a, b) => a + b, 0);
  for (const count of counts) {
    assert.ok(count > 0, `${label}: a position never holds the key`);
    assert.ok(count / total < 0.45, `${label}: ${counts.join("/")}`);
  }
}

/** The added form a problem drew, or "legacy". */
export const formOf = (problem: GeneratedProblem) =>
  problem.variant?.axes?.task ?? problem.variant?.axes?.form ?? "legacy";
