import assert from "node:assert/strict";
import test from "node:test";
import type {
  CurriculumGoal,
  PracticeLink,
} from "../src/curriculum/alignment/contracts.js";
import { curriculumPreference } from "../src/learning/curriculum-preference.js";
import type { Frontier } from "../src/learning/frontier.js";
import {
  DEFAULT_CURRICULUM_POLICY,
  createPracticePolicy,
  practiceParameters,
} from "../src/learning/practice-policy.js";
import { selectionDistribution } from "../src/learning/selection-policy.js";
import type { TemplateMetadata } from "../src/math/contracts.js";
import { uniquePoolChoices } from "../src/offline/repository.js";
import { projectSkillEvidence } from "../src/server/evidence.js";
import { planMixedPractice } from "../src/server/mixed-practice.js";
import type { Outcome } from "../src/server/repository.js";

const now = Date.parse("2026-11-19T13:00:00Z");
const family = (id: string, skillId = id): TemplateMetadata => ({
  id,
  skillId,
  title: id,
  description: id,
  version: 1,
  gradeBand: "3–5",
});
const first = family("target-a", "component");
const sibling = family("target-b", "component");
const near = family("near");
const other = family("other");
const distant = { ...family("far"), gradeBand: "9–12" as const };
const templates = [first, sibling, near, other, distant];
const skills = ["component", "near", "other", "far"].map((id) => ({
  id,
  strand: id,
  prerequisites: [],
}));
const target: PracticeLink = {
  skillId: first.skillId,
  templateIds: [first.id],
  role: "target",
  distance: 0,
};
const goal = (...links: PracticeLink[]): CurriculumGoal => ({
  revision: "example@1/lesson",
  links,
});
const active = [goal(target)];
const frontier: Frontier = {
  overall: { level: 4.5, sd: 0, answered: 25, independent: 23 },
  expected: 4,
  strands: {},
};
const plan = {
  templates,
  skills,
  attempts: [],
  evidence: [],
  frontier,
  count: 1,
  now,
  seed: "course",
};
const outcome = (t: TemplateMetadata, i: number): Outcome => ({
  id: String(i),
  requestId: String(i),
  problemId: String(i),
  templateId: t.id,
  skillId: t.skillId,
  correct: true,
  assisted: false,
  answer: "1",
  response: "1",
  explanation: [],
  createdAt: new Date(now - (10 - i) * 86400000).toISOString(),
});
const stats = (observations: Outcome[]) =>
  new Map(projectSkillEvidence(observations).map((o) => [o.skillId, o]));
const close = (x: number, y: number) =>
  assert.ok(Math.abs(x - y) < 1e-10, `${x} differs from ${y}`);

test("a family's exact blended probability equals the product of the three conditional draws", () => {
  const candidates = templates.map((template) => ({
    template,
    score: template === distant ? 0 : 100,
  }));
  const budget = ({ template }: (typeof candidates)[number]) => ({
    objectiveId: template === other ? "second" : "first",
    importance: 1,
    skillWeight: 1,
    familyWeight: 1,
  });
  const preference = curriculumPreference(active, new Map());
  const entries = selectionDistribution(
    candidates,
    budget,
    undefined,
    preference,
  );
  assert.equal(entries.length, 4);
  let sum = 0;
  for (const { candidate, trace } of entries) {
    const { curriculum } = trace;
    assert.ok(curriculum);
    assert.equal(curriculum.policyVersion, DEFAULT_CURRICULUM_POLICY.version);
    assert.deepEqual(curriculum.revisions, ["example@1/lesson"]);
    close(curriculum.share, 0.6);
    close(
      curriculum.preferenceProbability,
      Number(candidate.template === first),
    );
    close(
      trace.probability,
      0.4 * curriculum.baselineProbability +
        0.6 * curriculum.preferenceProbability,
    );
    close(
      trace.probability,
      trace.objectiveProbability *
        trace.skillProbability *
        trace.familyProbability,
    );
    sum += trace.probability;
  }
  close(sum, 1);
  close(
    entries.find((e) => e.candidate.template === first)!.trace.probability,
    0.65,
  );
  close(
    entries.find((e) => e.candidate.template === sibling)!.trace.probability,
    0.05,
  );
  const changed = practiceParameters();
  changed.curriculum = { ...DEFAULT_CURRICULUM_POLICY, share: 0.25 };
  const policy = createPracticePolicy(changed);
  assert.equal(
    planMixedPractice({ ...plan, policy, curriculumGoals: active })[0]!
      .selection?.curriculum?.share,
    0.25,
  );
  changed.curriculum.share = 0;
  assert.deepEqual(
    planMixedPractice({
      ...plan,
      policy: createPracticePolicy(changed),
      curriculumGoals: active,
    }),
    planMixedPractice({ ...plan, policy: createPracticePolicy(changed) }),
  );
  changed.curriculum.share = 1.2;
  assert.throws(() => createPracticePolicy(changed));
});

test("seeded mixed and strict offline draws keep variety, the ceiling and a baseline share", (t) => {
  let normal = 0,
    focused = 0;
  for (let i = 0; i < 500; i++) {
    const run = { ...plan, seed: String(i), strictCeiling: i % 2 === 0 };
    const base = planMixedPractice(run);
    const result = planMixedPractice({ ...run, curriculumGoals: active });
    if (base[0]!.template === first) normal++;
    if (result[0]!.template === first) focused++;
    assert.notEqual(result[0]!.template, distant);
    close(result[0]!.selection!.curriculum!.share, 0.6);
    assert.deepEqual(
      result,
      planMixedPractice({ ...run, curriculumGoals: [...active, ...active] }),
    );
  }
  t.diagnostic(
    `Across 500 seeds, one target family drew ${normal} times at baseline and ${focused} under guidance.`,
  );
  // Three equal objectives, two families for one. 1/6 becomes 2/3.
  assert.ok(normal > 48 && normal < 124, String(normal));
  assert.ok(focused > 288 && focused < 378, String(focused));
  const packed = uniquePoolChoices(
    planMixedPractice({
      ...plan,
      count: 5,
      strictCeiling: true,
      curriculumGoals: active,
    }),
  );
  assert.ok(packed.length >= 3);
  assert.ok(packed.every((choice) => choice.template !== distant));
  assert.equal(packed.length, new Set(packed.map((c) => c.template.id)).size);
});

test("evidence fades guidance, without sibling, assisted or partial credit", () => {
  const direct = Array.from({ length: 5 }, (_, i) => outcome(first, i));
  const ready = stats(direct);
  const unrelated = Array.from({ length: 5 }, (_, i) => outcome(sibling, i));
  assert.equal(curriculumPreference(active, ready), undefined);
  assert.equal(
    curriculumPreference(active, stats(unrelated))?.weight(first),
    1,
  );
  assert.equal(
    curriculumPreference(active, stats(unrelated))?.weight(sibling),
    0,
  );
  const weight = (observations: Outcome[]) =>
    curriculumPreference(active, stats(observations))?.weight(first);
  const partial = curriculumPreference(active, stats(direct.slice(0, 2)));
  close(weight(direct.slice(0, 2))!, 0.6);
  const candidates = templates
    .slice(0, 4)
    .map((template) => ({ template, score: 1 }));
  const draw = selectionDistribution(
    candidates,
    undefined,
    undefined,
    partial,
  )[0]!.trace;
  close(draw.curriculum!.share, 0.36);
  close(draw.probability, 0.64 / 6 + 0.36);
  assert.equal(weight([{ ...outcome(first, 0), assisted: true }]), 1);
  assert.equal(weight([{ ...outcome(first, 0), evidenceWeight: 0.5 }]), 1);
  const withOldMiss = [
    { ...outcome(first, 0), correct: false },
    ...unrelated.slice(1),
  ];
  assert.equal(stats(withOldMiss).get(first.skillId)?.status, "review-ready");
  assert.equal(weight(withOldMiss), 1);
  const evidence = [...ready.values()];
  assert.deepEqual(
    planMixedPractice({ ...plan, evidence, curriculumGoals: active }),
    planMixedPractice({ ...plan, evidence }),
  );
});

test("overlapping goals take the strongest link only, and optional neighbors never keep them open", () => {
  const prerequisite = {
    ...target,
    templateIds: undefined,
    role: "prerequisite" as const,
    skillId: near.skillId,
    distance: 0,
  };
  const related = {
    ...prerequisite,
    role: "related" as const,
    skillId: other.skillId,
  };
  const g1 = goal(target, prerequisite, related);
  const g2 = {
    ...goal({ ...target, templateIds: [sibling.id] }),
    revision: "b",
  };
  const pref = curriculumPreference([g1, g1, g2], new Map())!;
  assert.equal(pref.weight(first), 1);
  assert.equal(pref.weight(sibling), 1);
  assert.ok(pref.weight(near) > pref.weight(other));
  assert.ok(pref.weight(other) > 0);
  assert.deepEqual(pref.revisions, ["b", "example@1/lesson"]);
  const direct = Array.from({ length: 5 }, (_, i) => outcome(first, i));
  const inferred = goal(target, { ...prerequisite, distance: 1 }, related);
  assert.equal(curriculumPreference([inferred], stats(direct)), undefined);
  const available = curriculumPreference([g1], stats(direct))!;
  assert.equal(available.weight(first), 0);
  assert.ok(available.weight(near) > 0);
  assert.equal(
    curriculumPreference(
      [g1],
      stats([...direct, ...direct.map((_, i) => outcome(near, 5 + i))]),
    ),
    undefined,
  );
  assert.deepEqual(
    planMixedPractice({ ...plan, curriculumGoals: [g1, g2] }),
    planMixedPractice({ ...plan, curriculumGoals: [g2, g1, g1] }),
  );
});

test("a small goal and a large goal get equal shares independent of their size or repetitions", () => {
  const large = Array.from({ length: 12 }, (_, i) => family("large-" + i));
  const candidates = [first, ...large].map((template) => ({
    template,
    score: 1,
  }));
  const links = large.map((t) => ({
    ...target,
    skillId: t.skillId,
    templateIds: [t.id],
  }));
  const big = goal(...links);
  const duplicate = { ...goal(...links.reverse()), revision: "new-edition" };
  const absent = goal({ ...target, skillId: "not-in-pool" });
  const preference = curriculumPreference(
    [...active, big, big, duplicate, absent],
    new Map(),
  );
  const entries = selectionDistribution(
    candidates,
    undefined,
    undefined,
    preference,
  );
  for (const { candidate, trace } of entries) {
    const q = candidate.template === first ? 0.5 : 0.5 / large.length;
    close(trace.curriculum!.preferenceProbability, q);
    close(trace.probability, 0.4 / candidates.length + 0.6 * q);
  }
  const reversed = curriculumPreference(
    [absent, duplicate, big, ...active],
    new Map(),
  );
  assert.deepEqual(
    entries,
    selectionDistribution(candidates, undefined, undefined, reversed),
  );
});

test("placements, diagnostic checks, support, recovery, explicit choices and exclusions stay untouched", () => {
  const placed = (answered: number) => ({
    ...frontier,
    overall: { ...frontier.overall, answered },
  });
  const reserved = projectSkillEvidence([outcome(other, 0)]);
  const due = { ...plan, evidence: reserved };
  assert.equal(planMixedPractice(due)[0]!.selection?.mode, "support");
  const skips = [
    {
      skillId: near.skillId,
      templateId: near.id,
      createdAt: new Date(now - 100).toISOString(),
    },
  ];
  for (const run of [
    { ...plan, frontier: placed(0) },
    { ...plan, frontier: placed(19) },
    { ...plan, frontier: { ...placed(24), confirmation: {} } },
    {
      ...plan,
      frontier: { ...placed(26), confirmation: {} },
      attempts: [outcome(near, 0)],
    },
    due,
    { ...plan, skips },
    { ...plan, chosen: true },
    { ...plan, reservedTemplateIds: new Set([first.id]) },
    { ...plan, templates: templates.slice(1) },
  ])
    assert.deepEqual(
      planMixedPractice({ ...run, curriculumGoals: active }),
      planMixedPractice(run),
    );
  const far = [goal({ skillId: distant.skillId, role: "target", distance: 0 })];
  assert.deepEqual(
    planMixedPractice({ ...plan, curriculumGoals: far }),
    planMixedPractice(plan),
  );
});
