/* The warm start against the policy before it, on the same simulated
   learners and seeds: how many of the first answers are right, how fast the
   served problems come down after a miss, and how close the level shown is
   after 10, 20 and 40 answers. Runs the real planner, estimator and grader
   (tests/climb-simulation.fixture.ts).

     npx tsx scripts/simulate-warm-start.ts [seeds=24] [problems=40]

   Synthetic regression scenarios, not evidence about real learners. */
import {
  DEFAULT_PRACTICE_POLICY,
  GRADE_COVERAGE_PRACTICE_POLICY,
} from "../src/learning/practice-policy";
import {
  simulateClimb,
  warmCases,
  type ClimbRun,
} from "../tests/climb-simulation.fixture";

const seeds = Number(process.argv[2] ?? 24);
const count = Number(process.argv[3] ?? 40);
const policies = [
  ["v5", GRADE_COVERAGE_PRACTICE_POLICY],
  ["v6", DEFAULT_PRACTICE_POLICY],
] as const;
const mean = (values: number[]) =>
  values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
const right = (runs: ClimbRun[], from: number, to: number) =>
  `${Math.round(
    100 *
      mean(
        runs.flatMap((run) =>
          run.steps.slice(from - 1, to).map((step) => (step.correct ? 1 : 0)),
        ),
      ),
  )}%`;
const error = (runs: ClimbRun[], level: number, at: number) =>
  mean(runs.map((run) => Math.abs(run.steps[at - 1]!.level - level))).toFixed(
    2,
  );
/** After each miss in answers 1–2: how far below the easiest problem
 * missed so far the next problem is served, on average, and the smallest such
 * drop (runs counted once per miss). */
const drop = (runs: ClimbRun[]) => {
  const gaps = runs.flatMap((run) =>
    [0, 1].flatMap((i) => {
      if (run.steps[i]!.correct) return [];
      const missed = run.steps
        .slice(0, i + 1)
        .filter((step) => !step.correct)
        .map((step) => step.grade);
      return [Math.min(...missed) - run.steps[i + 1]!.grade];
    }),
  );
  return gaps.length
    ? `${mean(gaps).toFixed(1)}, least ${Math.min(...gaps).toFixed(1)} (${gaps.length})`
    : "-";
};
const served = (runs: ClimbRun[]) =>
  [0, 1, 2, 3, 4]
    .map((i) => mean(runs.map((run) => run.steps[i]!.grade)).toFixed(1))
    .join(" ");

console.log(
  `| Learner | Below start | Policy | Right 1–5 | Right 6–10 | Mean grade served 1–5 | Next problem below a miss in 1–2: mean, least (misses) | Error at 10 | at 20 | at ${count} |`,
);
console.log("|---|---:|---|---:|---:|---|---:|---:|---:|---:|");
for (const { name, learner, below } of warmCases)
  for (const [label, policy] of policies) {
    const runs = Array.from({ length: seeds }, (_, i) =>
      simulateClimb(learner, { seed: `${name}:${i}`, count, policy }),
    );
    console.log(
      `| ${name} | ${below} | ${label} | ${right(runs, 1, 5)} | ${right(runs, 6, 10)} | ${served(runs)} | ${drop(runs)} | ${error(runs, learner.level, 10)} | ${error(runs, learner.level, 20)} | ${error(runs, learner.level, count)} |`,
    );
  }
