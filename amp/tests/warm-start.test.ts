import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_PRACTICE_POLICY,
  GRADE_COVERAGE_PRACTICE_POLICY,
  createPracticePolicy,
  practiceParameters,
  visitPolicy,
} from "../src/learning/practice-policy";
import { planMixedPractice } from "../src/server/mixed-practice";
import { visitPrior } from "../src/learning/visit-start";
import { defaultSelectionDigest } from "./practice-policy-fixture";
import {
  simulateClimb,
  warmCases,
  type ClimbRun,
} from "./climb-simulation.fixture";
import { simulatePace } from "./placement-pace.fixture";

/* The warm start (2026-12-02): a learner's first five problems aim below
   their estimate, so the first answers are very likely right, then practice
   climbs. The full table over many seeds, beside the policy before it, is
   `npx tsx scripts/simulate-warm-start.ts`. */

const WARM = DEFAULT_PRACTICE_POLICY.warmup.answers;
const trace = (run: ClimbRun) =>
  run.steps
    .map((step, i) => `${i + 1}:${step.grade}${step.correct ? "✓" : "✗"}`)
    .join(" ");

test("the warm start is the default: five answers, below the estimate", () => {
  assert.equal(
    DEFAULT_PRACTICE_POLICY.version,
    "pathways-budget-v8-nearby-fade",
  );
  assert.equal(WARM, 5);
  assert.ok(DEFAULT_PRACTICE_POLICY.warmup.levelOffset < 0);
  assert.equal(GRADE_COVERAGE_PRACTICE_POLICY.warmup.answers, 0);
});

test("with the warm-up and the nearby fade off, selection is exactly the policy before them", () => {
  const parameters = practiceParameters();
  parameters.warmup.answers = 0;
  // Absent, as in a policy saved before the fade (2026-12-22).
  delete parameters.scoring.nearbyFade;
  const off = createPracticePolicy(parameters);
  const frozen =
    "5ac07d00c9e6501de52f1a18e13fd45a5de222c735487e1fe8f581374cc7ba4f";
  for (const policy of [off, GRADE_COVERAGE_PRACTICE_POLICY])
    assert.equal(
      defaultSelectionDigest((options) =>
        planMixedPractice({ ...options, policy }),
      ),
      frozen,
    );
});

test("a new learner's first problem comes from below their start", () => {
  // A seventh-grader by birth year, and an adult whose start is a guess.
  for (const learner of [
    { level: 7, birthYear: 2013 },
    { level: 7, band: "middle-school" as const },
  ]) {
    const before = simulateClimb(learner, {
      seed: "first",
      count: 1,
      policy: GRADE_COVERAGE_PRACTICE_POLICY,
    });
    const warm = simulateClimb(learner, { seed: "first", count: 1 });
    assert.equal(warm.start, 7);
    assert.ok(before.steps[0]!.grade >= 6, trace(before));
    assert.ok(warm.steps[0]!.grade <= 5, trace(warm));
  }
});

test("the warm-up asks no probe; the climb probes again after it", () => {
  const run = simulateClimb(
    { level: 10, band: "middle-school" },
    { seed: "probe", count: 14 },
  );
  assert.ok(
    run.steps.slice(0, WARM).every((step) => step.purpose !== "probe"),
    trace(run),
  );
  assert.ok(
    run.steps.slice(WARM).some((step) => step.purpose === "probe"),
    trace(run),
  );
});

test("after a warm-up miss, the next warm problem is at least a grade below every miss so far", () => {
  let misses = 0;
  for (const { name, learner } of warmCases.filter((c) => c.below >= 3))
    for (let seed = 0; seed < 6; seed++) {
      const run = simulateClimb(learner, {
        seed: `${name}:${seed}`,
        count: WARM,
      });
      run.steps.slice(0, WARM - 1).forEach((step, i) => {
        const missed = run.steps
          .slice(0, i + 1)
          .filter((s) => !s.correct)
          .map((s) => s.grade);
        if (!missed.length) return;
        misses++;
        assert.ok(
          run.steps[i + 1]!.grade <=
            Math.max(
              0,
              Math.min(...missed) - DEFAULT_PRACTICE_POLICY.warmup.missStep,
            ),
          `${name}: ${trace(run)}`,
        );
      });
    }
  assert.ok(misses > 10, "the cases must miss to test this");
});

test("learners at their start get most of the first five right; more than before", () => {
  const share = (policy: typeof DEFAULT_PRACTICE_POLICY, below: number) => {
    const steps = warmCases
      .filter((c) => c.below === below)
      .flatMap(({ name, learner }) =>
        Array.from(
          { length: 8 },
          (_, seed) =>
            simulateClimb(learner, {
              seed: `${name}:${seed}`,
              count: WARM,
              policy,
            }).steps,
        ).flat(),
      );
    return steps.filter((step) => step.correct).length / steps.length;
  };
  const atStart = share(DEFAULT_PRACTICE_POLICY, 0);
  assert.ok(atStart >= 0.85, `at start: ${atStart}`);
  for (const below of [0, 2, 5])
    assert.ok(
      share(DEFAULT_PRACTICE_POLICY, below) >
        share(GRADE_COVERAGE_PRACTICE_POLICY, below) + 0.08,
      `${below} below`,
    );
});

/* A visit's first problem (`visitWarmup`): nearer the band the visitor chose
   than a new learner's is to their start. The full table is
   `npx tsx scripts/simulate-visit-start.ts`. */
test("a visit opens nearer the band chosen, and a miss steps down at once", () => {
  const mean = (values: number[]) =>
    values.reduce((a, b) => a + b, 0) / values.length;
  for (const start of ["3-5", "6-8"] as const) {
    const policy = visitPolicy(start);
    assert.notEqual(policy.fingerprint, DEFAULT_PRACTICE_POLICY.fingerprint);
    assert.equal(policy.visitWarmup, undefined);
    const [low] = { "3-5": [3], "6-8": [6] }[start];
    const runs = (practicePolicy: typeof policy) =>
      Array.from({ length: 12 }, (_, i) =>
        simulatePace(
          {
            type: "at grade",
            expected: visitPrior(start).start,
            level: low!,
            model: { kind: "probit", slip: 0.03 },
          },
          { practicePolicy, seed: `visit:${i}`, count: 2, gradeStart: false },
        ),
      );
    const visits = runs(policy);
    const first = mean(visits.map((run) => run.steps[0]!.grade));
    const before = runs(DEFAULT_PRACTICE_POLICY);
    assert.ok(
      first > mean(before.map((run) => run.steps[0]!.grade)) + 0.3,
      `${start}: opens nearer the band`,
    );
    // Below the band's middle still: never a harder start than was chosen.
    assert.ok(first <= low! + 0.5, `${start}: from the easy end (${first})`);
    for (const { steps } of visits)
      if (!steps[0]!.correct)
        assert.ok(steps[1]!.grade < steps[0]!.grade, `${start}: steps down`);
  }
});

test("a learner with an account is planned as before the visit's own start", () => {
  const { visitWarmup: _, ...parameters } = practiceParameters();
  const without = createPracticePolicy(parameters);
  assert.equal(visitPolicy("3-5", without), without);
  assert.equal(
    defaultSelectionDigest((options) =>
      planMixedPractice({ ...options, policy: DEFAULT_PRACTICE_POLICY }),
    ),
    defaultSelectionDigest((options) =>
      planMixedPractice({ ...options, policy: without }),
    ),
  );
});
