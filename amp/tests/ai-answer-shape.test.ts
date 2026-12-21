import test from "node:test";
import assert from "node:assert/strict";
import { shapeFaults, sourceFaults } from "../scripts/answer-shape.js";
import type { Sheet } from "../src/ai/insights/sheet.js";

/* What the live checks assert (scripts/ai-check-class.ts). Each wrong answer
   is one a model gave over the made-up demo class. */
const names = [
  "Amara Osei",
  "Caleb Ortiz",
  "Diego Salas",
  "Elias Frost",
  "Hana Sato",
  "Lena Fischer",
];
const faults = (
  records: string,
  suggestion: string | null = null,
  question = "How is the class doing?",
) => shapeFaults(question, { records, suggestion }, names).join("\n");

test("an answer that reads wrong is caught", () => {
  for (const [records, suggestion, fault] of [
    ["Diego Salas has 27 skills skills Strong.", null, /doubled word/],
    ["10 of 24 students students have Earned it.", null, /doubled word/],
    ["Ava's level has gone up up 0.4 of a grade.", null, /doubled word/],
    ["They Earned it.", "This follows from f01115 and f03115.", /raw id/],
    ["They Earned it (F20001).", null, /raw id/],
    ["Student 3 is on their way.", null, /raw label/],
    ["The class has Grade 5 and is busy.", null, /not a sentence/],
    ["Hana Sato has 19 skills and 7 skills.", null, /not a sentence/],
    [
      "The class had 6 of 24 students in the last 28 days.",
      null,
      /not a sentence/,
    ],
    [
      "One group is (Elias Frost, who: Caleb Ortiz overlap).",
      null,
      /not a sentence/,
    ],
    [
      "Most practiced.",
      "Check in with Amara Osei, Caleb Ortiz, Elias Frost, and the others in Amara Osei, Caleb Ortiz, Elias Frost and Hana Sato.",
      /named twice/,
    ],
    [
      "Amara Osei, Caleb Ortiz and Elias Frost have no answers yet.",
      "Start with Amara Osei, Caleb Ortiz and Elias Frost.",
      /list of names again/,
    ],
    [
      "Diego Salas did 10 problems this week and 7 right this week.",
      null,
      /says it twice/,
    ],
    [
      "12 of 24 students have a likely level above Grade 5 who have a likely level above Grade 5: Hana Sato.",
      null,
      /same words again/,
    ],
    ["Two to see.\nHana Sato.\n.", null, /a line of nothing/],
    ["One. Two. Three. Four.", null, /^long/],
    ["One.", "One. Two. Three.", /^long/],
  ] as const)
    assert.match(faults(records, suggestion), fault, records);
});

test("a class put in groups has every student once", () => {
  const ask = "Make two groups for tomorrow.";
  const first = "Group 1: Amara Osei, Caleb Ortiz and Diego Salas.";
  assert.equal(
    faults(
      `Here they are.\n${first}\nGroup 2: Elias Frost, Hana Sato and Lena Fischer.`,
      "Start with the first group.",
      ask,
    ),
    "",
  );
  assert.match(
    faults(`${first}\nGroup 2: Elias Frost and Caleb Ortiz.`, null, ask),
    /Caleb Ortiz is in 2 groups[^]*Hana Sato is in no group/,
  );
});

test("an answer that reads right passes", () => {
  assert.equal(
    faults(
      "Diego Salas did 10 problems in 36 minutes on 1 day this week (7 right without help) and has a likely level of Grade 7 (down 0.1 of a grade in 28 days).",
      "Sit with Diego Salas for one problem on Equivalent ratios.",
    ),
    "",
  );
  assert.equal(
    faults(
      "Hana Sato did 4 problems this week and Lena Fischer did 9 problems this week.",
    ),
    "",
  );
});

test("each figure belongs to who the sentence names, and none is made up", () => {
  const fact = (id: string, who: string, what: string, value: string) => ({
    id,
    who,
    what,
    value,
  });
  const sheet: Sheet = {
    scope: "class",
    today: "Monday",
    people: [],
    skills: [],
    actions: [],
    facts: [
      fact("f00005", "Class", "practiced", "2 of 6 students practiced"),
      fact("f00006", "Class", "practiced, who", "Student 1 and Student 2"),
      fact("f10001", "Student 1", "this week", "10 problems this week"),
    ],
  };
  const of = (records: string, question = "How are they?") =>
    sourceFaults(question, { records, suggestion: null }, sheet);
  assert.deepEqual(
    of(
      "{f00005}: {f00006}. Student 1 did {f10001}, Strong in 4 of the last 5.",
    ),
    { facts: 3, misplaced: [], numbers: [] },
  );
  assert.equal(of("Student 2 did {f10001}.").misplaced.length, 1);
  assert.equal(of("Student 2 did F10001.").misplaced.length, 1);
  assert.deepEqual(of("Student 1 did F10001."), {
    facts: 1,
    misplaced: [],
    numbers: [],
  });
  assert.equal(of("They did {f10001}.").misplaced.length, 1);
  assert.equal(of("Student 1 did {f00005}.").misplaced.length, 1);
  assert.equal(of("Student 1 did {f99999}.").misplaced.length, 1);
  assert.match(
    sourceFaults(
      "How is Diego?",
      { records: "Student 2 shares that name.", suggestion: null },
      sheet,
      ["Student 1"],
    ).misplaced.join(),
    /Student 2 was not asked about/,
  );
  assert.deepEqual(of("Three students did 12 problems.").numbers, [
    "Three",
    "12",
  ]);
  assert.deepEqual(of("Here are three.", "Make three groups").numbers, []);
});
