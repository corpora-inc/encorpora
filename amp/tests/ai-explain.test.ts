import test from "node:test";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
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

test("a problem whose lesson can't be drawn is explained from its steps", (t) => {
  t.mock.method(console, "error", () => {});
  for (const [id, seed] of [
    ["multiply-fractions", "lesson-0"],
    ["percent-applications", "lesson-287"],
  ] as const) {
    const problem = generateProblem(id, seed);
    const text = explainContext({
      problem,
      response: null,
      correct: false,
      steps: problem.explanation,
    });
    assert.ok(text.includes(problem.public.prompt));
    assert.ok(text.includes(problem.explanation[0]!));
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

test("every made-up case is marked as it says", () => {
  for (const { id, answered } of explainCases)
    if (answered.response !== null)
      assert.equal(
        gradeAnswer(answered.problem, answered.response),
        answered.correct,
        id,
      );
});

test("the model check refuses a serving environment even for a dry run", () => {
  for (const flags of [
    { NODE_ENV: "production" },
    { NODE_ENV: "development", AMP_HOSTED_PILOT_READY: "true" },
  ]) {
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/ai-check.ts", "--dry"],
      {
        env: { ...process.env, ...flags },
        encoding: "utf8",
      },
    );
    assert.notEqual(result.status, 0);
    assert.match(
      result.stderr,
      /Run the model check in an isolated development checkout/,
    );
    assert.equal(result.stdout, "");
  }
});

test("the model check distinguishes alternatives without leaking reviewer notes", () => {
  const ids = new Set(explainCases.map((c) => c.id));
  assert.equal(ids.size, explainCases.length);
  for (const c of explainCases) {
    const { answered, question, error } = c;
    const messages = explainMessages(answered, [], explainQuestions[question]);
    const request = messages[0]!.content;
    if (error) assert.ok(!request.includes(error), c.id);
    const feedback =
      answered.response && answered.problem.choiceFeedback?.[answered.response];
    if (feedback) assert.ok(request.includes(feedback), c.id);
    if (c.id.endsWith("-unexplained")) {
      const other = explainCases.find(
        (x) => x.id === answered.problem.public.templateId,
      );
      assert.ok(other);
      assert.equal(
        other.answered.problem.public.prompt,
        answered.problem.public.prompt,
      );
      assert.notEqual(other.answered.response, answered.response);
      assert.equal(question, "why-wrong");
    }
  }
});
