import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createFrontierState,
  readFrontierState,
} from "../src/learning/frontier";
import {
  createPracticePolicy,
  DEFAULT_PRACTICE_POLICY,
  practiceParameters,
  type PracticePolicy,
} from "../src/learning/practice-policy";
import {
  planMixedPractice,
  reviewDueAt,
  templateGrade,
} from "../src/server/mixed-practice";
import { summarize } from "../src/server/progress";
import { projectSkillEvidence } from "../src/server/evidence.js";
import { templates } from "../src/math/engine";
import { skills } from "../src/curriculum/catalog";
import type { Outcome } from "../src/server/repository";
const now = Date.parse("2026-10-17T12:00:00Z");
const nodes = new Map(skills.map((skill) => [skill.id, skill]));
function answer(
  templateId: string,
  index: number,
  correct = true,
  assisted = false,
  at = now + index * 60000,
): Outcome {
  const template = templates.find((entry) => entry.id === templateId)!;
  return {
    id: String(index).padStart(6, "0"),
    problemId: `problem-${index}`,
    requestId: `request-${index}`,
    templateId,
    skillId: template.skillId,
    correct,
    assisted,
    response: "1",
    answer: "1",
    explanation: [],
    createdAt: new Date(at).toISOString(),
  };
}
function plan(attempts: Outcome[], count = 3, seed = "fixed", time = now) {
  return planMixedPractice({
    templates,
    skills,
    attempts,
    count,
    seed,
    now: time,
    evidence: projectSkillEvidence(attempts),
  });
}
test("fresh sessions mix distinct strands and reserve different skills within a batch", () => {
  for (let seed = 0; seed < 100; seed++) {
    const choices = plan([], 3, String(seed));
    assert.equal(new Set(choices.map((choice) => choice.strand)).size, 3);
    assert.equal(
      new Set(choices.map((choice) => choice.template.skillId)).size,
      3,
    );
    // Without a birth year, placement starts in the early grades.
    assert.ok(
      choices.every((choice) =>
        ["K–2", "3–5"].includes(choice.template.gradeBand),
      ),
    );
  }
  assert.deepEqual(plan([], 3, "same"), plan([], 3, "same"));
});
test("a mistake does not trap the learner in immediate same-family retry", () => {
  const attempts = [answer("integer-power", 0, false)];
  const choices = plan(attempts);
  assert.notEqual(choices[0].template.id, "integer-power");
  assert.ok(choices[0].strand !== "algebra");
});
test("early success probes on alternate problems, foundation checks return once placed, and nothing grants ancestor mastery", () => {
  const attempts = [
    answer("integer-power", 0),
    answer("ratio-missing", 1),
    answer("line-slope", 2),
  ];
  const climbing = plan(attempts, 5);
  assert.ok(new Set(climbing.map((choice) => choice.strand)).size >= 3);
  assert.ok(climbing.some((choice) => choice.selection?.purpose === "probe"));
  assert.ok(
    climbing.every((choice) => choice.selection?.purpose !== "foundation"),
  );
  // Two misses at the top place the learner: foundation checks return.
  const placed = plan(
    [
      ...attempts,
      answer("linear-equation", 3, false),
      answer("percent-of", 4, false),
    ],
    5,
  );
  assert.ok(
    placed.some((choice) => choice.selection?.purpose === "foundation"),
  );
  assert.equal(summarize(attempts, ["powers-of-ten"])[0].attempts, 0);
});
test("a strand that ended years below the learner takes only foundation turns, until it has been shown", () => {
  // Precalculus, twenty answers in: past the warm start and the openers.
  const state = createFrontierState(12, undefined, undefined, true);
  const climbing = readFrontierState(state, now);
  climbing.overall.answered = 20;
  // Once placed, the twenty-first problem is a foundation turn.
  const placed = { ...climbing, climbing: false };
  const shown = {
    ...placed,
    strands: Object.fromEntries(
      [...new Set(skills.map((skill) => skill.strand))].map((strand) => [
        strand,
        { ...climbing.overall, independent: 2 },
      ]),
    ),
  };
  const parameters = practiceParameters();
  delete parameters.endedStrandReach;
  const before = createPracticePolicy(parameters);
  const farBelow = (policy: PracticePolicy, frontier = climbing) =>
    Array.from({ length: 200 }, (_, seed) =>
      planMixedPractice({
        policy,
        templates,
        skills,
        attempts: [],
        evidence: [],
        frontier,
        count: 1,
        seed: `ended-${seed}`,
        now,
      }),
    )
      .flat()
      .filter(({ template }) => templateGrade(template, nodes) <= 8).length;
  assert.ok(farBelow(before) > 40, `before: ${farBelow(before)}`);
  assert.equal(farBelow(DEFAULT_PRACTICE_POLICY), 0);
  assert.ok(farBelow(DEFAULT_PRACTICE_POLICY, placed) > 40);
  assert.equal(farBelow(DEFAULT_PRACTICE_POLICY, shown), 0);
});
test("spacing credits separated retrievals, not a burst of same-minute answers", () => {
  const burst = Array.from({ length: 5 }, (_, index) =>
    answer("multiply-facts", index),
  );
  assert.equal(
    reviewDueAt(burst),
    Date.parse(burst.at(-1)!.createdAt) + 6 * 3600000,
  );
  const spaced = [
    answer("multiply-facts", 0, true, false, now),
    answer("multiply-facts", 1, true, false, now + 86400000),
  ];
  assert.equal(reviewDueAt(spaced), now + 2 * 86400000);
  const assisted = [
    ...spaced,
    answer("multiply-facts", 2, true, true, now + 3 * 86400000),
  ];
  assert.equal(reviewDueAt(assisted), now + 3 * 86400000);
});
test("mixed planning rejects invalid bounds and supports a one-template catalog", () => {
  assert.throws(() => plan([], 0), /batch size/);
  assert.throws(() => plan([], 6), /batch size/);
  const choices = planMixedPractice({
    templates: templates.slice(0, 1),
    skills,
    attempts: [],
    evidence: [],
    count: 3,
    seed: "only",
    now,
  });
  assert.equal(choices.length, 3);
});

test("a template seen twice in the last nine problems waits, even as remediation", () => {
  // Two misses on exponent laws send the learner to integer powers.
  const history = [
    answer("integer-power", 0, false),
    answer("integer-addition", 1),
    answer("integer-power", 2, false),
    answer("product-of-powers-exponent", 3, false),
    answer("product-of-powers-exponent", 4, false),
  ];
  for (let slot = 0; slot < 8; slot++) {
    const [choice] = plan(history, 1, `remediate-${slot}`, now + 5 * 60000);
    assert.notEqual(choice!.template.id, "integer-power");
  }
});

test("support alternates with new work instead of filling every slot", () => {
  const history = [
    answer("integer-power", 0, false),
    answer("integer-power", 1, false),
    answer("one-step-equation", 2, false),
    answer("one-step-equation", 3, false),
    answer("percent-of", 4, false),
    answer("percent-of", 5, false),
  ];
  const served = [...history];
  const reasons: string[] = [];
  for (let i = 0; i < 12; i++) {
    const at = now + (6 + i) * 60000;
    const [choice] = plan(served, 1, `alternate-${i}`, at);
    reasons.push(choice!.reason);
    served.push(answer(choice!.template.id, 6 + i, true, false, at));
  }
  for (let i = 1; i < reasons.length; i++)
    assert.ok(
      !(
        ["prerequisite", "revisit", "review"].includes(reasons[i]!) &&
        ["prerequisite", "revisit", "review"].includes(reasons[i - 1]!) &&
        ["prerequisite", "revisit", "review"].includes(reasons[i - 2] ?? "")
      ),
      reasons.join(", "),
    );
});

test("variety counts only this session: yesterday's template may return", () => {
  const yesterday = now - 86400000;
  const history = Array.from({ length: 6 }, (_, i) =>
    answer(
      i % 2 ? "integer-addition" : "integer-power",
      i,
      true,
      false,
      yesterday + i * 60000,
    ),
  );
  const ids = new Set(
    Array.from(
      { length: 30 },
      (_, i) => plan(history, 1, `day-${i}`)[0]!.template.id,
    ),
  );
  assert.ok(ids.size > 1);
  // Within the session the same history forbids a third integer-power.
  const today = history.map((a, i) => ({
    ...a,
    createdAt: new Date(now - (6 - i) * 60000).toISOString(),
  }));
  for (let i = 0; i < 30; i++)
    assert.notEqual(
      plan(today, 1, `today-${i}`)[0]!.template.id,
      "integer-power",
    );
});

test("a prerequisite answered twice in a row leaves remediation", () => {
  const history = [
    answer("product-of-powers-exponent", 0, false),
    answer("product-of-powers-exponent", 1, false),
    answer("integer-power", 2),
    answer("power-compare", 3),
  ];
  for (let i = 0; i < 10; i++) {
    const [choice] = plan(history, 1, `cleared-${i}`, now + 4 * 60000);
    assert.ok(
      !(
        choice!.reason === "prerequisite" &&
        choice!.template.skillId === "integer-powers"
      ),
      choice!.template.id,
    );
  }
});
