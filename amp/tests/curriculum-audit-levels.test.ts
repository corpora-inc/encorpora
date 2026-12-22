import assert from "node:assert/strict";
import test from "node:test";
import { skills } from "../src/curriculum/catalog";
import { templateGrade } from "../src/learning/item-calibration";
import type { TemplateMetadata } from "../src/math/contracts";
import { templates } from "../src/math/engine";
import { projectSkillEvidence } from "../src/server/evidence";
import { planMixedPractice } from "../src/server/mixed-practice";
import type { Outcome } from "../src/server/repository";

const nodes = new Map(skills.map((skill) => [skill.id, skill]));

/* Each type needs an idea from a later grade than its skill. One grade is the
   most an offset may add. Some stop just short of it (0.95): at a whole grade
   up the planner opens nearly every session with them. They go to 1 once the
   planner no longer does. */
test("types that need a later grade's idea are served about a grade up", () => {
  const level: Record<string, number> = {
    "categorical-summary": 2, // percents
    "story-equation-choice": 2, // a letter for the unknown, within 1,000
    "fractional-ruler-length": 3, // eighths of an inch
    "decimal-money-change": 3, // decimal dollars
    "wallet-purchase-chain": 3,
    "fewest-coins-change": 3,
    "exponential-target-time": 10, // logarithms
  };
  for (const [id, grade] of Object.entries(level)) {
    const at = templateGrade(
      templates.find((t) => t.id === id)!,
      nodes,
    );
    assert.ok(at <= grade && at >= grade - 0.05 - 1e-9, `${id} ${at}`);
  }
});

/* Types that already open more than half of these sessions, for the planner to
   answer. Take one off when it no longer does; add none. */
const crowding = new Set([
  "fd-forest-step",
  "fd-order-choice",
  "fd-policy-logic",
  "fd-venn-bound",
]);

test("no type served about a grade up opens more than half of new sessions", () => {
  const now = Date.parse("2026-10-17T12:00:00Z");
  const bands = [
    ...["K", "1", "2", "3", "4", "5", "6", "7", "8"],
    ...["algebra-1", "geometry", "algebra-2", "precalculus"],
  ].filter((band) => skills.some((s) => s.gradeBand === band));
  const plain = (skillId: string, not?: string) =>
    templates.find(
      (t) => t.skillId === skillId && t.id !== not && !t.difficultyOffset,
    );
  const answered = (t: TemplateMetadata, i: number): Outcome => ({
    id: String(i).padStart(6, "0"),
    problemId: `problem-${i}`,
    requestId: `request-${i}`,
    templateId: t.id,
    skillId: t.skillId,
    correct: true,
    assisted: false,
    response: "1",
    answer: "1",
    explanation: [],
    createdAt: new Date(now - 86400000 + i * 60000).toISOString(),
  });
  const over: string[] = [];
  for (const type of templates) {
    if ((type.difficultyOffset ?? 0) < 0.9) continue;
    const own = plain(type.skillId, type.id);
    const band = nodes.get(type.skillId)!.gradeBand!;
    // Yesterday the learner succeeded in this skill and in one of the next
    // grade: four such learners, twelve sessions each.
    const next = skills
      .filter((s) => s.gradeBand === bands[bands.indexOf(band) + 1])
      .flatMap((s) => plain(s.id) ?? []);
    if (!own || !next.length) continue;
    const step = Math.max(1, Math.floor(next.length / 4));
    let opened = 0,
      sessions = 0;
    for (const partner of next.filter((_, i) => i % step === 0).slice(0, 4)) {
      const attempts = Array.from({ length: 6 }, (_, i) =>
        answered(i % 2 ? partner : own, i),
      );
      const evidence = projectSkillEvidence(attempts);
      for (let i = 0; i < 12; i++) {
        const [first] = planMixedPractice({
          templates,
          skills,
          attempts,
          count: 1,
          seed: `day-${i}`,
          now,
          evidence,
        });
        sessions++;
        if (first!.template.id === type.id) opened++;
      }
    }
    if (opened > sessions / 2 && !crowding.has(type.id))
      over.push(`${type.id}: ${opened} of ${sessions}`);
  }
  assert.deepEqual(over, []);
});
