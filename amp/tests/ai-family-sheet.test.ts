import test from "node:test";
import assert from "node:assert/strict";
import {
  insightMessages,
  insightProblem,
  fillIn,
} from "../src/ai/insights/answer.js";
import {
  familySheet,
  weekInWords,
  type ChildRecords,
} from "../src/ai/insights/family.js";
import { practiceCatalog } from "../src/family/dashboard.js";

/* A family's records as the model sees them (docs/ai-help.md). Made up. */
const activity = (problems: number, independent: number) => ({
  problems,
  independent,
  activeMinutes: problems,
  daysActive: problems ? 2 : 0,
});
const [first, second, third] = practiceCatalog;
const child = (
  name: string,
  over: Partial<ChildRecords> = {},
): ChildRecords => ({
  learnerId: `learner-of-${name.toLowerCase().replaceAll(" ", "-")}`,
  name,
  gradeShown: true,
  week: activity(30, 21),
  month: activity(90, 60),
  daily: [{ day: "2026-12-14", problems: 30, minutes: 22 }],
  level: { level: 4.2, low: 3.4, high: 5, answered: 120 },
  before: 3.9,
  areas: [{ title: "Number", level: 4 }],
  evidence: [
    {
      skillId: first!.id,
      attempts: 8,
      independentCorrect: 6,
      status: "review-ready",
      recent: Array.from({ length: 5 }, () => ({
        correct: true,
        assisted: false,
      })),
      lastPracticed: "2026-12-14T10:00:00Z",
    },
    {
      skillId: second!.id,
      attempts: 3,
      independentCorrect: 0,
      status: "practicing",
      recent: [{ correct: false, assisted: false }],
      lastPracticed: "2026-12-13T10:00:00Z",
    },
  ],
  ...over,
});
const none = { question: "How is everyone?", earlier: [] };

test("the sheet names no child, and every figure is AMP's", () => {
  const children = [child("Zebulon"), child("Ines")];
  const { sheet } = familySheet("2026-12-15", children, none);
  const sent = JSON.stringify(
    insightMessages(sheet, [], "How is Zebulon doing, born 2017?"),
  );
  for (const secret of ["Zebulon", "Ines", "learner-of", "2017"])
    assert.ok(!sent.includes(secret), secret);
  const fact = (who: string, what: string) =>
    sheet.facts.find((f) => f.who === who && f.what === what);
  assert.equal(fact("Student 1", "problems this week")!.value, "30 problems");
  assert.equal(
    fact("Student 1", "right without help this week")!.value,
    "21 of 30",
  );
  assert.equal(
    fact("Student 1", "level change in 28 days")!.value,
    "up 0.3 of a grade",
  );
  const state = (id: string) => {
    const skill = sheet.skills.find((s) => s.title === id)!;
    return fact("Student 1", `${skill.id} state`)!.value;
  };
  assert.equal(state(first!.title), "Strong");
  assert.equal(state(second!.title), "Tried");
  assert.equal(new Set(sheet.facts.map((f) => f.id)).size, sheet.facts.length);
});

test("no grade is named where the parent hides grades", () => {
  const { sheet } = familySheet(
    "2026-12-15",
    [child("Ava", { gradeShown: false })],
    none,
  );
  assert.ok(!sheet.facts.some((f) => /level/i.test(f.what)));
});

test("an id means the same thing when the records have moved on", () => {
  const before = familySheet("2026-12-15", [child("Ava")], none).sheet;
  const cited = before.facts.find((f) => f.value === "Tried")!;
  const reply = {
    records: `Student 1 has {${cited.id}}.`,
    suggestion: null,
    actions: [],
    next: [],
  };
  // Much more practice since: that skill is no longer among the latest.
  const busy = child("Ava", {
    evidence: [
      ...child("Ava").evidence,
      ...practiceCatalog.slice(10, 40).map((skill, i) => ({
        skillId: skill.id,
        attempts: 2,
        independentCorrect: 1,
        status: "practicing",
        recent: null,
        lastPracticed: `2026-12-15T${String(i % 24).padStart(2, "0")}:00:00Z`,
      })),
    ],
  });
  const after = familySheet("2026-12-16", [busy], {
    question: "And now?",
    earlier: [{ question: "How?", reply }],
  }).sheet;
  assert.deepEqual(
    after.facts.find((f) => f.id === cited.id)?.what,
    cited.what,
  );
  assert.equal(insightProblem(after, reply), null);
  assert.equal(fillIn(after, reply.records), "Ava has Tried.");
});

test("a question brings in the skills it names, by code or by words", () => {
  const ask = (question: string) =>
    familySheet("2026-12-15", [child("Ava", { evidence: [] })], {
      question,
      earlier: [],
    }).sheet;
  assert.equal(ask("How was this week?").skills.length, 0);
  const coded = ask("How is 4.NF.B.3 going?");
  assert.ok(coded.skills.length > 0);
  assert.ok(
    coded.skills.every((s) =>
      s.standards.some((id) => id.startsWith("4.NF.B.3")),
    ),
  );
  assert.ok(
    coded.facts.some((f) => f.value === "Not asked yet"),
    "and says it has not been asked",
  );
  assert.ok(
    ask(`Tell me about ${third!.title}`).skills.some(
      (s) => s.title === third!.title,
    ),
  );
});

test("without an AI answer, the week in AMP's words", () => {
  assert.equal(
    weekInWords([child("Ava"), child("Will", { week: activity(0, 0) })]),
    "Ava: 30 problems on 2 days this week, 30 minutes in all. 21 of 30 right without help.\nWill: no practice yet this week.",
  );
});
