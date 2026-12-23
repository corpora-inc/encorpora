import assert from "node:assert/strict";
import test from "node:test";
import {
  answersToEstimate,
  answersToServe,
  simulateClimb,
  type ClimbRun,
} from "./climb-simulation.fixture";
import {
  DEFAULT_PRACTICE_POLICY,
  GRADE_COVERAGE_PRACTICE_POLICY,
} from "../src/learning/practice-policy";

/* A wrong starting guess costs a few problems, not the free allowance
   (founder, 2026-11-10). The whole table, over many seeds, is
   `npx tsx scripts/simulate-climb.ts`; these are two of its cases with one
   fixed seed each, through the real planner, estimator and grader. */

const PROBLEMS = 30;
const TARGET = 15;
const trace = (run: ClimbRun) =>
  run.steps
    .map(
      (step, i) =>
        `${i + 1}:${step.grade}${step.correct ? "✓" : "✗"}→${step.level}`,
    )
    .join(" ");
/** Practice works near the level, and the estimate has come within half a
 * grade of it, within the target. */
function assertReaches(run: ClimbRun, level: number) {
  const served = answersToServe(run);
  const estimated = answersToEstimate(run, level, 0.5, 1);
  assert.ok(
    served !== null &&
      served <= TARGET &&
      estimated !== null &&
      estimated <= TARGET,
    `near level from problem ${served}, estimate within ±0.5 after ${estimated}: ${trace(run)}`,
  );
}

/** The median, over `seeds` seeds, of the answers until the level shown
 * first comes within `tolerance` of the true level (a run that never does
 * counts as PROBLEMS + 1). */
function medianToEstimate(
  learner: Parameters<typeof simulateClimb>[0],
  tolerance: number,
  policy = DEFAULT_PRACTICE_POLICY,
  seeds = 8,
) {
  const answers = Array.from(
    { length: seeds },
    (_, seed) =>
      answersToEstimate(
        simulateClimb(learner, { seed: `median:${seed}`, count: PROBLEMS, policy }),
        learner.level,
        tolerance,
        1,
      ) ?? PROBLEMS + 1,
  ).sort((a, b) => a - b);
  return answers[Math.floor((seeds - 1) / 2)]!;
}

/* Since the warm start (2026-12-02) every learner's first five problems sit
   about two grades below their estimate, so they very likely get them right.
   Answers that easy say little about a strong learner, and a miss that far
   down reads mostly as a slip, so the level shown settles a few answers later
   than it did: over sixteen seeds (scripts/simulate-warm-start.ts and the
   climb table) the adult below reaches ±0.5 at the 18th answer either way,
   and the struggling seventh-grader within a grade at the 8th rather than the
   3rd and within half a grade at the 10th rather than the 7th. These tests
   hold practice near the level within the target, and the level shown to at
   most a few answers behind the policy before the warm start. */
test("an adult working at grade 10 who starts at grade 2 reaches their level within 15 problems", () => {
  const run = simulateClimb({ level: 10 }, { seed: "adult", count: PROBLEMS });
  assert.equal(run.start, 2);
  const served = answersToServe(run);
  assert.ok(served !== null && served <= TARGET, `${served}: ${trace(run)}`);
  /* Measured 2026-12-22 over 400 seeds: the median is the 20th answer under
     both policies. One run settles anywhere from the 13th answer to past the
     30th, so a median over eight seeds ranges from 15 to 30 from one set of
     seeds to the next, and any change to the problems drawn moves it. Over 48
     seeds it stays between 18 and 22, and within 4 of the policy before. The
     bounds leave one answer of room beyond that. */
  const seeds = 48;
  const warm = medianToEstimate({ level: 10 }, 0.5, undefined, seeds);
  const before = medianToEstimate(
    { level: 10 },
    0.5,
    GRADE_COVERAGE_PRACTICE_POLICY,
    seeds,
  );
  assert.ok(warm <= before + 5 && warm <= 23, `${warm} against ${before}`);
});

test("a struggling 7th grader working at grade 4 comes down to their level within 15 problems", () => {
  const learner = { level: 4, birthYear: 2013 };
  // Near level by the 10th problem on at least four seeds in five: one seed
  // alone turns on which way a single answer fell.
  const served = Array.from({ length: 16 }, (_, seed) => {
    const run = simulateClimb(learner, { seed: `seventh:${seed}`, count: PROBLEMS });
    assert.equal(run.start, 7);
    return answersToServe(run) ?? PROBLEMS + 1;
  }).sort((a, b) => a - b);
  assert.ok(served[12]! <= 10, `near level from problems ${served.join(", ")}`);
  const withinGrade = medianToEstimate(learner, 1);
  const withinHalf = medianToEstimate(learner, 0.5);
  const before = medianToEstimate(
    learner,
    0.5,
    GRADE_COVERAGE_PRACTICE_POLICY,
  );
  assert.ok(withinGrade <= 10, `within a grade after ${withinGrade}`);
  assert.ok(
    withinHalf <= TARGET && withinHalf <= before + 4,
    `within half a grade after ${withinHalf}, before ${before}`,
  );
});
