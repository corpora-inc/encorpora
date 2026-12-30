import assert from "node:assert/strict";
import { runSolver } from "./fixtures/solver-input";
import test from "node:test";
import { skills } from "../src/curriculum/catalog";
import { discreteExtensions } from "../src/curriculum/discrete-extension";
import {
  discreteBenchmarkIds,
  discreteRows,
  highSchoolRows,
} from "../src/curriculum/florida/discrete";
import { readFileSync } from "node:fs";
import {
  discreteMarks,
  discreteSkillWeights,
} from "../src/curriculum/selection";
import type { PracticeLink } from "../src/curriculum/alignment/contracts";
import { tasks, family } from "../src/families/discrete-depth";
import { templates, generateProblem, gradeAnswer } from "../src/math/engine";
import { generatedProblemSchema } from "../src/math/contracts";
import { planMixedPractice, templateGrade } from "../src/server/mixed-practice";
import {
  DEFAULT_LESSON_FOCUS,
  practiceParameters,
  createPracticePolicy,
} from "../src/learning/practice-policy";
import { projectSkillEvidence } from "../src/server/evidence";
import type { Outcome } from "../src/server/repository";

const nodes = new Map(skills.map((s) => [s.id, s]));
const types = new Map(templates.map((t) => [t.id, t]));
const tree = "dm-spanning-cost";
function linksFor(id: string) {
  const skillId = types.get(id)!.skillId;
  const links: PracticeLink[] = [
    { skillId, templateIds: [id], role: "target", distance: 0 },
  ];
  const seen = new Set([skillId]);
  for (const path of links)
    for (const key of nodes.get(path.skillId)!.prerequisites) {
      if (seen.has(key)) continue;
      seen.add(key);
      links.push({
        skillId: key,
        role: "prerequisite",
        distance: path.distance + 1,
      });
    }
  return links;
}
test("one Florida inventory with independent identifiers, generated practice and paths to foundations", () => {
  assert.equal(discreteBenchmarkIds.length, 37);
  assert.deepEqual(discreteRows.map((r) => r[0]).sort(), discreteBenchmarkIds);
  const expected = new Set(discreteBenchmarkIds);
  for (const row of discreteRows) {
    assert.equal(highSchoolRows.filter((r) => r[0] === row[0]).length, 1);
    const matched = tasks.filter((t) => "MA.912." + t.benchmark === row[0]);
    assert.ok(matched.length, row[0]);
    assert.ok(
      new Set(row[5].filter((id) => /^(dm|fd)-/.test(id))).size >= 2,
      row[0],
    );
    for (const t of matched) assert.ok(row[5].includes(t.id));
  }
  for (const t of tasks) {
    assert.ok(expected.has("MA.912." + t.benchmark), t.id);
    assert.equal(types.get(t.id)?.skillId, t.skill);
    assert.ok(
      linksFor(t.id).some((l) => nodes.get(l.skillId)?.gradeBand === "K"),
      t.id,
    );
  }
  const used = new Set(templates.map((t) => t.skillId));
  for (const id of discreteExtensions) assert.ok(used.has(id), id);
  assert.ok(
    Math.abs(
      Object.values(discreteSkillWeights).reduce((a, b) => a + b, 0) - 7,
    ) < 1e-10,
  );
});

test("entry difficulty follows the operation within a skill", () => {
  const level = (id: string) => templateGrade(types.get(id)!, nodes);
  for (const [first, later] of [
    ["fd-branch-count", "fd-order-choice"],
    ["fd-set-members", "fd-venn-bound"],
    ["fd-color-ring", "fd-conflict-plan"],
    ["fd-cycle-skip", "fd-forest-step"],
    ["fd-proof-vocabulary", "fd-proof-repair"],
    ["fd-inference-chain", "fd-argument-test"],
  ] as const) {
    assert.equal(types.get(first)!.skillId, types.get(later)!.skillId);
    assert.ok(level(first) < level(later), first);
  }
  for (const { id } of tasks) {
    const grade = level(id);
    assert.equal(
      types.get(id)!.gradeBand,
      grade < 6 ? "3–5" : grade < 9 ? "6–8" : "9–12",
      id,
    );
  }
  assert.equal(level("fd-polygon-symmetry"), 10);
  assert.ok(level("fd-forest-step") < level(tree));
});

test("each task varies, grades, replays and agrees with independently reconstructed solutions", () => {
  const examples = family.lessons;
  const checks = [];
  for (const task of tasks) {
    const prompts = new Set(),
      targets = new Set();
    for (let i = 0; i < 64; i++) {
      const seed = "depth-" + i;
      const p = generateProblem(task.id, seed);
      generatedProblemSchema.parse(p);
      if (i === 0) assert.deepEqual(generateProblem(task.id, seed), p);
      assert.ok(gradeAnswer(p, p.answer), task.id);
      assert.ok(!gradeAnswer(p, String(Number(p.answer) + 1)), task.id);
      targets.add(p.variant?.axes?.target);
      prompts.add(p.public.prompt);
      if (task.id === "fd-equivalent-logic" && p.answer !== "0") {
        const labels = Array.from(
          p.explanation.join(" ").matchAll(/\[(\d)\] [TF]{2}/g),
          (m) => m[1],
        ).join("");
        assert.equal(labels, p.answer, p.public.prompt);
      }
      checks.push({ public: p.public, answer: p.answer });
    }
    assert.deepEqual(targets, new Set(task.targets), task.id);
    assert.ok(prompts.size >= 10, task.id);
    const e = examples.find((l) => l.id === task.id)!.workedExample;
    checks.push({
      public: {
        prompt: e.prompt,
        templateId: task.id,
        figure: e.figure,
        response: { kind: "number" },
      },
      answer: e.answer,
    });
  }
  const result = runSolver(
    "python3",
    [
      "-c",
      `
import json,sys
sys.path.insert(0,'scripts')
import discrete_depth_math_oracle as o
o.self_test()
items=json.load(sys.stdin)
assert o.SUPPORTED=={p['public']['templateId'] for p in items}
for p in items:
    try: o.review_problem(p)
    except Exception:
        print(p['public']['templateId'],p['public']['prompt'],file=sys.stderr)
        raise
`,
    ],
    checks,
  );
  assert.equal(result.status, 0, result.stderr);
});
test("prior route, spanning and scheduling evidence is never reassigned on replay", () => {
  for (const [id, skill] of [
    [tree, "spanning-trees"],
    ["dm-project-slack", "critical-paths"],
  ] as const) {
    const old = generateProblem(id, "paper", 1),
      current = generateProblem(id, "paper");
    assert.equal(old.public.skillId, "network-optimization");
    assert.equal(current.public.skillId, skill);
    assert.equal(old.public.prompt, current.public.prompt);
    assert.equal(old.answer, current.answer);
  }
  assert.equal(types.get("dm-route-cost")!.skillId, "network-optimization");
});

test("the staged policy replays entry, repair, advancement and retention across the whole catalog", () => {
  const policy = createPracticePolicy({
    ...practiceParameters(),
    lessonFocus: { ...DEFAULT_LESSON_FOCUS },
  });
  const now = Date.parse("2026-12-20T12:00:00Z");
  const links = linksFor(tree);
  const attempts: Outcome[] = [];
  function observe(id: string, correct: boolean, count = 2, assisted = false) {
    for (let i = 0; i < count; i++) {
      const key = String(attempts.length);
      attempts.push({
        id: key,
        problemId: key,
        requestId: key,
        templateId: id,
        skillId: types.get(id)!.skillId,
        correct,
        assisted,
        answer: "1",
        response: correct ? "1" : "0",
        explanation: [],
        createdAt: new Date(
          now - (60 - attempts.length) * 86400000,
        ).toISOString(),
      });
    }
  }
  function probe(stage: string, skillsExpected: string[], level = 12.5) {
    const evidence = projectSkillEvidence(attempts);
    let focused = 0;
    for (let i = 0; i < 16; i++) {
      const p = planMixedPractice({
        policy,
        skills,
        templates,
        now,
        evidence,
        attempts,
        frontier: {
          overall: { level, sd: 0, answered: 25, independent: 23 },
          expected: Math.min(12, Math.round(level)),
          strands: {},
        },
        count: 1,
        seed: "depth-" + i,
        curriculumGoals: [{ revision: "test", links }],
      })[0]!;
      const trace = p.selection?.curriculum;
      assert.equal(trace?.stage, stage);
      if (trace!.weight > 0) {
        focused++;
        assert.ok(skillsExpected.includes(p.template.skillId), p.template.id);
      }
    }
    assert.ok(focused > 0, stage);
  }
  probe("prerequisites", ["graph-cycles", "route-length"]);
  observe("dm-vertex-degree", true);
  observe("fd-route-via", true);
  observe("fd-cycle-skip", true, 2, true);
  probe("prerequisites", ["graph-components"]);
  observe("fd-reachable", true);
  probe("prerequisites", ["graph-cycles"]);
  observe("fd-forest-step", true);
  probe("targets", ["spanning-trees"]);
  observe(tree, true, 5);
  probe("review", ["spanning-trees"]);
  assert.ok(
    !projectSkillEvidence(attempts).some((e) => e.skillId === "graph-links"),
  );
  // Everything missed: practice goes down to where the path begins.
  const starts = links
    .map((link) => link.skillId)
    .filter((id) => !nodes.get(id)!.prerequisites.length);
  assert.deepEqual(new Set(starts), new Set(["count-to-20", "name-shapes"]));
  attempts.length = 0;
  for (const link of links) {
    if (starts.includes(link.skillId)) continue;
    const template = templates.find((t) => t.skillId === link.skillId)!;
    observe(template.id, false);
  }
  probe("prerequisites", starts, 0);
  probe("prerequisites", starts, 12.5);
});

test("public exam evidence reconciles by part, paper and supported skill", () => {
  const parts = new Set<string>();
  const marks: Record<string, number> = {};
  const years: Record<string, number> = {};
  for (const line of readFileSync("docs/discrete/assessment.tsv", "utf8")
    .trim()
    .split("\n")
    .slice(1)) {
    const [year, part, , , , score, skill] = line.split("\t");
    parts.add(year + "/" + part);
    years[year] = (years[year] ?? 0) + Number(score);
    if (skill !== "-") {
      assert.ok(discreteSkillWeights[skill] > 0);
      marks[skill] = (marks[skill] ?? 0) + Number(score);
    }
  }
  assert.equal(parts.size, 199);
  assert.deepEqual(years, {
    2019: 75,
    2021: 75,
    2022: 75,
    2023: 75,
    2024: 75,
    2025: 75,
  });
  assert.deepEqual(marks, discreteMarks);
});

test("ordinary mixed practice reaches all four advanced subjects without enrollment or a focus goal", () => {
  function batch(level: number, seed: number) {
    return planMixedPractice({
      skills,
      templates,
      evidence: [],
      attempts: [],
      count: 5,
      seed: "dm-open-" + seed,
      now: Date.parse("2026-12-20T12:00:00Z"),
      frontier: {
        overall: { level, sd: 0, answered: 25, independent: 25 },
        expected: Math.min(12, Math.round(level)),
        strands: {},
      },
    }).map((p) => p.template.id);
  }
  // Witness seeds sample the entire registry. The assertions concern which
  // skills can appear, not the position or frequency of a particular item.
  for (const [level, target, seed] of [
    [4, "fd-link-count", 38],
    [7, "fd-directed-links", 275],
    [9, "fd-route-via", 125],
    [10, "fd-conflict-plan", 2192],
    [12.5, "dm-spanning-cost", 4213],
    [9, "aq-index", 33],
    [9, "fa-equity", 712],
    [11, "pcx-tangent", 16],
  ] as const) {
    const found = batch(level, seed).includes(target);
    assert.ok(found, target);
  }
});

test("spanning trees blend with earlier skills until direct evidence supports review", () => {
  const links = linksFor(tree);
  const skillId = types.get(tree)!.skillId;
  const observations = Array.from({ length: 10 }, () => ({
    skillId,
    templateId: tree,
    independent: true,
  }));
  function selected(n: number, seed: number, level = 12.5) {
    const [result] = planMixedPractice({
      skills,
      templates,
      attempts: [],
      evidence: [],
      count: 1,
      now: Date.parse("2026-12-20T12:00:00Z"),
      frontier: {
        overall: { level, sd: 0, answered: 25, independent: 23 },
        expected: Math.min(12, Math.round(level)),
        strands: {},
      },
      seed: "graph-" + seed,
      curriculumGoals: [
        {
          revision: "test",
          links,
          familyOutcomes: new Map([[tree, Array(Math.min(n, 5)).fill(true)]]),
          targetOutcomes: observations.slice(0, n),
        },
      ],
    });
    const trace = result!.selection!.curriculum!;
    assert.equal(trace.policyVersion, "lesson-readiness-v3");
    if (!trace.weight) return;
    const link = links.find((l) => l.skillId === result!.template.skillId);
    assert.ok(link);
    if (link.role === "target") assert.equal(result!.template.id, tree);
    return link.role;
  }
  const roles = new Set(Array.from({ length: 18 }, (_, i) => selected(0, i)));
  assert.ok(roles.has("target") && roles.has("prerequisite"));
  for (let i = 0; i < 8; i++) {
    assert.notEqual(selected(0, i, 0), "target");
    assert.notEqual(selected(10, i), "prerequisite");
  }
});
