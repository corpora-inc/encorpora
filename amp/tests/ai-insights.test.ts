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
  ] as const)
    assert.equal(insightProblem(familySheet, reply(text)), why, text);
});

test("the whole class's records can be cited", () => {
  assert.equal(
    insightProblem(classSheet, reply("{f2} practiced this week.")),
    null,
  );
});
