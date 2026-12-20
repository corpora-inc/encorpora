import test from "node:test";
import assert from "node:assert/strict";
import type { CurriculumGoal } from "../src/curriculum/alignment/contracts.js";
import { skills } from "../src/curriculum/catalog.js";
import { lessons } from "../src/content/lessons.js";
import { defaultPracticeSettings } from "../src/learning/practice-settings.js";
import { templateRole } from "../src/learning/placement.js";
import { templates } from "../src/math/engine.js";
import {
  figureCapabilities,
  responseCapabilities,
} from "../src/math/contracts.js";
import {
  mixedCurriculumGoals,
  templateGrade,
} from "../src/server/mixed-practice.js";
import { serveBatch } from "../src/server/practice-serve.js";
import type {
  LearnerTransaction,
  SavedProblem,
} from "../src/server/repository.js";
import {
  composeWorkbook,
  printable,
  workbookMinutes,
} from "../src/workbook/compose.js";
import { planWorkbook } from "../src/workbook/routes.js";
const current = {
  overall: { level: 4, sd: 0.5, answered: 25, independent: 23 },
  expected: 4,
  strands: {},
};
const date = "2026-12-01",
  now = Date.parse(date);
const nodes = new Map(skills.map((s) => [s.id, s]));
const families = templates.filter(
  (t) =>
    templateGrade(t, nodes) === 4 &&
    printable(t) &&
    templateRole(t.id) === "assessment",
);
const revision = "example@1/lesson";
const goal: CurriculumGoal = {
  revision,
  links: families.map((t) => ({
    skillId: t.skillId,
    templateIds: [t.id],
    distance: 0,
    role: "target",
  })),
};
const options = {
  count: 1,
  figureCapabilities: [...figureCapabilities],
  responseCapabilities: [...responseCapabilities],
};
function context() {
  let calls = 0;
  let saved: SavedProblem[] = [];
  const settings = defaultPracticeSettings();
  const tx = {
    satMathFocus: async () => false,
    trialRemaining: async () => null,
    recentAttempts: async () => [],
    skillEvidence: async () => [],
    frontier: async () => current,
    practiceSettings: async () => settings,
    curriculumGoals: async () => {
      calls++;
      return [goal];
    },
    recentSkips: async () => [],
    recentWorkbooks: async () => [],
    workbooks: async () => [],
    saveLevelDay: async () => {},
    saveProblems: async (problems: SavedProblem[]) => {
      saved = problems;
    },
    problem: async (id: string) => saved.find((p) => p.public.id === id),
    attemptByProblem: async () => undefined,
  } as unknown as LearnerTransaction;
  return { tx, settings, calls: () => calls, saved: () => saved };
}
test("only new mixed problems read the teacher's goals, and only the internal trace retains them", async () => {
  const { tx, settings, calls, saved } = context();
  const batch = await serveBatch(tx, "learner", options, { development: true });
  assert.equal(calls(), 1);
  assert.ok(JSON.stringify(saved()[0]!.selection).includes(revision));
  assert.ok(!JSON.stringify(batch).includes(revision));
  const resume = await serveBatch(
    tx,
    "learner",
    { ...options, resumeProblemId: batch.problems[0]!.id },
    { development: true },
  );
  assert.deepEqual(resume.problems, batch.problems);
  const t = families[0]!;
  await serveBatch(
    tx,
    "learner",
    { ...options, templateId: t.id },
    { development: true },
  );
  await serveBatch(
    tx,
    "learner",
    { ...options, recoveryStrand: "number" },
    { development: true },
  );
  settings.focusSkillId = t.skillId;
  await serveBatch(tx, "learner", options, { development: true });
  assert.equal(saved()[0]!.public.skillId, t.skillId);
  settings.focusSkillId = null;
  tx.satMathFocus = async () => true;
  await serveBatch(tx, "learner", options, { development: true });
  assert.equal(calls(), 1);
  assert.ok(!JSON.stringify(saved()[0]!.selection).includes(revision));
});

test("the optional provider adds no settings reads to an unconfigured pack or workbook", async () => {
  assert.equal(
    await mixedCurriculumGoals({
      satMathFocus: async () => assert.fail(),
      practiceSettings: async () => assert.fail(),
    }),
    undefined,
  );
  const { tx, settings } = context();
  assert.deepEqual(await mixedCurriculumGoals(tx, { satMathFocus: false }), [
    goal,
  ]);
  settings.focusSkillId = families[0]!.skillId;
  assert.equal(
    await mixedCurriculumGoals(tx, { satMathFocus: false }),
    undefined,
  );
  settings.focusSkillId = null;
  tx.satMathFocus = async () => true;
  assert.equal(await mixedCurriculumGoals(tx), undefined);
});

test("a new mixed print plan uses the current goals while a reprint and directed plans bypass them", async () => {
  const { tx, calls } = context();
  const request = { date, minutes: 30 as const, paper: "letter" as const };
  const rules = { allowed: () => {} };
  const planned = await planWorkbook(tx, "learner", request, now, rules);
  assert.ok("compose" in planned);
  assert.deepEqual(planned.compose.curriculumGoals, [goal]);
  for (const extra of [
    { focusSkill: families[0]!.skillId },
    { choices: { areas: ["number"], lean: "level" as const, lesson: false } },
    { choices: { areas: [], lean: "stretch" as const, lesson: true } },
    {
      choices: {
        areas: [],
        lean: "level" as const,
        lesson: true,
        skills: [families[0]!.skillId],
      },
    },
  ])
    await planWorkbook(tx, "learner", { ...request, ...extra }, now, rules);
  const record = {
    ...planned.record,
    code: "fixed",
    spec: composeWorkbook({ ...planned.compose, templates, skills, lessons }),
  };
  tx.workbooks = async () => [record];
  const reprint = await planWorkbook(
    tx,
    "learner",
    { ...request, number: 1 },
    now,
    rules,
  );
  assert.deepEqual(reprint, { status: 200, record });
  assert.equal(calls(), 1);
});

test("paper favors a fresh on-level family without changing warmup, review or challenge", () => {
  const plan = {
    date,
    templates,
    skills,
    lessons,
    learnerKey: "paper",
    frontier: current,
    choices: { lesson: false },
    evidence: [],
    now,
    minutes: 30 as const,
  };
  const baseline = composeWorkbook(plan);
  const alreadyUsed = new Set(
    baseline.sections.flatMap((s) => s.items.map((i) => i.skillId)),
  );
  let promoted = false;
  for (const t of families) {
    if (alreadyUsed.has(t.skillId)) continue;
    const target = [
      {
        revision,
        links: [
          {
            skillId: t.skillId,
            templateIds: [t.id],
            role: "target" as const,
            distance: 0,
          },
        ],
      },
    ];
    const guided = composeWorkbook({ ...plan, curriculumGoals: target });
    const rest = (spec: typeof guided) =>
      spec.sections.filter((s) => s.kind !== "practice");
    assert.deepEqual(rest(guided), rest(baseline));
    const practice = guided.sections.find((s) => s.kind === "practice")!.items;
    if (!practice.some((i) => i.templateId === t.id)) continue;
    assert.ok(workbookMinutes(guided) <= plan.minutes);
    assert.equal(new Set(practice.map((i) => i.skillId)).size, practice.length);
    for (const s of new Set(practice.map((i) => i.strand)))
      assert.ok(practice.filter((i) => i.strand === s).length <= 2);
    assert.deepEqual(
      composeWorkbook({ ...plan, curriculumGoals: target }),
      guided,
    );
    for (const extra of [
      { recentTemplateIds: [t.id] },
      { history: [guided] },
      { focusSkill: families[0]!.skillId },
      { choices: { lean: "easier" as const } },
    ]) {
      assert.deepEqual(
        composeWorkbook({ ...plan, ...extra, curriculumGoals: target }),
        composeWorkbook({ ...plan, ...extra }),
      );
    }
    promoted = true;
    break;
  }
  assert.ok(promoted);
});
