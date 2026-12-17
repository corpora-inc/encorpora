import assert from "node:assert/strict";
import test from "node:test";
import { problemLesson } from "../src/content/problem-lessons";
import { generateProblem } from "../src/math/engine";
import {
  clauseSince,
  NEAR_SEEDS,
  nearSeed,
  taskOf,
} from "../src/math/fraction-clause-variants";

/*
 * A lesson's worked example is the learner's own kind of problem. A fraction
 * problem type holds several surfaces (its `task` axis): the stored one and
 * its clause variants, which can ask something harder or in another form.
 * The example is drawn from the surface the learner is on, never from
 * another: a jug of whole liters is not taught with a mixed-number recipe.
 */

/** The example a lesson shows, found again among the seeds it draws from. */
function exampleOf(id: string, seed: string, prompt: string) {
  for (let i = 0; i < 24; i++)
    for (let k = 0; k < NEAR_SEEDS; k++)
      try {
        const found = generateProblem(id, nearSeed(`${seed}:lesson:${i}`, k));
        if (found.public.prompt === prompt) return found;
      } catch (error) {
        // A seed its generator turns down is no example.
        if (!(error instanceof Error) || !error.message.includes("Need "))
          throw error;
      }
  return null;
}

test("a fraction lesson's example is on the learner's own surface", () => {
  const wrong: string[] = [];
  for (const id of Object.keys(clauseSince)) {
    const seen = new Map<string, number>();
    for (let i = 0; i < 160; i++) {
      const seed = `surface-${i}`;
      const mine = generateProblem(id, seed);
      const task = taskOf(mine);
      // A few of each surface are enough; the rarest takes the most seeds.
      if ((seen.get(task) ?? 0) >= 12) continue;
      seen.set(task, (seen.get(task) ?? 0) + 1);
      const lesson = problemLesson(
        id,
        seed,
        mine.public.prompt,
        mine.public.response,
        mine,
      );
      const example = exampleOf(id, seed, lesson.example.prompt);
      if (!example) {
        wrong.push(`${id}/${task}: example not found among its seeds`);
        continue;
      }
      if (taskOf(example) !== task)
        wrong.push(
          `${id}/${task}: "${mine.public.prompt}" was taught with ${taskOf(example)}: "${lesson.example.prompt}"`,
        );
    }
    assert.ok(seen.has("legacy"), `${id}: no stored-surface problem drawn`);
  }
  assert.deepEqual(wrong.slice(0, 12), []);
});

test("a fraction of a whole amount is taught with a fraction of a whole amount", () => {
  let jugs = 0;
  for (let i = 0; i < 120; i++) {
    const seed = `jug-${i}`;
    const mine = generateProblem("fraction-of-quantity", seed);
    if (taskOf(mine) !== "legacy") continue;
    jugs++;
    assert.match(mine.public.prompt, /^A jug holds \d liters\./);
    const lesson = problemLesson(
      "fraction-of-quantity",
      seed,
      mine.public.prompt,
      mine.public.response,
      mine,
    );
    assert.match(
      lesson.example.prompt,
      /^A jug holds \d liters\. You use \d+\/\d+ of its water\./,
      `${mine.public.prompt} was taught with: ${lesson.example.prompt}`,
    );
    assert.notEqual(lesson.example.prompt, mine.public.prompt);
  }
  assert.ok(jugs > 30);
});

test("the library's lesson, opened with no problem, teaches the stored surface", () => {
  for (let i = 0; i < 40; i++) {
    const lesson = problemLesson("fraction-of-quantity", `library-${i}`);
    assert.match(lesson.example.prompt, /^A jug holds \d liters\./);
  }
});
