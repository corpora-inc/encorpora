import test from "node:test";
import assert from "node:assert/strict";
import {
  fillIn,
  insightMessages,
  insightProblem,
} from "../src/ai/insights/answer.js";
import { hideNames } from "../src/ai/insights/sheet.js";
import { classSheet, familySheet, insightCases } from "./fixtures/ai-cases.js";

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
  assert.equal(insightProblem(familySheet, good), null);
  assert.equal(
    fillIn(familySheet, good.records),
    "Ava did 88 problems, 71 of 88 without help. multiply a two-digit number by a two-digit number needs practice.",
  );
  for (const [text, why] of [
    ["Student 1 did 88 problems, {f4}.", "a number of its own"],
    ["Student 1 did {f99}.", "unknown f99"],
    ["Student 7 did {f3}.", "unknown student"],
    ["Student 1 did {f9}.", "another student's fact"],
    ["Student 1 is doing fine.", "no record cited"],
    ["Student 1 mastered {s1}, {f14}.", "voice: mastery"],
    ["Student 2 is the weakest, {f10}.", "voice: judges a child"],
    [
      "Student 1 practiced {f1}. They got {f9} right.",
      "another student's fact",
    ],
    ["They got {f9} right.", "another student's fact"],
    ["Student 1 got seventy of eighty-eight, {f4}.", "a number of its own"],
    ["Student 1 practiced {f1}. They got {f4}.", null],
    ["Student 1's lowest share right without help is on {s1}: {f4}.", null],
    ["Student 1 needs a two-digit skill, {f4}.", null],
  ] as const)
    assert.equal(insightProblem(familySheet, reply(text)), why, text);
});

test("the whole class's records can be cited", () => {
  assert.equal(
    insightProblem(classSheet, reply("{f2} practiced this week.")),
    null,
  );
});
