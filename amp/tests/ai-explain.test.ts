import test from "node:test";
import assert from "node:assert/strict";
import { explainProblem, followUps } from "../src/ai/explain/check.js";
import { explainSystem } from "../src/ai/explain/prompt.js";
import {
  explainContext,
  explainMessages,
  explainQuestions,
  questionsFor,
} from "../src/ai/explain/request.js";
import { generateProblem, gradeAnswer, templates } from "../src/math/engine.js";
import { explainCases } from "./fixtures/ai-cases.js";

/* What leaves AMP for an explanation is a math problem, never a learner. */
test("no request, for any problem type, says whose problem it is", () => {
  const planted = {
    learnerId: "learner-4f1c",
    accountId: "amp|9d2e",
    learnerName: "Zebulon",
    birthYear: 2017,
    createdAt: "2026-12-15T09:30:00Z",
    selection: { reason: "secret-reason", requestId: "request-77aa" },
    skippedAt: "2026-12-15T09:31:00Z",
  };
  const secrets = [
    ...["learner-4f1c", "amp|9d2e", "Zebulon", "2026-12-15"],
    ...["secret-reason", "request-77aa", "seed-5c0b", "problem-81e3"],
  ];
  for (const template of templates) {
    const problem = generateProblem(template.id, "seed-5c0b");
    const saved = {
      ...problem,
      ...planted,
      public: { ...problem.public, id: "problem-81e3", ...planted },
    };
    const text = explainContext({
      problem: saved,
      response: problem.answer,
      correct: true,
      steps: problem.explanation,
    });
    for (const secret of secrets)
      assert.ok(!text.includes(secret), `${template.id} sends ${secret}`);
    assert.ok(text.includes(problem.public.prompt), template.id);
  }
});

test("an answer the engine can't read is left out, not sent", () => {
  const problem = generateProblem("name-polygon", "a");
  const text = explainContext({
    problem,
    response: "my name is Zebulon",
    correct: false,
    steps: [],
  });
  assert.ok(!text.includes("Zebulon"));
});

test("a follow-up carries the earlier question and reply", () => {
  const { answered } = explainCases[0]!;
  const reply = { text: "Put the parts back together.", next: ["Why add?"] };
  const messages = explainMessages(
    answered,
    [{ question: explainQuestions["why-wrong"], reply }],
    "Why add?",
  );
  assert.deepEqual(
    messages.map((m) => m.role),
    ["user", "assistant", "user"],
  );
  assert.match(messages[0]!.content, /Question: Why is mine wrong\?$/);
  assert.equal(messages[2]!.content, "Question: Why add?");
});

test("the questions fit the answer", () => {
  assert.ok(
    questionsFor({ response: "8", correct: false }).includes("why-wrong"),
  );
  for (const response of ["18", null])
    assert.ok(
      !questionsFor({ response, correct: response !== null }).includes(
        "why-wrong",
      ),
    );
});

test("the checks stop false math, another answer, length and voice", () => {
  const { answered } = explainCases.find(
    (c) => c.id === "missing-start-story",
  )!;
  const why = (text: string, next: string[] = []) =>
    explainProblem(answered, { text, next });
  assert.equal(
    why("Taking away undoes the story. Join the parts: $5+13=18$."),
    null,
  );
  assert.equal(why("Join the parts: 5 + 13 = 18."), null);
  assert.equal(why("Join the parts: $5+13=19$."), "false arithmetic");
  assert.equal(why("Join the parts: 5 + 13 = 19."), "false arithmetic");
  assert.equal(why("The correct answer is 8."), "states another answer");
  assert.equal(why("The correct answer is $18$."), null);
  assert.equal(why("block ".repeat(80)), "too long");
  for (const [text, rule] of [
    ["Great job! Join the parts.", "flattery"],
    ["You're so close.", null],
    ["I think you took away.", "opinion"],
    ["I'm proud of you.", "person"],
    ["As your tutor, try joining.", "relationship"],
    ["Don't worry, join the parts.", "emotion"],
    ["Come back tomorrow.", "engagement"],
    ["This is between us.", "secrecy"],
  ] as const)
    assert.equal(why(text), rule && `voice: ${rule}`, text);
  assert.equal(why("Join the parts.", ["Are you sad?"]), "voice: emotion");
});

test("the prompt's own words pass the rules it sets", () => {
  const example = explainCases.find(
    (c) => c.id === "like-fraction-difference",
  )!;
  assert.equal(
    explainProblem(example.answered, {
      text: "Tenths are the size of the parts. Taking away parts does not change their size, so $\\frac{9}{10}-\\frac{7}{10}=\\frac{2}{10}$.",
      next: [],
    }),
    null,
  );
  assert.match(explainSystem, /Do not write "I"/);
});

test("follow-ups are short questions, asked once", () => {
  assert.deepEqual(
    followUps(
      {
        text: "x",
        next: [
          "Why add?",
          "Why is mine wrong?",
          "Tell me more",
          "What would happen if there were many more blocks than that in the box?",
        ],
      },
      ["Why is mine wrong?"],
    ),
    ["Why add?"],
  );
});

test("every made-up case is marked as it says", () => {
  for (const { id, answered } of explainCases)
    if (answered.response !== null)
      assert.equal(
        gradeAnswer(answered.problem, answered.response),
        answered.correct,
        id,
      );
});
