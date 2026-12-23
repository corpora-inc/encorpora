import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  generatedProblemSchema,
  type GeneratedProblem,
} from "../src/math/contracts";
import { random } from "../src/math/distribution-practice";
import { gradeAnswer, isValidResponse } from "../src/math/engine";
import {
  diagramMarks,
  markStructuredWork,
  structuredWorkFeedback,
  type WorkBank,
} from "../src/math/structured-work";
import {
  fieldsWork,
  stepsWork,
  workSurface,
  type StepField,
  type StepsOptions,
  type WorkStep,
} from "../src/math/structured-work-kit";

/* The mixed-steps builder (`stepsWork`), checked the way the server checks
 * an answer: the problem passes the contract, the response is admitted by
 * `isValidResponse`, graded by `gradeAnswer` and marked step by step by
 * `markStructuredWork` (src/server/practice-serve.ts). */

const r = (seed = "s1") => random("work-steps-kit", seed);

/** A whole problem around built work, as a generator returns it. */
function problemOf(built: ReturnType<typeof stepsWork>): GeneratedProblem {
  const surface = workSurface(built, {
    prompt: "Show the work.",
    hint: "Work one step at a time.",
    explanation: ["Each step follows from the one before it."],
  });
  return generatedProblemSchema.parse({
    public: {
      id: createHash("sha256").update(built.answer).digest("hex"),
      templateId: "work-steps-kit-test",
      templateVersion: 1,
      seed: "s1",
      prompt: surface.prompt,
      skillId: "quadratic-inequalities",
      response: surface.response,
    },
    answer: surface.answer,
    hint: surface.hint,
    explanation: surface.explanation,
    workGrading: surface.workGrading,
  });
}

/** What the server does with a submitted answer. */
function serve(problem: GeneratedProblem, response: string) {
  assert.ok(
    isValidResponse(problem.public, response, problem.entryPolicy),
    `the server admits ${response}`,
  );
  const work = problem.public.response;
  assert.equal(work.kind, "structured-work");
  if (work.kind !== "structured-work" || !problem.workGrading)
    throw new Error("Not structured work");
  return {
    correct: gradeAnswer(problem, response),
    steps: markStructuredWork(work, problem.workGrading, response).rows,
    feedback: structuredWorkFeedback(work, problem.workGrading, response),
  };
}
const answer = (rows: string[][]) => JSON.stringify(rows);

const signBank: WorkBank = {
  id: "sign",
  label: "Sign",
  options: [
    { id: "a", label: "Positive" },
    { id: "b", label: "Negative" },
    { id: "c", label: "Zero" },
  ],
};
const zeros: WorkStep = {
  label: "Zeros of $x^2-2x-15$",
  fields: [
    { kind: "number", caption: "Smaller zero", value: "-3", maxLength: 6 },
    { kind: "number", caption: "Greater zero", value: "5", maxLength: 6 },
  ],
};
const sign: WorkStep = {
  label: "Sign of the product between the zeros",
  fields: [{ kind: "choice", caption: "Sign", bank: "sign", accept: ["b"] }],
};
const solution: WorkStep = {
  label: "Solution of $x^2-2x-15>0$",
  fields: [
    {
      kind: "expression",
      caption: "Inequality",
      value: "x<-3 or x>5",
      match: "sides",
      variables: ["x"],
      relations: true,
      inequality: true,
      compound: true,
    },
  ],
};
/** The example in the doc comment of `stepsWork`. */
const quadratic = (mode: "build" | "fill" = "build") =>
  stepsWork([zeros, sign, solution], mode, r(), "Your work", {
    banks: [signBank],
  });

const tangentSteps: WorkStep[] = [
  {
    label: "Numerator of $\\tan\\theta$",
    fields: [
      { kind: "number", caption: "Whole number", value: "2", maxLength: 4 },
      {
        kind: "number",
        caption: "Number under the root",
        value: "3",
        maxLength: 4,
      },
    ],
  },
  {
    label: "Denominator of $\\tan\\theta$",
    fields: [
      { kind: "number", caption: "Denominator", value: "3", maxLength: 4 },
    ],
  },
];
const tangentLines: StepsOptions = {
  lines: [
    [
      { text: "$\\tan\\theta$" },
      { text: "=" },
      { field: [0, 0] },
      { text: "√" },
      { field: [0, 1] },
      { text: "÷" },
      { field: [1, 0] },
    ],
  ],
};
/** The second example in the doc comment: tan θ = [ ] √ [ ] ÷ [ ]. */
const tangent = (mode: "build" | "fill" = "build") =>
  stepsWork(tangentSteps, mode, r(), "Your work", tangentLines);

/* ------------------------------------------------------------ credit */

test("a two-field step and a choice step make the key [[a,b],[id]]", () => {
  const built = stepsWork([zeros, sign], "build", r(), "Your work", {
    banks: [signBank],
  });
  assert.equal(built.answer, '[["-3","5"],["b"]]');
  const problem = problemOf(built);
  assert.deepEqual(serve(problem, built.answer), {
    correct: true,
    steps: [true, true],
    feedback: [],
  });
  // Each field of the row has its own caption.
  const work = problem.public.response;
  assert.ok(work.kind === "structured-work");
  assert.deepEqual(
    work.rows[0]!.fields.map((f) => f.label),
    ["Smaller zero", "Greater zero"],
  );
  // The two entries are not interchangeable.
  assert.deepEqual(serve(problem, answer([["5", "-3"], ["b"]])).steps, [
    false,
    true,
  ]);
});

test("a key with a choice is credited, by any accepted option and no other", () => {
  const either: WorkStep = {
    label: "A sign the product never has between the zeros",
    fields: [
      { kind: "choice", caption: "Sign", bank: "sign", accept: ["a", "c"] },
    ],
  };
  const built = stepsWork([zeros, either], "build", r(), "Your work", {
    banks: [signBank],
  });
  assert.equal(built.answer, '[["-3","5"],["a"]]');
  assert.deepEqual(built.workGrading, {
    mode: "fields",
    fields: [
      [
        { kind: "number", value: "-3" },
        { kind: "number", value: "5" },
      ],
      [{ kind: "choice", accept: ["a", "c"] }],
    ],
  });
  const problem = problemOf(built);
  assert.equal(serve(problem, built.answer).correct, true);
  assert.equal(serve(problem, answer([["-3", "5"], ["c"]])).correct, true);
  assert.deepEqual(serve(problem, answer([["-3", "5"], ["b"]])), {
    correct: false,
    steps: [true, false],
    feedback: [
      "1 of 2 steps are correct. Recheck step 2.",
      "Step 2: check “A sign the product never has between the zeros”.",
    ],
  });
  // An id outside the bank is never graded.
  assert.equal(
    isValidResponse(problem.public, answer([["-3", "5"], ["d"]])),
    false,
  );
});

test("the documented example is credited: two fields, a choice, a compound inequality", () => {
  const built = quadratic();
  assert.equal(built.answer, '[["-3","5"],["b"],["x<-3 or x>5"]]');
  assert.deepEqual(built.response.banks, [signBank]);
  const problem = problemOf(built);
  assert.deepEqual(serve(problem, built.answer), {
    correct: true,
    steps: [true, true, true],
    feedback: [],
  });
});

test("a compound inequality is credited with each part read from either side", () => {
  const problem = problemOf(quadratic());
  const withSolution = (text: string) => answer([["-3", "5"], ["b"], [text]]);
  for (const text of [
    "x<-3 or x>5",
    "-3>x or 5<x",
    "x<-3 or 5<x",
    "x < -3 or x > 5",
    "x<-3, x>5",
  ])
    assert.equal(serve(problem, withSolution(text)).correct, true, text);
  for (const text of ["x<-3 or x>=5", "x>-3 or x<5", "x<3 or x>5"])
    assert.deepEqual(
      serve(problem, withSolution(text)).steps,
      [true, true, false],
      text,
    );
  // One part alone, or no relation, is not an answer to this field.
  assert.deepEqual(serve(problem, withSolution("x<-3")).steps, [
    true,
    true,
    false,
  ]);
});

// The parts of a compound entry are compared in the key's order by
// `fieldMatches` (src/math/structured-work.ts). The kit cannot change that:
// the rule holds one value. Take `todo` away when the grader reads the parts
// in any order.
test(
  "a compound inequality is credited with its parts in either order",
  { todo: "fieldMatches compares the parts in the key's order" },
  () => {
    const problem = problemOf(quadratic());
    for (const text of ["x>5 or x<-3", "5<x or -3>x"])
      assert.equal(
        serve(problem, answer([["-3", "5"], ["b"], [text]])).correct,
        true,
        text,
      );
  },
);

test("one wrong field fails only its own step", () => {
  const problem = problemOf(quadratic());
  const cases: [string[][], boolean[]][] = [
    [
      [["-3", "6"], ["b"], ["x<-3 or x>5"]],
      [false, true, true],
    ],
    [
      [["3", "5"], ["b"], ["x<-3 or x>5"]],
      [false, true, true],
    ],
    [
      [["-3", "5"], ["a"], ["x<-3 or x>5"]],
      [true, false, true],
    ],
    [
      [["-3", "5"], ["b"], ["x<-3 or x>6"]],
      [true, true, false],
    ],
  ];
  for (const [rows, steps] of cases) {
    const served = serve(problem, answer(rows));
    assert.equal(served.correct, false);
    assert.deepEqual(served.steps, steps, answer(rows));
    assert.match(
      served.feedback[0]!,
      new RegExp(
        `^2 of 3 steps are correct\\. Recheck step ${steps.indexOf(false) + 1}\\.$`,
      ),
    );
  }
});

test("powers and expanded reach the field and its rule", () => {
  const built = stepsWork(
    [
      {
        label: "The product $(x+3)(x-5)$ multiplied out",
        fields: [
          {
            kind: "expression",
            caption: "Standard form",
            value: "x^2-2x-15",
            variables: ["x"],
            powers: true,
            expanded: true,
          },
        ],
      },
    ],
    "build",
    r(),
    "Your work",
  );
  assert.equal(built.response.rows[0]!.fields[0]!.powers, true);
  const problem = problemOf(built);
  assert.equal(serve(problem, built.answer).correct, true);
  assert.equal(serve(problem, answer([["-15-2x+x^2"]])).correct, true);
  // The same polynomial, not multiplied out.
  assert.equal(serve(problem, answer([["(x+3)(x-5)"]])).correct, false);
  assert.equal(serve(problem, answer([["x^2-2x+15"]])).correct, false);
});

test("a diagram of lines is credited, and a wrong blank fails only its step", () => {
  const built = tangent();
  assert.equal(built.answer, '[["2","3"],["3"]]');
  assert.deepEqual(built.response.diagram, {
    kind: "lines",
    ...tangentLines,
  });
  const problem = problemOf(built);
  assert.deepEqual(serve(problem, built.answer), {
    correct: true,
    steps: [true, true],
    feedback: [],
  });
  const wrong = answer([["2", "5"], ["3"]]);
  const served = serve(problem, wrong);
  assert.equal(served.correct, false);
  assert.deepEqual(served.steps, [false, true]);
  // The page marks each blank of a diagram against the key.
  assert.deepEqual(
    [...diagramMarks(built.response, wrong, problem.answer)!],
    [
      ["0:0", true],
      ["0:1", false],
      ["1:0", true],
    ],
  );
});

/* -------------------------------------------------------------- fill */

test("a fill-in gives an early step whole and asks for the rest", () => {
  const built = quadratic("fill");
  assert.equal(built.answer, '[["",""],["b"],["x<-3 or x>5"]]');
  assert.deepEqual(
    built.response.rows.map((row) => row.fields.map((f) => f.given)),
    [["-3", "5"], [undefined], [undefined]],
  );
  const problem = problemOf(built);
  assert.deepEqual(serve(problem, built.answer).steps, [true, true, true]);
  assert.deepEqual(
    serve(problem, answer([["", ""], ["c"], ["x<-3 or x>5"]])).steps,
    [true, false, true],
  );
  // A given choice shows its first accepted option.
  const choiceFirst = stepsWork([sign, zeros, solution], "fill", r(), "Work", {
    banks: [signBank],
  });
  assert.equal(choiceFirst.response.rows[0]!.fields[0]!.given, "b");
  assert.equal(problemOf(choiceFirst).answer, choiceFirst.answer);
});

test("a fill-in drawn as lines prints the given step where its blanks would be", () => {
  const built = tangent("fill");
  assert.equal(built.answer, '[["",""],["3"]]');
  assert.deepEqual(built.response.diagram, {
    kind: "lines",
    lines: [
      [
        { text: "$\\tan\\theta$" },
        { text: "=" },
        { text: "$2$" },
        { text: "√" },
        { text: "$3$" },
        { text: "÷" },
        { field: [1, 0] },
      ],
    ],
  });
  const problem = problemOf(built);
  assert.equal(serve(problem, built.answer).correct, true);
  assert.deepEqual(serve(problem, answer([["", ""], ["2"]])).steps, [
    true,
    false,
  ]);
});

test("an echo shows an entry again and places nothing", () => {
  const built = stepsWork(
    [
      {
        label: "$36\\div4$",
        fields: [{ kind: "number", caption: "Quotient", value: "9" }],
      },
      {
        label: "$36\\div4+5$",
        fields: [{ kind: "number", caption: "Sum", value: "14" }],
      },
    ],
    "build",
    r(),
    "Your work",
    {
      lines: [
        [{ text: "$36\\div4$" }, { text: "=" }, { field: [0, 0] }],
        [
          { echo: [0, 0] },
          { text: "$+\\,5$" },
          { text: "=" },
          { field: [1, 0] },
        ],
      ],
    },
  );
  assert.equal(serve(problemOf(built), built.answer).correct, true);
});

test("fieldsWork still builds one field a step with no bank", () => {
  const built = fieldsWork(
    [
      {
        label: "Cost of 4 boxes",
        kind: "number",
        value: "12",
        unit: "dollars",
      },
      {
        label: "Cost of $c$ boxes",
        kind: "expression",
        value: "3c",
        variables: ["c"],
      },
    ],
    "build",
    r(),
    "Your work",
  );
  assert.deepEqual(built.response, {
    kind: "structured-work",
    label: "Your work",
    layout: "steps",
    mode: "build",
    banks: [],
    rows: [
      {
        id: "r1",
        label: "Cost of 4 boxes",
        fields: [{ kind: "number", label: "Number", unit: "dollars" }],
      },
      {
        id: "r2",
        label: "Cost of $c$ boxes",
        fields: [
          {
            kind: "expression",
            label: "Expression",
            variables: ["c"],
            maxLength: 24,
          },
        ],
      },
    ],
  });
  assert.equal(
    JSON.stringify(built.response),
    '{"kind":"structured-work","label":"Your work","layout":"steps","mode":"build","banks":[],"rows":[{"id":"r1","label":"Cost of 4 boxes","fields":[{"kind":"number","label":"Number","unit":"dollars"}]},{"id":"r2","label":"Cost of $c$ boxes","fields":[{"kind":"expression","label":"Expression","variables":["c"],"maxLength":24}]}]}',
  );
  assert.equal(built.answer, '[["12"],["3c"]]');
  assert.equal(serve(problemOf(built), built.answer).correct, true);
});

/* ------------------------------------------------------------ limits */

const number = (value = "1", more: Partial<StepField> = {}): StepField =>
  ({ kind: "number", caption: "Value", value, ...more }) as StepField;
const expression = (value = "x", more: Partial<StepField> = {}): StepField =>
  ({
    kind: "expression",
    caption: "Expression",
    value,
    variables: ["x"],
    ...more,
  }) as StepField;
const step = (...fields: StepField[]): WorkStep => ({ label: "Step", fields });
const build = (
  steps: WorkStep[],
  options?: StepsOptions,
  mode: "build" | "fill" = "build",
) => stepsWork(steps, mode, r(), "Your work", options);
const bankOf = (count: number): WorkBank => ({
  id: "pick",
  label: "Pick",
  options: Array.from({ length: count }, (_, i) => ({
    id: `${i + 1}`,
    label: `Option ${i + 1}`,
  })),
});
const choice = (accept = ["1"]): StepField => ({
  kind: "choice",
  caption: "Pick",
  bank: "pick",
  accept,
});

test("six steps fit and seven do not", () => {
  const steps = (n: number) => Array.from({ length: n }, () => step(number()));
  assert.equal(build(steps(6)).response.rows.length, 6);
  assert.throws(() => build(steps(7)), /Work limit: .*1 to 6 steps, not 7/);
  assert.throws(() => build([]), /Work limit: .*1 to 6 steps, not 0/);
});

test("a step holds one field or two", () => {
  assert.throws(
    () => build([step(number(), number(), number())]),
    /Work limit: a step holds 1 or 2 fields, and step 1 has 3/,
  );
  assert.throws(
    () => build([step(number()), step()]),
    /Work limit: a step holds 1 or 2 fields, and step 2 has 0/,
  );
});

test("an entry holds at most 32 characters, and a key fits its field", () => {
  const long = "2x+1+2+3+4+5+6+7+8+9+10+11+12+13";
  assert.equal(long.length, 32);
  assert.equal(
    build([step(expression(long, { maxLength: 32 }))]).answer,
    `[["${long}"]]`,
  );
  assert.throws(
    () => build([step(number("1", { maxLength: 33 }))]),
    /Work limit: an entry holds at most 32 characters, and step 1 "Value" asks for 33/,
  );
  // A number holds 16 characters unless maxLength says more.
  assert.throws(
    () => build([step(number("12345678901234567"))]),
    /Work limit: an entry holds at most 32 characters and step 1 "Value" holds 16, but its key "12345678901234567" has 17/,
  );
  assert.throws(
    () => build([step(expression("x+1+2+3+4+5+6+7+8+9+10+11"))]),
    /Work limit: .*holds 24, but its key .* has 25/,
  );
  assert.throws(
    () => build([step(expression("x+1", { maxLength: 2 }))]),
    /Work limit: .*holds 2, but its key "x\+1" has 3/,
  );
});

test("the longest answer fits 200 characters as JSON, in either mode", () => {
  const two = () => step(expression(), expression());
  // Three steps of two expressions at 24 characters: 169.
  assert.equal(build([two(), two(), two()]).response.rows.length, 3);
  for (const mode of ["build", "fill"] as const)
    assert.throws(
      () => build([two(), two(), two(), two()], undefined, mode),
      /Work limit: the whole answer as JSON holds 200 characters, and with every entry at its longest this one needs 225/,
    );
  // The same four steps with shorter entries fit.
  const short = () =>
    step(
      expression("x", { maxLength: 12 }),
      expression("x", { maxLength: 12 }),
    );
  const built = build([short(), short(), short(), short()]);
  assert.ok(built.answer.length <= 200);
});

test("a bank holds 2 to 12 options", () => {
  for (const count of [2, 12])
    assert.equal(
      build([step(choice())], { banks: [bankOf(count)] }).answer,
      '[["1"]]',
    );
  assert.throws(
    () => build([step(choice())], { banks: [bankOf(1)] }),
    /Work limit: a bank holds 2 to 12 options, and "pick" has 1/,
  );
  assert.throws(
    () => build([step(choice())], { banks: [bankOf(13)] }),
    /Work limit: a bank holds 2 to 12 options, and "pick" has 13/,
  );
});

test("a choice names a bank it was given and options that bank holds", () => {
  assert.throws(
    () => build([step(choice())]),
    /Work step: step 1 "Pick" names the bank "pick", which options.banks does not hold/,
  );
  assert.throws(
    () => build([step(choice(["9"]))], { banks: [bankOf(3)] }),
    /Work step: step 1 "Pick" must accept one or more options of the bank "pick"/,
  );
  assert.throws(
    () => build([step(choice([]))], { banks: [bankOf(3)] }),
    /must accept one or more options/,
  );
});

test("a key is written the way an entry is stored", () => {
  assert.throws(
    () => build([step(expression("x + 1"))]),
    /Work key: write the key of step 1 "Expression" as "x\+1", not "x \+ 1"/,
  );
  assert.throws(
    () => build([step(number("1,200"))]),
    /Work key: write the key of step 1 "Value" as "1200", not "1,200"/,
  );
  assert.throws(
    () => build([step(expression("y+1"))]),
    /Work key: step 1 "Expression" cannot be entered as "y\+1"/,
  );
  assert.throws(
    () => build([step(expression("x^2"))]),
    /Work key: step 1 "Expression" cannot be entered as "x\^2"/,
  );
});

test("lines place every field once, numbers only, and never a choice", () => {
  const two = [step(number("2"), number("3")), step(number("5"))];
  assert.throws(
    () => build(two, { lines: [[{ field: [0, 0] }, { field: [1, 0] }]] }),
    /Work lines: every field needs a place on a line, and step 1 "Value" has none/,
  );
  assert.throws(
    () =>
      build(two, {
        lines: [
          [{ field: [0, 0] }, { field: [0, 1] }],
          [{ field: [1, 0] }, { field: [0, 0] }],
        ],
      }),
    /Work lines: step 1 "Value" is placed twice/,
  );
  assert.throws(
    () =>
      build(two, {
        lines: [[{ field: [0, 0] }, { field: [0, 1] }, { field: [2, 0] }]],
      }),
    /Work lines: a line names step 3 field 1, which does not exist/,
  );
  assert.throws(
    () =>
      build([step(number("2")), step(choice())], {
        banks: [bankOf(3)],
        lines: [[{ field: [0, 0] }]],
      }),
    /Work lines: a written line holds no choice, and step 2 "Pick" is one/,
  );
  assert.throws(
    () =>
      build([step(expression("x+1"))], {
        lines: [[{ text: "$y$" }, { text: "=" }, { field: [0, 0] }]],
      }),
    /Work lines: the page marks each blank on a line as a number, and step 1 "Expression" is an expression/,
  );
});

test("anything else the protocol refuses is thrown with its reason", () => {
  // A fill-in of one step would give everything.
  assert.throws(
    () => build([step(number())], undefined, "fill"),
    /Work response is not valid: A fill-in gives some fields and asks for others/,
  );
  // A fraction key that is not written as a fraction earns no credit.
  assert.throws(
    () =>
      build([step(number("0.5", { fraction: true } as Partial<StepField>))]),
    /Answer key is not credited/,
  );
  assert.throws(
    () =>
      build([step(number())], {
        lines: [
          Array.from({ length: 13 }, (_, i) =>
            i ? { text: "+" } : { field: [0, 0] as [number, number] },
          ),
        ],
      }),
    /Work response is not valid: diagram\.lines\.0: /,
  );
});
