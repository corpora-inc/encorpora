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
    ["What would a picture of number xxx look like?", "unsuitable word"],
    ["Write it as XXX.", "unsuitable word"],
    ["Write $xxx$ as a power.", "unsuitable word"],
    ["Two sides and an angle is ASS.", "unsuitable word"],
    ["Assume each class passes the assessment.", null],
    ["Find $x$, then $2x \\cdot x$.", null],
  ] as const)
    assert.equal(why(text), rule && `voice: ${rule}`, text);
  assert.equal(why("Join the parts.", ["Are you sad?"]), "voice: emotion");
  assert.equal(
    why("Join the parts.", ["What is xxx?"]),
    "voice: unsuitable word",
  );
  assert.equal(why("Angle $WXZ$ is made of $WXY$ and $YXZ$."), null);
  assert.equal(why("It costs $4 for one and $5 for two."), "a dollar sign");
});

test("false math is caught however it is written, and true math passes", () => {
  const { answered } = explainCases.find(
    (c) => c.id === "missing-start-story",
  )!;
  const why = (text: string) => explainProblem(answered, { text, next: [] });
  for (const text of [
    "$0.6 \\times 0.5 = 0.35$",
    "$4.35 + 2.80 = 7.10$",
    "$1.2 + 3.4 = 4.65$",
    "$5+13 = 18.04$",
    "$\\left(3+4\\right)\\times 2 = 15$",
    "$6 \\leq 5$",
    "$5 \\neq 5$",
    "$12,000 \\div 4 = 4,000$",
    "$2\\frac{1}{2} + 1\\frac{1}{4} = 3\\frac{1}{4}$",
    "$17 \\div 5 = 3$ R $1$",
    "Use 3 x 4 = 13.",
    "$\\frac{2}{3} = 0.66$",
    "Join them: 5 × 4 = 21 dollars.",
  ])
    assert.equal(why(text), "false arithmetic", text);
  for (const text of [
    "$\\left(3+4\\right)\\times 2 = 14$",
    "$5 \\leq 6$ and $5 \\neq 6$",
    "$12,000 \\div 4 = 3,000$",
    "$2\\frac{1}{2} + 1\\frac{1}{4} = 3\\frac{3}{4}$",
    "$-8\\frac14 = -\\frac{33}{4}$",
    "$17 \\div 5 = 3$ R $2$, so one more box.",
    "$74 \\div 5 = 14$ remainder $4$",
    "17 ÷ 5 = 3 with 2 left over.",
    "Three tickets at 4 dollars each cost $3 \\times 4 = 12$ dollars.",
    "3 rows of 4 = 12 chairs",
    "Half of 10 = 5",
    "Use 3 x 4 = 12",
    "The answer is 18. 13 + 5 = 18.",
    "$\\frac{2}{3} = 0.667$ and $\\frac{2}{3} = 0.67$",
    "30 + 30 = 1 hour",
  ])
    assert.equal(why(text), null, text);
  for (const text of [
    "Each costs $4 and you have $5 left.",
    "Each costs \\$4.",
    "Each costs $4.",
  ])
    assert.equal(why(text), "a dollar sign", text);
});

test("a stated answer is read in TeX, as a mixed number, or plain", () => {
  const { answered } = explainCases[0]!;
  const mixed = {
    ...answered,
    problem: {
      ...answered.problem,
      answer: "-33/4",
      public: {
        ...answered.problem.public,
        response: { kind: "fraction" as const },
      },
    },
  } as typeof answered;
  const why = (text: string) => explainProblem(mixed, { text, next: [] });
  for (const right of [
    "$-8\\frac{1}{4}$",
    "$-\\frac{33}{4}$",
    "−33/4",
    "-8.25",
  ])
    assert.equal(why(`The correct answer is ${right}.`), null, right);
  for (const wrong of ["$-\\frac{31}{4}$", "$−7.75$", "−7 3/4", "8.25"])
    assert.equal(
      why(`The correct answer is ${wrong}.`),
      "states another answer",
      wrong,
    );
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
