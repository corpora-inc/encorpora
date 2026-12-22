import assert from "node:assert/strict";
import test from "node:test";
import type {
  CurriculumGoal,
  PracticeLink,
} from "../src/curriculum/alignment/contracts.js";
import {
  lessonFocus,
  lessonDistribution,
} from "../src/learning/lesson-focus.js";
import { curriculumPreference } from "../src/learning/curriculum-preference.js";
import type { Frontier } from "../src/learning/frontier.js";
import {
  DEFAULT_CURRICULUM_POLICY,
  DEFAULT_PRACTICE_POLICY,
  DEFAULT_LESSON_FOCUS,
  createPracticePolicy,
  practiceParameters,
} from "../src/learning/practice-policy.js";
import { selectionDistribution } from "../src/learning/selection-policy.js";
import type { TemplateMetadata } from "../src/math/contracts.js";
import { uniquePoolChoices } from "../src/offline/repository.js";
import { projectSkillEvidence } from "../src/server/evidence.js";
import { planMixedPractice } from "../src/server/mixed-practice.js";
import type { Outcome } from "../src/server/repository.js";

// Retain replay coverage for the explicitly selectable staged policy.
const staged = createPracticePolicy({
  ...practiceParameters(),
  lessonFocus: { ...DEFAULT_LESSON_FOCUS },
});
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
    close(result[0]!.selection!.curriculum!.share, 0.8);
    assert.deepEqual(
      result,
      planMixedPractice({ ...run, curriculumGoals: [...active, ...active] }),
    );
  }
  t.diagnostic(
    `Across 500 seeds, one target family drew ${normal} times at baseline and ${focused} under guidance.`,
  );
  // Three equal objectives, two families for one. 1/6 becomes 4/5.
  assert.ok(normal > 48 && normal < 124, String(normal));
  assert.ok(focused > 360 && focused < 445, String(focused));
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
  const review = planMixedPractice({
    ...plan,
    policy: staged,
    evidence,
    curriculumGoals: active,
  })[0]!.selection!.curriculum!;
  assert.equal(review.stage, "review");
  close(review.share, 0.2);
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

test("lesson focus includes support and level checks, protecting placement, recovery, explicit choices and exclusions", () => {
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
    { ...plan, frontier: { ...placed(24), confirmation: {} } },
    {
      ...plan,
      frontier: { ...placed(26), confirmation: {} },
      attempts: [outcome(near, 0)],
    },
    due,
  ]) {
    const selected = planMixedPractice({ ...run, curriculumGoals: active })[0]!;
    assert.equal(selected.selection?.curriculum?.stage, "targets");
    close(selected.selection!.curriculum!.share, 0.8);
  }
  for (const run of [
    { ...plan, frontier: placed(0) },
    { ...plan, frontier: placed(19) },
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
const parent = family("parent");
const next = family("next");
const mapped = goal(
  target,
  { role: "prerequisite", skillId: near.skillId, distance: 1 },
  { role: "prerequisite", skillId: parent.skillId, distance: 2 },
  { role: "extension", skillId: next.skillId, distance: 1 },
);
const nodes = new Map([
  [first.skillId, { prerequisites: [near.skillId] }],
  [near.skillId, { prerequisites: [parent.skillId] }],
]);
function odds(
  answers: Outcome[],
  goals = [mapped],
  available = [first, sibling, near, parent, other, next],
  policy = staged,
  gap = (_template: TemplateMetadata) => 0,
) {
  const candidates = available.map((template) => ({
    template,
    fresh: true,
    score: template === other ? 100 : 1,
  }));
  // Reserved support would be the only choice without a class focus.
  const base = selectionDistribution(candidates);
  const entries = lessonDistribution(
    base,
    candidates,
    lessonFocus(goals, stats(answers), nodes, policy),
    policy,
    (c) => gap(c.template),
  );
  let sum = 0;
  for (const { candidate, trace } of entries) {
    sum += trace.probability;
    close(
      trace.probability,
      trace.objectiveProbability *
        trace.skillProbability *
        trace.familyProbability,
    );
    const c = trace.curriculum;
    if (!c) continue;
    close(c.baselineProbability, Number(candidate.template === other));
    close(
      trace.probability,
      c.share * c.preferenceProbability + (1 - c.share) * c.otherProbability!,
    );
  }
  close(sum, 1);
  return {
    stage: entries[0]?.trace.curriculum?.stage,
    p: (t: TemplateMetadata) =>
      entries.find((e) => e.candidate.template === t)?.trace.probability ?? 0,
  };
}
test("a learner moves from the nearest prerequisite to lesson practice to review and can return after a miss", () => {
  const firstStep = odds([]);
  assert.equal(firstStep.stage, "prerequisites");
  close(firstStep.p(near), 0.8);
  close(firstStep.p(parent), 0);
  const wins = [outcome(near, 0), outcome(near, 1)];
  for (const change of [
    { assisted: true },
    { evidenceWeight: 0.5 },
    { correct: false },
  ]) {
    close(odds([wins[0]!, { ...wins[1]!, ...change }]).p(near), 0.8);
  }
  const targetStep = odds(wins);
  assert.equal(targetStep.stage, "targets");
  close(targetStep.p(first), 0.8);
  close(targetStep.p(sibling), 0);
  close(targetStep.p(other), 0.2);
  const direct = Array.from({ length: 5 }, (_, i) => outcome(first, i + 2));
  close(odds([...wins, ...direct.slice(0, 4)]).p(first), 0.8);
  const review = odds([...wins, ...direct]);
  assert.equal(review.stage, "review");
  close(review.p(first), 0.2);
  close(review.p(next), 0.1);
  close(review.p(other), 0.7);
  close(
    odds([...wins, ...direct, { ...outcome(first, 7), correct: false }]).p(
      first,
    ),
    0.8,
  );
});
test("walk back one more step on repeated trouble or a ceiling, stop at demonstrated skills", () => {
  const mistakes = [0, 1].map((i) => ({ ...outcome(near, i), correct: false }));
  close(odds(mistakes).p(parent), 0.8);
  close(
    odds([...mistakes, outcome(parent, 2), outcome(parent, 3)]).p(near),
    0.8,
  );
  close(odds([], [mapped], [parent, other]).p(parent), 0.8);
  close(
    odds([outcome(near, 0), outcome(near, 1)], [mapped], [near, other]).p(near),
    0.8,
  );
  const done = Array.from({ length: 5 }, (_, i) => outcome(near, i));
  close(odds(done, [mapped], [near, other]).p(other), 1);
});
test("each mapped family needs its own evidence, even with a review-ready sibling", () => {
  const both = goal({ ...target, templateIds: [first.id, sibling.id] });
  const familyOutcomes = new Map([[first.id, [true, true, true, true, true]]]);
  const wins = Array.from({ length: 5 }, (_, i) => outcome(first, i));
  close(odds(wins, [both]).p(sibling), 0.8);
  const later = Array.from({ length: 5 }, (_, i) => outcome(sibling, i));
  close(odds(later, [both]).p(first), 0.8);
  assert.equal(odds(later, [{ ...both, familyOutcomes }]).stage, "review");
  familyOutcomes.set(sibling.id, [true, true, true, true, false]);
  close(odds(later, [{ ...both, familyOutcomes }]).p(sibling), 0.8);
});
test("distinct lessons share attention, repeated goals do not multiply it", () => {
  const result = odds([], [mapped, goal(target), mapped]);
  assert.equal(result.stage, "mixed");
  close(result.p(near), 0.4);
  close(result.p(first), 0.4);
  close(result.p(other), 0.2);
  const parameters = practiceParameters();
  parameters.lessonFocus = { ...DEFAULT_LESSON_FOCUS, targets: 1 };
  const policy = createPracticePolicy(parameters);
  assert.equal(
    planMixedPractice({ ...plan, curriculumGoals: active, policy })[0]
      ?.template,
    first,
  );
  parameters.lessonFocus.review = 1;
  assert.throws(() => createPracticePolicy(parameters));
});

function gradient(answers: Outcome[], goals = [mapped], distance = 0) {
  const withEvidence = goals.map((g) => ({
    ...g,
    targetOutcomes: answers.map(
      ({ skillId, templateId, correct, assisted, evidenceWeight }) => ({
        skillId,
        templateId,
        independent: correct && !assisted && (evidenceWeight ?? 1) >= 1,
      }),
    ),
  }));
  return odds(answers, withEvidence, undefined, DEFAULT_PRACTICE_POLICY, (t) =>
    t === first ? distance : 0,
  );
}
const winsOn = (t: TemplateMetadata, n: number) =>
  Array.from({ length: n }, (_, i) => outcome(t, i));

test("readiness transfers weight continuously from earlier work to the selected family", () => {
  const early = gradient([], [mapped], 1);
  assert.ok(early.p(first) > 0 && early.p(first) < 0.1);
  assert.ok(early.p(parent) > 0);
  let last = early.p(first);
  for (let n = 1; n <= 5; n++) {
    const result = gradient(winsOn(near, n), [mapped], 1);
    assert.ok(result.p(first) > last);
    close(result.p(first) + result.p(near) + result.p(parent), 0.8);
    close(result.p(next), 0);
    close(result.p(sibling), 0);
    last = result.p(first);
  }
  assert.ok(last > 0.65);
  for (const override of [
    { assisted: true },
    { correct: false },
    { evidenceWeight: 0.5 },
  ]) {
    const miss = gradient(
      [...winsOn(near, 4), { ...outcome(near, 4), ...override }],
      [mapped],
      1,
    );
    assert.ok(miss.p(first) < last);
  }
  // Unrelated successes cannot unlock the lesson on a particular turn.
  for (const n of [47, 48, 49, 60, 120])
    close(gradient(winsOn(other, n), [mapped], 1).p(first), early.p(first));
});
test("lesson work holds through qualification, tapers with further evidence and recovers after misses", () => {
  const earlier = winsOn(near, 5);
  const at = (n: number) => gradient([...earlier, ...winsOn(first, n)]);
  for (const n of [0, 2, 4, 5]) {
    const result = at(n);
    assert.ok(result.p(first) > 0.72);
    close(result.p(other), 0.2);
    close(result.p(next), 0);
  }
  for (let n = 6; n <= 10; n++) {
    assert.ok(at(n).p(first) < at(n - 1).p(first));
    close(at(n).p(next), (0.1 * (n - 5)) / 5);
  }
  close(at(10).p(first), 0.2);
  close(at(10).p(other), 0.7);
  assert.equal(at(10).stage, "review");
  const miss = gradient([
    ...earlier,
    ...winsOn(first, 10),
    { ...outcome(first, 11), correct: false },
  ]);
  assert.ok(miss.p(first) > 0.2);
  assert.ok(miss.p(next) < 0.1);
  const both = goal({ ...target, templateIds: [first.id, sibling.id] });
  const one = gradient(winsOn(first, 20), [both]);
  close(one.p(other), 0.2);
  assert.ok(one.p(sibling) > one.p(first));
  const enough = gradient(
    [...winsOn(first, 5), ...winsOn(sibling, 10)],
    [both],
  );
  close(enough.p(first) + enough.p(sibling), 0.2);
});
test("separate goals share attention regardless of size and duplicate enrollment", () => {
  const big = goal({ ...target, templateIds: [first.id, sibling.id] });
  const small = goal({ skillId: near.skillId, role: "target", distance: 0 });
  for (const list of [
    [big, small],
    [small, big, small],
  ]) {
    const mixed = gradient(winsOn(near, 10), list);
    close(mixed.p(near), 0.1);
    close(mixed.p(first) + mixed.p(sibling), 0.4);
    close(mixed.p(other), 0.5);
  }
});

test("online lessons can reach beyond the estimate but respect confirmation and the offline working range", () => {
  const lower = { ...other, gradeBand: "K–2" as const };
  const starting = {
    ...frontier,
    overall: { ...frontier.overall, level: 3.25 },
    confirmation: {},
  };
  const work = { ...plan, templates: [first, lower], frontier: starting };
  const online = planMixedPractice({ ...work, curriculumGoals: active })[0]!
    .selection!.curriculum!;
  assert.equal(online.policyVersion, "lesson-readiness-v3");
  assert.ok(online.share > 0 && online.share < 0.8);
  for (const constrained of [
    { ...work, strictCeiling: true },
    { ...work, frontier: { ...starting, unconfirmedCeiling: 3 } },
  ]) {
    assert.deepEqual(
      planMixedPractice({ ...constrained, curriculumGoals: active }),
      planMixedPractice(constrained),
    );
  }
});

test("weighted course goals preserve shares, reallocate missing work and taper each family separately", () => {
  const course: CurriculumGoal = {
    ...goal(target, { ...target, templateIds: [sibling.id] }),
    targetShares: { [first.id]: 3, [sibling.id]: 1 },
  };
  const baseline = gradient([], [course]);
  close(baseline.p(first), 0.6);
  close(baseline.p(sibling), 0.2);
  const restricted = odds(
    [],
    [course],
    [sibling, other],
    DEFAULT_PRACTICE_POLICY,
  );
  close(restricted.p(sibling), 0.8);
  const partial = gradient(winsOn(first, 12), [course]);
  assert.ok(partial.p(first) > 0 && partial.p(first) < baseline.p(first));
  assert.ok(partial.p(sibling) > 0);
  assert.notEqual(partial.stage, "review");
  const all = gradient(
    [...winsOn(first, 12), ...winsOn(sibling, 12)],
    [course],
  );
  assert.equal(all.stage, "review");
  close(all.p(first), 3 * all.p(sibling));
});
test("a prerequisite in the same course receives weight from its dependent lesson", () => {
  const course: CurriculumGoal = {
    ...goal(target, {
      ...target,
      skillId: near.skillId,
      templateIds: [near.id],
    }),
    targetShares: { [first.id]: 1, [near.id]: 1 },
  };
  const start = gradient([], [course]);
  close(start.p(first), 0.2);
  close(start.p(near), 0.6);
  const miss = gradient(
    winsOn(near, 5).map((o) => ({ ...o, correct: false })),
    [course],
  );
  assert.ok(miss.p(near) > miss.p(first));
  const ready = gradient(winsOn(near, 5), [course]);
  assert.ok(ready.p(first) > start.p(first));
});
test("a missing prerequisite branch cannot absorb the repair budget on a restricted client", () => {
  const course: CurriculumGoal = { ...mapped, targetShares: { [first.id]: 1 } };
  const missed = winsOn(first, 6).map((o) => ({ ...o, correct: false }));
  for (const attempts of [[], missed]) {
    const restricted = odds(
      attempts,
      [course],
      [first, other],
      DEFAULT_PRACTICE_POLICY,
    );
    close(restricted.p(first), 0.8);
    const ancestor = odds(
      attempts,
      [course],
      [first, parent, other],
      DEFAULT_PRACTICE_POLICY,
    );
    assert.ok(ancestor.p(parent) > 0);
    close(ancestor.p(first) + ancestor.p(parent), 0.8);
  }
});
