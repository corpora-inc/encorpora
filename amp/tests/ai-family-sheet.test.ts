import test from "node:test";
import assert from "node:assert/strict";
import { insightMessages, fillIn } from "../src/ai/insights/answer.js";
import {
  familySheet,
  weekInWords,
  type ChildRecords,
} from "../src/ai/insights/family.js";
import { practiceCatalog } from "../src/family/dashboard.js";

/* A family's records as the model sees them (docs/ai-help.md). Made up. */
const activity = (problems: number, independent: number) => ({
  problems,
  correct: independent + (problems ? 3 : 0),
  independent,
  helped: problems ? 3 : 0,
  paper: { right: 0, marked: 0 },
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
  before: { level: 3.1, low: 2.6, high: 3.6 },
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
  // With help too: what Today counts as right.
  assert.equal(
    fact("Student 1", "right with help this week")!.value,
    "3 of 30",
  );
  assert.equal(fact("Student 1", "right in all this week")!.value, "24 of 30");
  assert.equal(
    fact("Student 1", "level change in 28 days")!.value,
    "up about a grade",
  );
  const state = (id: string) => {
    const skill = sheet.skills.find((s) => s.title === id)!;
    return fact("Student 1", `${skill.id} state`)!.value;
  };
  assert.equal(state(first!.title), "Strong");
  assert.equal(state(second!.title), "Tried");
  assert.equal(new Set(sheet.facts.map((f) => f.id)).size, sheet.facts.length);
});

test("a parent asking reads the level, whatever the child's own screens show", () => {
  const { sheet } = familySheet(
    "2026-12-15",
    [child("Ava", { gradeShown: false })],
    none,
  );
  assert.equal(
    sheet.facts.find((f) => f.what === "likely level")?.value,
    "Grade 4",
  );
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

test("what a child keeps missing is on the sheet, by that name, before their latest skills", () => {
  const miss = { correct: false, assisted: false };
  const evidence = practiceCatalog.slice(0, 14).map((skill, i) => ({
    ...child("Ava").evidence[1]!,
    skillId: skill.id,
    recent: i === 9 ? [miss, miss, miss] : [miss],
    lastPracticed: `2026-12-${String(24 - i).padStart(2, "0")}T10:00:00Z`,
  }));
  const { sheet } = familySheet(
    "2026-12-25",
    [
      child("Ava", { evidence }),
      ...["Ben", "Cy", "Di"].map((name) => child(name)),
    ],
    none,
  );
  const stuck = sheet.skills.find(
    (skill) => skill.title === practiceCatalog[9]!.title,
  );
  assert.ok(stuck, "it is on the sheet though nine skills are later");
  const states = sheet.facts.filter((f) => f.value.startsWith("Keeps missing"));
  assert.deepEqual(
    states.map((f) => f.what),
    [`${stuck.id} state`],
  );
});

test("without an AI answer, the week in AMP's words", () => {
  assert.equal(
    weekInWords([child("Ava"), child("Will", { week: activity(0, 0) })]),
    "Ava: 30 problems on 2 days this week, 30 minutes in all. 24 of 30 right, 21 without help.\nWill: no practice yet this week.",
  );
});

test("paper marked right by hand is not right without help", () => {
  const marked = { correct: true, assisted: false, evidenceWeight: 0.5 };
  const { sheet } = familySheet(
    "2026-12-15",
    [
      child("Ava", {
        evidence: [
          {
            skillId: first!.id,
            attempts: 5,
            independentCorrect: 0,
            status: "practicing",
            recent: [
              marked,
              marked,
              marked,
              marked,
              { ...marked, evidenceWeight: 1 },
            ],
            lastPracticed: "2026-12-14T10:00:00Z",
          },
        ],
      }),
    ],
    none,
  );
  const values = sheet.facts.map((f) => f.value);
  assert.ok(values.includes("1 of the last 5"));
  assert.ok(!values.includes("5 of the last 5"));
});

test("work marked from paper is never said to be done with help", () => {
  // Six problems on paper, five marked right: nobody helped.
  const week = {
    ...activity(6, 0),
    correct: 5,
    helped: 0,
    paper: { right: 5, marked: 6 },
  };
  const marked = { correct: true, assisted: false, evidenceWeight: 0.5 };
  const pip = child("Pip", {
    week,
    month: week,
    evidence: [
      {
        ...child("Pip").evidence[1]!,
        recent: [marked, marked, { ...marked, correct: false }],
      },
    ],
  });
  const { sheet } = familySheet("2026-12-15", [pip], none);
  const value = (what: string) =>
    sheet.facts.find((f) => f.what === what)?.value;
  // A parent is never told "0 of 6": there is no such count to cite.
  assert.equal(value("right with help this week"), "none");
  assert.equal(value("right without help this week"), "none");
  assert.equal(
    value(`${sheet.skills[0]!.id} latest answers right without help`),
    "none",
  );
  assert.ok(!sheet.facts.some((f) => /^0 of /.test(f.value)));
  assert.equal(value("right in all this week"), "5 of 6");
  assert.equal(value("right on paper, marked by hand, this week"), "5 of 6");
  const { id } = sheet.skills[0]!;
  assert.equal(
    value(`${id} latest answers marked right from paper`),
    "2 of the last 3",
  );
  assert.equal(
    weekInWords([pip]),
    "Pip: 6 problems on 2 days this week, 6 minutes in all. 5 of 6 right, 0 without help, 5 marked from paper.",
  );
  // Paper has no clock: no minutes stand beside its problems, and a week of
  // nothing else is not "0 minutes".
  const onPaper = { ...week, activeMinutes: 0 };
  const paperOnly = child("Pip", {
    week: onPaper,
    month: onPaper,
    daily: [{ day: "2026-12-14", problems: 6, minutes: 0 }],
  });
  const said = familySheet("2026-12-15", [paperOnly], none).sheet.facts;
  assert.equal(
    said.find((f) => f.what === "time this week")?.value,
    "not timed, work on paper",
  );
  assert.equal(
    said.find((f) => f.what === "practice on Monday")?.value,
    "6 problems",
  );
  assert.equal(
    weekInWords([paperOnly]),
    "Pip: 6 problems on 2 days this week, not timed, work on paper. 5 of 6 right, 0 without help, 5 marked from paper.",
  );
  // With no paper there is no line about it.
  assert.ok(
    !familySheet("2026-12-15", [child("Ava")], none).sheet.facts.some((f) =>
      /paper/.test(f.what),
    ),
  );
});

test("what a question costs is bounded, whatever is sent and however many children", () => {
  const all = Array.from({ length: 336 }, (_, i) => `{s${i + 1}}`).join("");
  const reply = { records: all, suggestion: null, actions: [], next: [] };
  const size = (
    kids: ChildRecords[],
    earlier: { question: string; reply: typeof reply }[],
  ) => {
    const { sheet } = familySheet("2026-12-15", kids, {
      question: "x?",
      earlier,
    });
    return insightMessages(sheet, [], "x?")[0]!.content.length;
  };
  const blank = (i: number) =>
    child(`Kid${i}`, {
      evidence: [],
      month: activity(0, 0),
      week: activity(0, 0),
    });
  const crafted = [{ question: "x?", reply }];
  const twenty = Array.from({ length: 20 }, (_, i) => blank(i));
  assert.ok(size([blank(0)], crafted) < 6000);
  assert.ok(size(twenty, crafted) < 60_000);
  const busy = (i: number) =>
    child(`Kid${i}`, {
      evidence: practiceCatalog.slice(0, 120).map((skill) => ({
        ...child("x").evidence[0]!,
        skillId: skill.id,
        status: "practicing",
      })),
    });
  assert.ok(
    size(
      Array.from({ length: 200 }, (_, i) => busy(i)),
      crafted,
    ) < 160_000,
  );
});

test("in a very large family, the child asked about has all their records", () => {
  const kids = Array.from({ length: 60 }, (_, i) =>
    child(
      `Kid ${String.fromCharCode(65 + (i % 26))}${"xyz"[Math.floor(i / 26)]}q`,
    ),
  );
  kids.push(child("Zebulon", { month: activity(1, 1) }));
  const facts = (question: string) =>
    familySheet("2026-12-15", kids, {
      question,
      earlier: [],
    }).sheet.facts.filter((f) => f.who === "Student 61").length;
  assert.equal(facts("How is everyone?"), 1);
  assert.ok(facts("How is Zebulon?") > 10);
});

/** A conversation open in a browser through a deployment cites these, so a
 * row keeps its number for good. */
test("a family's facts keep their ids", () => {
  const { sheet } = familySheet(
    "2026-12-15",
    [
      child("Ava", {
        areas: ["Number", "Algebra", "Fractions", "Geometry", "Data"].map(
          (title) => ({ title, level: 4 }),
        ),
      }),
    ],
    none,
  );
  assert.deepEqual(
    sheet.facts.map(({ id, what }) => `${id} ${what}`),
    [
      "f10000 days practiced this week",
      "f10001 time this week",
      "f10002 problems this week",
      "f10003 right without help this week",
      "f10004 right with help this week",
      "f10005 right in all this week",
      "f10010 days practiced in the last 28 days",
      "f10011 time in the last 28 days",
      "f10012 problems in the last 28 days",
      "f10013 right without help in the last 28 days",
      "f10014 right with help in the last 28 days",
      "f10015 right in all in the last 28 days",
      "f10020 practice on Monday",
      "f10030 likely level",
      "f10031 level could be anywhere in",
      "f10032 level change in 28 days",
      "f10040 level in Number",
      "f10041 level in Algebra",
      "f10042 level in Fractions",
      "f10043 level in Geometry",
      "f10044 level in Data",
      "f10050 skills Strong",
      "f10051 skills Earned",
      "f10052 skills Tried",
      "f11001 s1 state",
      "f12001 s1 latest answers right without help",
      "f11002 s2 state",
      "f12002 s2 latest answers right without help",
    ],
  );
});
