import test from "node:test";
import assert from "node:assert/strict";
import { fillIn, insightMessages } from "../src/ai/insights/answer.js";
import {
  classInWords,
  classSheet,
  type ClassRecords,
  type StudentRecords,
} from "../src/ai/insights/class-sheet.js";
import { levelMove } from "../src/ai/insights/records.js";
import { hideNames } from "../src/ai/insights/sheet.js";
import { practiceCatalog } from "../src/family/dashboard.js";
import { inSentence, keepMissing, todayTodos } from "../src/schools/today.js";

/* A class's records as the model sees them (docs/ai-help.md). Made up. */
const TODAY = "2026-12-15";
const [first, second, third, fourth] = practiceCatalog;
const activity = (problems: number, independent = problems) => ({
  problems,
  independent,
  activeMinutes: problems,
  daysActive: problems ? 2 : 0,
  review: Math.floor(problems / 3),
  reviewIndependent: Math.floor(problems / 4),
});
const answers = (...right: boolean[]) =>
  right.map((correct, i) => ({
    correct,
    assisted: false,
    createdAt: `2026-12-${String(10 + i).padStart(2, "0")}T15:00:00Z`,
  }));
const skill = (
  id: string,
  status: "review-ready" | "practicing",
  recent: ReturnType<typeof answers>,
) => ({
  skillId: id,
  attempts: recent.length,
  independentCorrect: recent.filter((r) => r.correct).length,
  status,
  recent,
  lastPracticed: recent.at(-1)?.createdAt ?? null,
});
const strong = (id: string) =>
  skill(id, "review-ready", answers(true, true, true, true, true));
const missing = (id: string) =>
  skill(id, "practicing", answers(false, false, false));
const student = (
  name: string,
  over: Partial<StudentRecords> = {},
): StudentRecords => ({
  personId: `person-of-${name.toLowerCase().replaceAll(" ", "-")}`,
  learnerId: `learner-of-${name.toLowerCase().replaceAll(" ", "-")}`,
  name,
  gradeShown: true,
  week: activity(30, 21),
  month: activity(90, 60),
  daily: [{ day: "2026-12-14", problems: 30, minutes: 22 }],
  level: { level: 5.2, low: 4.6, high: 5.8, answered: 120 },
  before: { level: 4.4, low: 4, high: 4.8 },
  areas: [{ title: "Fractions", level: 5 }],
  evidence: [strong(first!.id), missing(second!.id)],
  practicedToday: true,
  practicedWeek: true,
  lastActive: "2026-12-14",
  ...over,
});
const quiet: Partial<StudentRecords> = {
  week: activity(0),
  daily: [{ day: "2026-12-14", problems: 0, minutes: 0 }],
  evidence: [],
  practicedToday: false,
  practicedWeek: false,
  lastActive: "2026-12-03",
};
const klass = (
  students: StudentRecords[],
  over: Partial<ClassRecords> = {},
): ClassRecords => ({
  today: TODAY,
  course: { label: "Grade 5", from: 4.5, to: 5.5 },
  targetMinutes: 60,
  students,
  ready: [],
  lastWeek: { problems: 40, activeMinutes: 35, practiced: 2 },
  ...over,
});
const nothing = { question: "How is the class doing?", earlier: [] };
const names = [
  "Zebulon Quillfeather",
  "Ottoline Marsh",
  "Ines Barrowby",
  "Tobias Fenwick",
];
const four = () => [
  student(names[0]!),
  student(names[1]!),
  student(names[2]!),
  student(names[3]!, quiet),
];

test("the sheet names no one, and every figure is AMP's", () => {
  const { sheet } = classSheet(klass(four()), nothing);
  assert.equal(sheet.scope, "class");
  const sent = JSON.stringify(
    insightMessages(
      sheet,
      [],
      "Is Zebulon ahead of Fenwick, Tobias? ana@example.com",
    ),
  );
  for (const secret of [
    ...names.flatMap((name) => name.split(" ")),
    "person-of",
    "learner-of",
    "ana@",
  ])
    assert.ok(!sent.includes(secret), secret);
  const fact = (who: string, what: string) =>
    sheet.facts.find((f) => f.who === who && f.what === what)?.value;
  for (const [what, value] of [
    ["students", "the class has 4 students"],
    ["practiced this week", "3 of 4 students practiced this week"],
    [
      "no answers yet this week",
      "1 of 4 students has no answers yet this week",
    ],
    [
      "no answers yet this week, who",
      "1 of 4 students has no answers yet this week: Student 4",
    ],
    [
      "class practice, this week",
      "the class did 90 problems in 90 minutes this week (63 right without help)",
    ],
    [
      "the class last week",
      "the class did 40 problems in 35 minutes last week",
    ],
    [
      "review",
      "the class got 88 of 120 review problems right without help in the last 28 days",
    ],
  ] as const)
    assert.equal(fact("Class", what), value);
  for (const [what, value] of [
    [
      "practice, this week",
      "did 30 problems in 30 minutes on 2 days this week (21 right without help)",
    ],
    [
      "likely level",
      "has a likely level of Grade 5 (up about a grade in 28 days)",
    ],
    ["skills", "has 1 skill Strong, 0 Earned and 1 Tried"],
  ] as const)
    assert.equal(fact("Student 1", what), value);
  assert.equal(new Set(sheet.facts.map((f) => f.id)).size, sheet.facts.length);
});

test("who shares a difficulty is one fact, and AMP puts the names in", () => {
  const { sheet } = classSheet(klass(four()), nothing);
  const row = sheet.skills.find((s) => s.title === second!.title)!;
  assert.ok(row, "a skill they keep missing is on the sheet unasked");
  const who = sheet.facts.find((f) => f.what === `${row.id} keep missing, who`);
  assert.equal(
    fillIn(sheet, `{${who!.id}}.`),
    `3 of 4 students keep missing ${inSentence(second!.title)}: Zebulon Quillfeather, Ottoline Marsh and Ines Barrowby.`,
  );
});

test("what they keep missing is what Today says they keep missing", () => {
  const rows = [
    ...["a", "b", "c"].map((studentId) => ({
      studentId,
      ...missing(second!.id),
      recent: answers(false, false),
    })),
    { studentId: "d", ...missing(third!.id) },
    // Twice is a group's rule; alone it takes three.
    { studentId: "e", ...missing(fourth!.id), recent: answers(false, false) },
    // Right since: cleared.
    { studentId: "f", ...missing(second!.id), recent: answers(false, true) },
  ];
  const found = keepMissing(rows, TODAY);
  assert.deepEqual(
    [...found].map(([id, who]) => [id, [...who].sort()]),
    [
      [second!.id, ["a", "b", "c"]],
      [third!.id, ["d"]],
    ],
  );
  const todos = todayTodos({
    today: TODAY,
    students: ["a", "b", "c", "d", "e", "f"].map((id) => ({
      id,
      name: id,
      first: id,
      gradeLevel: 5,
      level: null,
      weekMinutes: 0,
      weekProblems: 0,
      todayMinutes: 0,
      todayProblems: 0,
      usualWeeklyMinutes: null,
      lastActive: TODAY,
      review: 0,
      reviewIndependent: 0,
      objectivesThisWeek: 0,
    })),
    skills: rows,
    course: null,
    weeklyTargetMinutes: null,
    skillTitle: (id) => id,
    lessonFor: () => null,
  });
  assert.deepEqual(
    todos
      .filter((todo) => ["shared-gap", "stuck"].includes(todo.kind))
      .map((todo) => todo.students.map(({ id }) => id).sort()),
    [...found.values()].map((who) => [...who].sort()),
  );
});

const rowsOf = (sheet: ReturnType<typeof classSheet>["sheet"], who: string) =>
  sheet.facts.filter((f) => f.who === who).length;

test("who is above the course is Today's own list", () => {
  const { sheet } = classSheet(
    klass(four(), { ready: ["person-of-ines-barrowby"] }),
    nothing,
  );
  assert.equal(
    sheet.facts.find((f) =>
      f.what.endsWith("above Grade 5 in every strand, who"),
    )?.value,
    "1 of 4 students is above Grade 5 in every strand: Student 3",
  );
});

test("who is above and below the course, by likely level, never on a few answers", () => {
  const at = (level: number, answered = 120) => ({
    level: { level, low: level - 1, high: level + 1, answered },
  });
  const { sheet } = classSheet(
    klass([
      student("Ana Poe", at(5.5)),
      student("Ben Low", at(4.4)),
      student("Cal Dow", at(5)),
      student("Dee Ray", at(8, 6)),
    ]),
    nothing,
  );
  const who = (what: string) =>
    sheet.facts.find((f) => f.what === `likely level ${what} Grade 5, who`)
      ?.value;
  assert.match(who("above")!, /above Grade 5: Student 1$/);
  assert.match(who("below")!, /below Grade 5: Student 2$/);
  assert.match(who("at")!, /at Grade 5: Student 3$/);
});

test("a student asked about has all their records, the others a few lines", () => {
  const { sheet } = classSheet(klass(four()), {
    question: "How is Ottoline doing?",
    earlier: [],
  });
  assert.ok(rowsOf(sheet, "Student 2") > rowsOf(sheet, "Student 1") + 5);
  assert.ok(
    sheet.facts.some(
      (f) => f.who === "Student 2" && f.value.endsWith(" yesterday"),
    ),
  );
  assert.ok(
    !sheet.facts.some(
      (f) => f.who === "Student 1" && f.value.endsWith(" yesterday"),
    ),
  );
});

test("a group an answer named by a fact is the group a follow-up is about", () => {
  const { sheet } = classSheet(klass(four()), nothing);
  const who = sheet.facts.find((f) => f.what.endsWith("keep missing, who"))!;
  const after = classSheet(klass(four()), {
    question: "What else do they need?",
    earlier: [
      {
        question: nothing.question,
        reply: {
          records: `{${who.id}} keep missing it.`,
          suggestion: null,
          actions: [],
          next: [],
        },
      },
    ],
  }).sheet;
  assert.equal(rowsOf(after, "Student 1"), rowsOf(after, "Student 3"));
  assert.ok(rowsOf(after, "Student 1") > rowsOf(sheet, "Student 1") + 5);
  assert.deepEqual(
    after.facts.find((f) => f.id === who.id),
    who,
    "and the fact it cited still reads the same",
  );
});

test("a skill asked about says who is where, and who has not been asked", () => {
  const { sheet } = classSheet(klass(four()), {
    question: `Who is Strong on ${first!.title}?`,
    earlier: [],
  });
  const row = sheet.skills.find((s) => s.title === first!.title)!;
  const fact = (what: string) =>
    sheet.facts.find((f) => f.who === "Class" && f.what === `${row.id} ${what}`)
      ?.value;
  const title = inSentence(first!.title);
  assert.equal(
    fact("Strong, who"),
    `3 of 4 students are Strong in ${title}: Student 1, Student 2 and Student 3`,
  );
  assert.equal(
    fact("Not asked yet, who"),
    `1 of 4 students has not been asked ${title} yet: Student 4`,
  );
});

test("a skill no one has been asked says only that", () => {
  const { sheet } = classSheet(klass(four()), {
    question: `Who has tried ${fourth!.title}?`,
    earlier: [],
  });
  const row = sheet.skills.find((s) => s.title === fourth!.title)!;
  assert.deepEqual(
    sheet.facts
      .filter((f) => f.who === "Class" && f.what.startsWith(`${row.id} `))
      .map((f) => f.value),
    [`no student has been asked ${inSentence(fourth!.title)} yet`],
  );
});

test("two skills next to each other in the catalog have facts of their own", () => {
  const { sheet } = classSheet(klass(four()), {
    question: `Who is Strong on ${first!.title}, ${second!.title} or ${third!.title}?`,
    earlier: [],
  });
  assert.equal(new Set(sheet.facts.map((f) => f.id)).size, sheet.facts.length);
});

test("a figure that rests on little work says so", () => {
  const { sheet } = classSheet(
    klass([
      student("Ava Poe", {
        month: activity(6, 2),
        level: { level: 3, low: 1, high: 6, answered: 6 },
      }),
      student("Ben Low"),
    ]),
    nothing,
  );
  const few = (who: string) =>
    sheet.facts
      .filter((f) => f.who === who && f.thin)
      .map((f) => f.what)
      .sort();
  assert.deepEqual(few("Student 1"), ["likely level", "practice, 28 days"]);
  assert.deepEqual(few("Student 2"), []);
  assert.equal(
    sheet.facts.find((f) => f.what === "middle level")?.value,
    "the class’s middle level is Grade 5",
    "and counts for nothing in the class's middle",
  );
});

test("each action opens a student of the class or a skill", () => {
  const { sheet, targets } = classSheet(klass(four()), nothing);
  assert.deepEqual(targets.get("a2"), {
    label: "Ottoline Marsh’s progress",
    to: { kind: "student", person: "person-of-ottoline-marsh" },
  });
  assert.equal(sheet.actions.length, targets.size);
  for (const { id } of sheet.actions) assert.ok(targets.has(id), id);
});

test("what a question costs is bounded for a full class and a crafted request", () => {
  const all = Array.from({ length: 336 }, (_, i) => `{s${i + 1}}`).join("");
  const busy = (i: number) =>
    student(
      `Kid${String.fromCharCode(65 + (i % 26), 97 + Math.floor(i / 26))}q`,
      {
        evidence: practiceCatalog
          .slice(0, 120)
          .map((s, at) => (at % 3 ? missing(s.id) : strong(s.id))),
      },
    );
  const size = (count: number, question: string, records = "ok") => {
    const students = Array.from({ length: count }, (_, i) => busy(i));
    const { sheet } = classSheet(klass(students), {
      question,
      earlier: [
        {
          question: "x?",
          reply: { records, suggestion: null, actions: [], next: [] },
        },
      ],
    });
    return insightMessages(sheet, [], question)[0]!.content.length;
  };
  const everyone = Array.from({ length: 35 }, (_, i) => busy(i).name).join(" ");
  assert.ok(size(35, "How is the class doing?") < 45_000);
  assert.ok(size(35, everyone.slice(0, 500), all) < 80_000);
  assert.ok(size(300, everyone.slice(0, 500), all) < 120_000);
});

test("a student who goes by another name is hidden by either", () => {
  const people = [
    {
      label: "Student 1",
      name: "Sunny",
      also: "Sunniva Aldergate",
    },
    { label: "Student 2", name: "Ben Low" },
  ];
  assert.equal(
    hideNames("Is Sunniva (Sunny) Aldergate past Ben Low?", people),
    "Is Student 1 (Student 1) Student 1 past Student 2?",
  );
  assert.equal(hideNames("How is Ben Low?", people), "How is Student 2?");
  const { sheet } = classSheet(
    klass([student("Sunny", { also: "Sunniva Aldergate" })]),
    nothing,
  );
  assert.ok(
    !JSON.stringify(insightMessages(sheet, [], "Is Aldergate ok?")).includes(
      "Aldergate",
    ),
  );
});

test("without an AI answer, the class's week in AMP's words", () => {
  assert.equal(
    classInWords(klass(four())),
    [
      "3 of 4 students practiced this week: 90 problems, 90 minutes in all. 63 of 90 right without help.",
      "No answers yet this week: Tobias Fenwick.",
      `Zebulon Quillfeather, Ottoline Marsh and Ines Barrowby keep missing ${inSentence(second!.title)}.`,
    ].join("\n"),
  );
});

const ranked = (count: number) =>
  klass(
    Array.from({ length: count }, (_, i) =>
      student(`Kid${String.fromCharCode(65 + i)}q`, {
        level: { level: 2 + i / 4, low: 2, high: 8, answered: 120 },
      }),
    ),
  );
const inGroups = (records: ClassRecords, question: string) => {
  const facts = classSheet(records, { question, earlier: [] }).sheet.facts;
  return facts
    .find((f) => f.what.startsWith("the class in "))!
    .value.split("\n")
    .map((line) => line.match(/Student \d+/g)!);
};

test("a class in groups has every student once, in as many as were asked for", () => {
  for (const [question, groups] of [
    ["Make three groups for tomorrow.", 3],
    ["Put them in 4 teams", 4],
    ["split the class in half, two groups", 2],
    ["Make groups of three", 4],
    ["Put them in pairs", 5],
    ["How is the class doing?", 3],
  ] as const) {
    const found = inGroups(ranked(11), question);
    assert.equal(found.length, groups, question);
    assert.equal(new Set(found.flat()).size, 11, question);
    assert.equal(found.flat().length, 11, question);
    const sizes = found.map((group) => group.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, question);
  }
});

test("a group lists its students in the class's order, not by level", () => {
  const { students } = ranked(6);
  const [first] = inGroups(klass([...students].reverse()), "Two groups");
  assert.deepEqual(first, ["Student 4", "Student 5", "Student 6"]);
});

test("a student with no level yet is listed too", () => {
  const records = klass([
    ...ranked(7).students,
    student("Newcomer Low", { ...quiet, level: null }),
  ]);
  assert.equal(new Set(inGroups(records, "Make groups").flat()).size, 8);
});

test("who to see first has a reason each, and one reason is not enough", () => {
  const { sheet } = classSheet(
    klass([
      student("Ana Poe", {
        ...quiet,
        before: { level: 6.1, low: 5.8, high: 6.4 },
        evidence: [],
      }),
      student("Ben Low", { evidence: [] }),
      student("Cal Dow", {
        ...quiet,
        before: { level: 5.2, low: 4.8, high: 5.6 },
      }),
    ]),
    nothing,
  );
  assert.equal(
    sheet.facts.find((f) => f.what.startsWith("to check in with first"))?.value,
    "Student 1: no answers yet this week; level down about a grade in 28 days.",
  );
  assert.equal(
    sheet.facts.find((f) => f.what.startsWith("who practiced little"))?.value,
    "No answers yet (2 students): Student 1 and Student 3.\nThe least of the others: Student 2 (30 problems in 30 minutes).",
  );
});

test("a level change is said in half grades, and only where the two levels show it", () => {
  const at = (level: number, half: number) => ({
    level,
    low: level - half,
    high: level + half,
  });
  const said = (now: number, then: number, half = 0.3) =>
    levelMove(at(now, half), at(then, half))!;
  assert.equal(said(5.6, 5).words, "up about half a grade");
  assert.equal(said(4, 5.4).words, "down about a grade and a half");
  assert.equal(said(5.1, 5).words, "about the same");
  // Within the two estimates' own uncertainty: nobody knows yet.
  assert.deepEqual([said(5.6, 5, 0.8).early, said(5.6, 5, 0.8).way], [true, 0]);
  // Uncertain by more than a grade: nothing is said, however far apart.
  assert.equal(said(8, 5, 1.6).early, true);
  assert.equal(levelMove(at(5, 0.3), null), null);

  const { sheet } = classSheet(
    klass([
      student("Ana Poe", {
        level: { ...at(5.6, 0.8), answered: 60 },
        before: at(5, 0.8),
      }),
    ]),
    { question: "How is Ana Poe doing?", earlier: [] },
  );
  const facts = sheet.facts.filter((fact) => fact.who === "Student 1");
  assert.equal(
    facts.find((fact) => fact.what === "likely level")!.value,
    "has a likely level of Grade 6",
  );
  assert.match(
    facts.find((fact) => fact.what === "level change, 28 days")!.value,
    /not clearly up or down in 28 days/,
  );
  assert.ok(!sheet.facts.some((fact) => /\d\.\d of a grade/.test(fact.value)));
});

test("a time is said once in a sentence", () => {
  const fact = (id: string, value: string) => ({
    id,
    who: "Class",
    what: "",
    value,
  });
  const sheet = {
    people: [{ label: "Student 1", name: "Ana Poe" }],
    skills: [],
    facts: [
      fact("f1", "the class did 40 problems in 90 minutes in the last 28 days"),
      fact("f2", "1 of 9 students went up in level in the last 28 days"),
      fact(
        "f4",
        "1 of 9 students went up in level in the last 28 days: Student 1",
      ),
      fact("f3", "did 12 problems in 20 minutes on 5 of the last 28 days"),
    ],
  };
  for (const [written, read] of [
    [
      "In the last 28 days, {f1}. {f2}.",
      "The class did 40 problems in 90 minutes in the last 28 days. 1 of 9 students went up in level in the last 28 days.",
    ],
    [
      "{f1}, and {f2}.",
      "The class did 40 problems in 90 minutes in the last 28 days, and 1 of 9 students went up in level.",
    ],
    [
      "Over the last 28 days Student 1 {f3}.",
      "Ana Poe did 12 problems in 20 minutes on 5 of the last 28 days.",
    ],
    [
      "In the last 28 days, no one kept missing it.",
      "In the last 28 days, no one kept missing it.",
    ],
    // The time alone, said before, is not the fact said before.
    [
      "Levels moved in the last 28 days: {f4}.",
      "Levels moved in the last 28 days: 1 of 9 students went up in level: Ana Poe.",
    ],
  ])
    assert.equal(fillIn(sheet, written!), read);
});

test("a level in each part of math is given only where levels or a part are asked about", () => {
  const ana = student("Ana Poe", {
    areas: [{ title: "Geometry", level: 4 }],
  } as Partial<StudentRecords>);
  const has = (question: string) =>
    classSheet(klass([ana]), { question, earlier: [] }).sheet.facts.some(
      (fact) => /in Geometry$/.test(fact.value) && fact.who === "Student 1",
    );
  assert.equal(has("How is Ana Poe doing?"), false);
  assert.equal(has("How is Ana Poe doing in geometry?"), true);
  assert.equal(has("What level is Ana Poe at in each area?"), true);
});
