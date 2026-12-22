/* Where a visit's first problem opens (practice-policy.ts `visitWarmup`)
   against a new learner's warm start (`warmup`), on the same simulated
   visitors and seeds: for each band a visitor can choose, visitors whose
   level is below, in and above it. Runs the real planner and estimator from
   the visit's own start (tests/placement-pace.fixture.ts).

     npx tsx scripts/simulate-visit-start.ts [seeds=200] [levelOffset,uncertaintyWeight ...] [--starts 3-5,6-8]

   Synthetic regression scenarios, not evidence about real visitors. */
import {
  createPracticePolicy,
  DEFAULT_PRACTICE_POLICY,
  practiceParameters,
  visitPolicy,
} from "../src/learning/practice-policy";
import {
  VISIT_ANSWERS,
  visitPrior,
  type VisitStart,
} from "../src/learning/visit-start";
import {
  errorAt,
  simulatePace,
  type PaceRun,
} from "../tests/placement-pace.fixture";

const seeds = Number(process.argv[2] ?? 200);
/** The grades each choice names. */
const bands: Record<VisitStart, [number, number]> = {
  "k-2": [0, 2],
  "3-5": [3, 5],
  "6-8": [6, 8],
  "algebra-1": [9, 9],
  geometry: [10, 10],
  "algebra-2": [11, 11],
  precalculus: [12, 12],
  "not-sure": [0, 12],
};
const candidate = (values: string) => {
  const [levelOffset, uncertaintyWeight] = values.split(",").map(Number);
  const parameters = practiceParameters();
  return createPracticePolicy({
    ...parameters,
    warmup: { ...parameters.warmup, levelOffset, uncertaintyWeight },
  });
};
/** `--starts 3-5,6-8`: only these. */
const at = process.argv.indexOf("--starts");
const only = at < 0 ? null : process.argv[at + 1]!.split(",");
const candidates = process.argv.slice(3, at < 0 ? undefined : at);
const policiesOf = (start: VisitStart) => [
  ["before", DEFAULT_PRACTICE_POLICY] as const,
  ["after", visitPolicy(start)] as const,
  ...candidates.map((v) => [v, candidate(v)] as const),
];
const mean = (values: number[]) =>
  values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
const share = (values: boolean[]) =>
  values.length ? `${Math.round(100 * mean(values.map(Number)))}%` : "-";

console.log(
  "| Start | Visitor | Policy | First problem's grade: mean (10th–90th) | First right | Right 1–3 | Second problem below a first miss, least | Error of level at 8 | at 8, worst tenth |",
);
console.log("|---|---|---|---|---:|---:|---:|---:|---:|");
for (const [start, [lo, hi]] of Object.entries(bands) as [
  VisitStart,
  [number, number],
][]) {
  if (only && !only.includes(start)) continue;
  const within = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const groups: [string, number[]][] = [
    ["below", [lo - 2, lo - 1].filter((level) => level >= -1)],
    ["in it", within],
    ["above", [hi + 1, hi + 2].filter((level) => level <= 13)],
  ];
  const prior = visitPrior(start);
  for (const [group, levels] of groups)
    for (const [label, practicePolicy] of levels.length
      ? policiesOf(start)
      : []) {
      const runs: PaceRun[] = levels.flatMap((level) =>
        Array.from({ length: Math.ceil(seeds / levels.length) }, (_, i) =>
          simulatePace(
            {
              type: "at grade",
              expected: prior.start,
              level,
              model: { kind: "probit", slip: 0.03 },
            },
            {
              practicePolicy,
              seed: `${level}:${i}`,
              count: VISIT_ANSWERS,
              startSd: prior.startSd,
              gradeStart: prior.gradeStart,
            },
          ),
        ),
      );
      const first = runs
        .map((run) => run.steps[0]!.grade)
        .sort((a, b) => a - b);
      const at = (q: number) =>
        first[Math.floor(q * (first.length - 1))]!.toFixed(1);
      const drops = runs
        .filter((run) => !run.steps[0]!.correct)
        .map((run) => run.steps[0]!.grade - run.steps[1]!.grade);
      const errors = runs
        .map((run) => errorAt(run, VISIT_ANSWERS))
        .sort((a, b) => a - b);
      console.log(
        `| ${start} | ${group} | ${label} | ${mean(first).toFixed(1)} (${at(0.1)}–${at(0.9)}) | ${share(runs.map((run) => run.steps[0]!.correct))} | ${share(runs.flatMap((run) => run.steps.slice(0, 3).map((step) => step.correct)))} | ${drops.length ? Math.min(...drops).toFixed(1) : "-"} | ${mean(errors).toFixed(2)} | ${errors[Math.floor(0.9 * (errors.length - 1))]!.toFixed(2)} |`,
      );
    }
}
