import test from "node:test";
import assert from "node:assert/strict";
import { fillIn, insightMessages } from "../src/ai/insights/answer.js";
import { insightsSystem } from "../src/ai/insights/prompt.js";
import { hideNames } from "../src/ai/insights/sheet.js";
import { familySheet, insightCases } from "./fixtures/ai-cases.js";

const reply = (records: string, suggestion: string | null = null) => ({
  records,
  suggestion,
  actions: [],
  next: [],
});

test("no request names a student", () => {
  for (const { sheet, questions } of insightCases) {
    const text = insightMessages(sheet, [], questions.join(" "))
      .map((m) => m.content)
      .join("\n");
    for (const { name } of sheet.people)
      // "Will" the child goes; "will" the verb may stay.
      for (const part of name.split(" "))
        assert.doesNotMatch(text, new RegExp(`\\b${part}\\b`), name);
  }
});

test("typed names become labels, in any case, longest first", () => {
  const people = [
    { label: "Student 1", name: "Ann" },
    { label: "Student 2", name: "Ann Marie Poe" },
    { label: "Student 3", name: "Will" },
    { label: "Student 4", name: "José Ruiz" },
  ];
  assert.equal(
    hideNames("How is ann marie poe's week? Will josé or Annika pass?", people),
    "How is Student 2's week? Student 3 Student 4 or Annika pass?",
  );
  assert.equal(
    hideNames("when will José finish", people),
    "when will Student 4 finish",
  );
});

test("two students with one first name: only the full name picks one", () => {
  const people = [
    { label: "Student 1", name: "Ana Reyes" },
    { label: "Student 2", name: "Ana Diaz" },
  ];
  assert.equal(hideNames("Ana Diaz", people), "Student 2");
});

test("a name goes in any order, case or spelling, and so does its every part", () => {
  const people = [
    "Maya Chen",
    "Maya Diaz",
    "José Ruiz",
    "Grace Lopez",
    "Mary-Kate O'Brien",
    "Ann Marie Poe",
    "Mark Strong",
  ].map((name, i) => ({ label: `Student ${i + 1}`, name }));
  for (const [typed, sent] of [
    ["How is Chen, Maya doing?", "How is Student 1 doing?"],
    ["How is Maya doing?", "How is Student 1 or Student 2 doing?"],
    ["Is Ruiz, Jose behind?", "Is Student 3 behind?"],
    ["jose ruiz?", "Student 3?"],
    ["Lopez, Grace?", "Student 4?"],
    ["how is grace doing", "how is Student 4 doing"],
    ["How is GRACE doing?", "How is Student 4 doing?"],
    ["Is Mary Kate behind?", "Is Student 5 behind?"],
    ["OBrien or O'Brien", "OBrien or Student 5"],
    ["Is Ann Poe ready?", "Is Student 6 ready?"],
    ["And Poe's week?", "And Student 6's week?"],
    ["is mark strong ready", "is Student 7 ready"],
    ["Who is Strong on fractions?", "Who is Strong on fractions?"],
    ["mark the skills to practice", "mark the skills to practice"],
    ["Maya Chen and Grace", "Student 1 and Student 4"],
    [
      "mom@example.com asks, born 2016 or 4/12/2016, call 555-123-4567",
      "[removed] asks, born [removed] or [removed], call [removed]",
    ],
    ["Who is Strong on 4.NF.B.3?", "Who is Strong on 4.NF.B.3?"],
  ] as const)
    assert.equal(hideNames(typed, people), sent, typed);
});

test("an earlier reply is read like a question before it goes back", () => {
  const { name } = familySheet.people[0]!;
  const sent = insightMessages(
    familySheet,
    [
      {
        question: "How are they?",
        reply: { ...reply(`${name} did {f3}.`), actions: ["made-up"] },
      },
    ],
    "And this week?",
  );
  assert.ok(!JSON.stringify(sent).includes(name));
  assert.ok(!JSON.stringify(sent).includes("made-up"));
});

test("numbers come from the records, put in by AMP", () => {
  const good = reply(
    "Student 1 did {f3}, {f4} without help. {s3} needs practice.",
  );
  assert.equal(
    fillIn(familySheet, good.records),
    "Ava did 88 problems, 71 of 88 without help. Multiply a two-digit number by a two-digit number needs practice.",
  );
});

const table = {
  people: [
    { label: "Student 3", name: "Diego Salas" },
    { label: "Student 5", name: "Elias Frost" },
  ],
  facts: [
    ["f1", "did 10 problems in 36 minutes this week"],
    ["f2", "27 skills Strong"],
    ["f3", "2 of 6 students have tried ratios: Student 3 and Student 5"],
    ["f4", "Group 1: Student 3.\nGroup 2: Student 5."],
    ["f5", "no one practiced yesterday"],
  ].map(([id, value]) => ({ id: id!, who: "Class", what: "", value: value! })),
  skills: [{ id: "s9", title: "The coordinate plane", standards: "" }],
} as unknown as Parameters<typeof fillIn>[0];

test("no id reaches a reader: a bare one is filled, one AMP does not know goes", () => {
  for (const [written, shown] of [
    ["Student 3 f1.", "Diego Salas did 10 problems in 36 minutes this week."],
    ["Open {as9} with a5.", "Open the coordinate plane with Elias Frost."],
    [
      "This follows ({f999}) from practice {f01115}.",
      "This follows from practice.",
    ],
    [
      "{Student 3, f1}.",
      "Diego Salas, did 10 problems in 36 minutes this week.",
    ],
    ["Student 3 F1.", "Diego Salas did 10 problems in 36 minutes this week."],
    ["Open {AS9} with A5.", "Open the coordinate plane with Elias Frost."],
    ["See F20001 for more.", "See for more."],
    ["Students 3 and 5 practiced.", "Diego Salas and Elias Frost practiced."],
    ["Student 12 did {s400}.", "a student did."],
  ] as const) {
    assert.equal(fillIn(table, written), shown, written);
    assert.doesNotMatch(fillIn(table, written), /[{}]|\b(?:as|[fsa])\d/i);
  }
});

test("a value reads as part of its sentence", () => {
  for (const [written, shown] of [
    ["Student 3 has {f2}.", "Diego Salas has 27 skills Strong."],
    ["Student 3 has {f2} skills Strong.", "Diego Salas has 27 skills Strong."],
    [
      "Student 3 did {f1}.",
      "Diego Salas did 10 problems in 36 minutes this week.",
    ],
    [
      "Student 3 has {f1}.",
      "Diego Salas did 10 problems in 36 minutes this week.",
    ],
    ["{f5}.", "No one practiced yesterday."],
    ["No one practiced yesterday. {f5}.", "No one practiced yesterday."],
    [
      "Two students have tried ratios: {f3}.",
      "Two students have tried ratios: Diego Salas and Elias Frost.",
    ],
    [
      "Two groups. {f4}. Start there.",
      "Two groups.\nGroup 1: Diego Salas.\nGroup 2: Elias Frost.\nStart there.",
    ],
    [
      "Practice {s9}. {s9} is next.",
      "Practice the coordinate plane. The coordinate plane is next.",
    ],
  ] as const)
    assert.equal(fillIn(table, written), shown, written);
});

test("an answer about one student says the whole name once, and each area's level once", () => {
  const levels = {
    ...table,
    facts: ["Grade 4 in Data", "Grade 3 in Ratios", "K in Operations"].map(
      (level, i) => ({
        id: `f${i + 1}`,
        who: "Student 3",
        what: "",
        value: `has a likely level of ${level}`,
      }),
    ),
  };
  assert.equal(
    fillIn(
      levels,
      "Student 3 {f1}, {f2} and {f3}. Student 3's best is Data; Student 5 is ahead of Student 3.",
    ),
    "Diego Salas has a likely level of Grade 4 in Data, Grade 3 in Ratios and Kindergarten in Operations. Diego's best is Data; Elias Frost is ahead of Diego.",
  );
  // A first name two people share is never used alone.
  const twins = {
    ...table,
    people: [
      { label: "Student 3", name: "Maya Chen" },
      { label: "Student 5", name: "Maya Ruiz" },
    ],
  };
  assert.equal(
    fillIn(twins, "Student 3 practiced. Student 3 is ready."),
    "Maya Chen practiced. Maya Chen is ready.",
  );
});

test("a label spelled in words is still the child's name", () => {
  const [first] = familySheet.people;
  assert.equal(
    fillIn(familySheet, "How much time did Student One practice?"),
    `How much time did ${first!.name} practice?`,
  );
});

test("a dash between clauses is a comma, and a title keeps its own", () => {
  const sheet = {
    people: [{ label: "Student 1", name: "Pip" }],
    facts: [],
    skills: [
      {
        id: "s1",
        title: "Teen numbers 11–19: ten-and-ones",
        standards: [],
        grade: "K",
      },
    ],
  };
  for (const dash of [" — ", "—", " – ", " - "])
    assert.equal(
      fillIn(sheet, `Student 1 is still working on {s1}${dash}it is early.`),
      "Pip is still working on teen numbers 11–19: ten-and-ones, it is early.",
    );
});

test("the instructions never infer help from a low count without help", () => {
  assert.doesNotMatch(
    insightsSystem,
    /write that the right answers were with help|still needs help/,
  );
  assert.match(insightsSystem, /only from the "right with help" count/);
  assert.match(insightsSystem, /marked by hand/);
  assert.match(insightsSystem, /work on paper adds none/);
});
