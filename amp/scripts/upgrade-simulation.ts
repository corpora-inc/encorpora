/** Runs simulated learners through a local UpGrade instance and checks what
 * comes back. No database, no real learner: every participant is made up here.
 *
 *   AMP_UPGRADE_URL=http://localhost:3030 AMP_UPGRADE_API_KEY=… \
 *   AMP_UPGRADE_API_SECRET=… npx tsx scripts/upgrade-simulation.ts
 *
 * It creates three experiments through UpGrade's admin API (local instances
 * accept that without sign-in), one per unit of assignment AMP would use:
 *
 *   simulation/individual  each learner gets one condition
 *   simulation/group       each class gets one condition
 *   simulation/within      each learner gets a new condition at every visit
 *
 * then registers 240 learners in 12 classes, asks for their conditions,
 * marks the decision points, logs outcome numbers with an effect planted in
 * them, and compares UpGrade's own counts and averages with a local tally.
 * It exits non-zero when a check fails. */
import { randomUUID } from "node:crypto";
import { studyId } from "../src/research/study-id.js";
import {
  upgradeClient,
  upgradeConfigFrom,
  UpgradeError,
  type Assignment,
} from "../src/research/upgrade.js";

const config = upgradeConfigFrom();
if (!config) throw new Error("Set AMP_UPGRADE_URL to a local UpGrade instance");
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(config.url))
  throw new Error("The simulation only runs against a local instance");

const SCHOOLS = 4;
const CLASSES_PER_SCHOOL = 3;
const LEARNERS_PER_CLASS = 20;
const VISITS_PER_LEARNER = 5;
const TAG = "amp-simulation";

/** Deterministic, so two runs make the same learners and the same outcomes. */
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = random(20261210);

async function admin<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const response = await fetch(`${config!.url}/api/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  if (!response.ok)
    throw new Error(
      `${method} ${path}: ${response.status} ${text.slice(0, 400)}`,
    );
  return (text ? JSON.parse(text) : undefined) as T;
}

type Experiment = {
  id: string;
  name: string;
  tags: string[];
  conditions: { id: string; conditionCode: string }[];
  queries: { id: string; name: string }[];
};

const everyone = [
  {
    segment: {
      individualForSegment: [],
      groupForSegment: [{ groupId: "All", type: "All" }],
      subSegments: [],
      type: "private",
    },
  },
];
const nobody = [
  {
    segment: {
      individualForSegment: [],
      groupForSegment: [],
      subSegments: [],
      type: "private",
    },
  },
];

function experiment(input: {
  name: string;
  site: string;
  target: string;
  conditions: string[];
  unit: "individual" | "group" | "within-subjects";
  metric: string;
}) {
  const weight = 100 / input.conditions.length;
  return {
    name: input.name,
    description: "Simulated learners only",
    context: [config!.context],
    state: "inactive",
    type: "Simple",
    tags: [TAG],
    filterMode: "includeAll",
    assignmentAlgorithm: "random",
    postExperimentRule: "continue",
    assignmentUnit: input.unit,
    consistencyRule: input.unit === "group" ? "group" : "individual",
    ...(input.unit === "group" ? { group: "class" } : {}),
    ...(input.unit === "within-subjects" ? { conditionOrder: "random" } : {}),
    conditions: input.conditions.map((code, index) => ({
      id: randomUUID(),
      conditionCode: code,
      name: code,
      // Weights must total 100; the last one takes the rounding.
      assignmentWeight:
        index === input.conditions.length - 1
          ? 100 - Math.floor(weight) * (input.conditions.length - 1)
          : Math.floor(weight),
      order: index + 1,
    })),
    partitions: [
      {
        id: randomUUID(),
        site: input.site,
        target: input.target,
        description: input.name,
        order: 1,
        excludeIfReached: false,
      },
    ],
    experimentSegmentInclusion: everyone,
    experimentSegmentExclusion: nobody,
    conditionPayloads: [],
    queries: [
      {
        name: `Mean ${input.metric}`,
        query: { operationType: "avg" },
        metric: { key: input.metric },
        repeatedMeasure: "MOST RECENT",
      },
    ],
  };
}

const failures: string[] = [];
function check(label: string, ok: boolean, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? `: ${detail}` : ""}`);
  if (!ok) failures.push(label);
}
const mean = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / (values.length || 1);
const round = (value: number) => Math.round(value * 100) / 100;

// ---- Set up ---------------------------------------------------------------

const existing = await admin<Experiment[]>("GET", "experiments");
for (const old of existing.filter((e) => e.tags?.includes(TAG))) {
  // UpGrade refuses to delete a running experiment; archive it first.
  await admin("POST", "experiments/state", {
    experimentId: old.id,
    state: "archived",
  });
  await admin("DELETE", `experiments/${old.id}`);
}

const individual = await admin<Experiment>(
  "POST",
  "experiments",
  experiment({
    name: "AMP simulation: individual",
    site: "simulation",
    target: "individual",
    conditions: ["control", "variant"],
    unit: "individual",
    metric: "independentCorrect",
  }),
);
const group = await admin<Experiment>(
  "POST",
  "experiments",
  experiment({
    name: "AMP simulation: group",
    site: "simulation",
    target: "group",
    conditions: ["dose-1", "dose-2", "dose-3"],
    unit: "group",
    metric: "activeMinutes",
  }),
);
const within = await admin<Experiment>(
  "POST",
  "experiments",
  experiment({
    name: "AMP simulation: within-subjects",
    site: "simulation",
    target: "within",
    conditions: ["control", "variant"],
    unit: "within-subjects",
    metric: "problemsAttempted",
  }),
);

const client = upgradeClient(config);
const key = { bytes: Buffer.alloc(32, 7) };
const id = (entity: "learner" | "class" | "school", n: number) =>
  studyId(key, "simulation", entity, String(n));

// A learner who arrives before the experiment starts gets no condition.
const early = id("learner", 100000 + Math.floor(rand() * 1000));
await client.init({ id: early });
check(
  "no condition before an experiment is running",
  (await client.assignment(early, {
    site: "simulation",
    target: "individual",
  })) === null,
);

for (const e of [individual, group, within])
  await admin("POST", "experiments/state", {
    experimentId: e.id,
    state: "enrolling",
  });

// ---- Run learners ---------------------------------------------------------

type Row = {
  learner: string;
  class: string;
  individual: string | null;
  group: string | null;
  within: string[];
  independentCorrect: number | null;
  activeMinutes: number | null;
};
const rows: Row[] = [];
const timings: Record<string, number[]> = {
  init: [],
  assignment: [],
  mark: [],
  log: [],
};
async function timed<T>(name: string, work: () => Promise<T>): Promise<T> {
  const start = performance.now();
  try {
    return await work();
  } finally {
    timings[name]!.push(performance.now() - start);
  }
}

const started = performance.now();
let learnerNumber = 0;
for (let school = 0; school < SCHOOLS; school++) {
  for (let room = 0; room < CLASSES_PER_SCHOOL; room++) {
    const classId = id("class", school * 10 + room);
    const schoolId = id("school", school);
    const gradeBand = ["k-2", "3-5", "6-8"][room]!;
    for (let seat = 0; seat < LEARNERS_PER_CLASS; seat++) {
      const learner = id("learner", learnerNumber++);
      await timed("init", () =>
        client.init({
          id: learner,
          groups: {
            class: [classId],
            school: [schoolId],
            gradeBand: [gradeBand],
          },
          workingGroup: { class: classId, school: schoolId },
        }),
      );
      const row: Row = {
        learner,
        class: classId,
        individual: null,
        group: null,
        within: [],
        independentCorrect: null,
        activeMinutes: null,
      };

      // Group: every learner reaches this one.
      const groupAssignment = await timed("assignment", () =>
        client.assignment(learner, { site: "simulation", target: "group" }),
      );
      if (groupAssignment) {
        await timed("mark", () => client.mark(learner, groupAssignment, true));
        row.group = groupAssignment.condition;
      }

      // Individual: one learner in five never reaches the decision point,
      // so is never marked and never enters the experiment's data.
      const reaches = rand() < 0.8;
      let individualAssignment: Assignment | null = null;
      if (reaches) {
        individualAssignment = await timed("assignment", () =>
          client.assignment(learner, {
            site: "simulation",
            target: "individual",
          }),
        );
        if (individualAssignment) {
          const applied = individualAssignment;
          await timed("mark", () => client.mark(learner, applied, true));
          row.individual = applied.condition;
        }
      }

      // Within-subjects: a new condition at every visit.
      for (let visit = 0; visit < VISITS_PER_LEARNER; visit++) {
        const withinAssignment = await timed("assignment", () =>
          client.assignment(learner, { site: "simulation", target: "within" }),
        );
        if (!withinAssignment) break;
        await timed("mark", () =>
          client.mark(learner, withinAssignment, true, `visit-${visit}`),
        );
        row.within.push(withinAssignment.condition);
      }

      // Outcomes, with effects planted: the variant adds two independent
      // corrects, and each dose step adds six active minutes.
      row.independentCorrect =
        Math.round(6 + rand() * 6) + (row.individual === "variant" ? 2 : 0);
      row.activeMinutes =
        Math.round(30 + rand() * 20) +
        6 *
          Math.max(0, ["dose-1", "dose-2", "dose-3"].indexOf(row.group ?? ""));
      await timed("log", () =>
        client.log(learner, {
          independentCorrect: row.independentCorrect!,
          activeMinutes: row.activeMinutes!,
          problemsAttempted: Math.round(20 + rand() * 30),
        }),
      );
      rows.push(row);
    }
  }
}
const seconds = (performance.now() - started) / 1000;

// ---- Check ----------------------------------------------------------------

console.log(
  `\n${rows.length} learners, ${Object.values(timings).flat().length} calls in ${round(seconds)} s`,
);
for (const [name, values] of Object.entries(timings)) {
  const sorted = [...values].sort((a, b) => a - b);
  console.log(
    `  ${name.padEnd(10)} n=${String(sorted.length).padStart(4)}  median ${round(sorted[Math.floor(sorted.length / 2)]!)} ms  p95 ${round(sorted[Math.floor(sorted.length * 0.95)]!)} ms`,
  );
}
console.log("");

const tally = (values: (string | null)[]) => {
  const counts: Record<string, number> = {};
  for (const value of values)
    if (value) counts[value] = (counts[value] ?? 0) + 1;
  return counts;
};

const individualCounts = tally(rows.map((row) => row.individual));
check(
  "individual: both conditions used, roughly evenly",
  Math.abs((individualCounts.control ?? 0) - (individualCounts.variant ?? 0)) <
    rows.length * 0.25 && Object.keys(individualCounts).length === 2,
  JSON.stringify(individualCounts),
);

const byClass = new Map<string, Set<string>>();
for (const row of rows)
  if (row.group)
    byClass.set(
      row.class,
      (byClass.get(row.class) ?? new Set()).add(row.group),
    );
check(
  "group: one condition per class",
  byClass.size === SCHOOLS * CLASSES_PER_SCHOOL &&
    [...byClass.values()].every((conditions) => conditions.size === 1),
  JSON.stringify(tally([...byClass.values()].map((set) => [...set][0]!))),
);

const mixed = rows.filter((row) => new Set(row.within).size > 1).length;
check(
  "within-subjects: conditions vary within a learner",
  mixed > rows.length * 0.8 &&
    rows.every((row) => row.within.length === VISITS_PER_LEARNER),
  `${mixed} of ${rows.length} learners saw both`,
);

// The same learner asking again gets the same answer.
const again = rows.find((row) => row.individual)!;
check(
  "a repeat request returns the same condition",
  (
    await client.assignment(again.learner, {
      site: "simulation",
      target: "individual",
    })
  )?.condition === again.individual,
);

// UpGrade's own enrollment counts match the local tally.
const stats = await admin<
  {
    id: string;
    users: number;
    groups: number;
    conditions: { id: string; users: number; groups: number }[];
  }[]
>("POST", "stats/enrollment", {
  experimentIds: [individual.id, group.id, within.id],
});
const stat = (e: Experiment) => stats.find((s) => s.id === e.id);
const marked = rows.filter((row) => row.individual).length;
check(
  "individual: UpGrade counts only learners who reached the decision point",
  stat(individual)?.users === marked,
  `UpGrade ${stat(individual)?.users}, marked here ${marked} of ${rows.length}`,
);
check(
  "group: UpGrade counts every learner and every class",
  stat(group)?.users === rows.length &&
    stat(group)?.groups === SCHOOLS * CLASSES_PER_SCHOOL,
  `UpGrade ${stat(group)?.users} learners in ${stat(group)?.groups} classes`,
);

// UpGrade's averages match the local ones, so the planted effects show.
async function upgradeMeans(e: Experiment) {
  const analysed = await admin<
    {
      id: string;
      mainEffect: { conditionId: string; result: number | string }[];
    }[]
  >("POST", "query/analyse", { queryIds: e.queries.map((q) => q.id) });
  const means: Record<string, number> = {};
  for (const effect of analysed[0]?.mainEffect ?? []) {
    const code = e.conditions.find((c) => c.id === effect.conditionId);
    if (code) means[code.conditionCode] = round(Number(effect.result));
  }
  return means;
}
const localMeans = (
  field: "individual" | "group",
  outcome: "independentCorrect" | "activeMinutes",
) => {
  const means: Record<string, number> = {};
  for (const code of new Set(rows.map((row) => row[field])))
    if (code)
      means[code] = round(
        mean(
          rows.filter((row) => row[field] === code).map((row) => row[outcome]!),
        ),
      );
  return means;
};
const same = (a: Record<string, number>, b: Record<string, number>) =>
  Object.keys(a).length > 0 &&
  Object.keys(a).length === Object.keys(b).length &&
  Object.keys(a).every((code) => Math.abs(a[code]! - (b[code] ?? NaN)) < 0.02);

const individualUpgrade = await upgradeMeans(individual);
const individualLocal = localMeans("individual", "independentCorrect");
check(
  "individual: UpGrade's averages match the local tally",
  same(individualUpgrade, individualLocal),
  `UpGrade ${JSON.stringify(individualUpgrade)}, here ${JSON.stringify(individualLocal)}`,
);
const groupUpgrade = await upgradeMeans(group);
const groupLocal = localMeans("group", "activeMinutes");
check(
  "group: UpGrade's averages match the local tally",
  same(groupUpgrade, groupLocal),
  `UpGrade ${JSON.stringify(groupUpgrade)}, here ${JSON.stringify(groupLocal)}`,
);

// A participant UpGrade has never seen is refused, not silently assigned.
let refused: number | undefined;
try {
  await client.assignment(id("learner", 999999), {
    site: "simulation",
    target: "individual",
  });
} catch (error) {
  refused = error instanceof UpgradeError ? error.status : undefined;
}
check("an unregistered participant is refused", refused === 404, `${refused}`);

// With client sign-in on, a good token passes and a bad one is refused.
const setting = await admin<{ toCheckAuth: boolean; toFilterMetric: boolean }>(
  "GET",
  "setting",
);
await admin("POST", "setting", {
  toCheckAuth: true,
  toFilterMetric: setting.toFilterMetric ?? false,
});
try {
  let good = true;
  try {
    await client.assignment(again.learner, {
      site: "simulation",
      target: "individual",
    });
  } catch {
    good = false;
  }
  let bad: number | undefined;
  try {
    await upgradeClient({ ...config, apiSecret: "wrong" }).assignment(
      again.learner,
      { site: "simulation", target: "individual" },
    );
  } catch (error) {
    bad = error instanceof UpgradeError ? error.status : undefined;
  }
  check(
    "client sign-in: AMP's token passes, a wrong one is refused",
    good && bad === 401,
    `good ${good}, wrong ${bad}`,
  );
} finally {
  await admin("POST", "setting", {
    toCheckAuth: setting.toCheckAuth ?? false,
    toFilterMetric: setting.toFilterMetric ?? false,
  });
}

console.log(
  failures.length
    ? `\n${failures.length} check(s) failed`
    : "\nEvery check passed",
);
process.exitCode = failures.length ? 1 : 0;
