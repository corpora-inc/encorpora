import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import {
  addSubtractTemplates,
  borrows,
  carries,
  digitwiseGap,
  subtractionStory,
} from "../src/math/add-subtract-practice";
import { generatedProblemSchema } from "../src/math/contracts";
import { openerSlots, templateRole } from "../src/learning/placement";
import { problemLesson } from "../src/content/problem-lessons";
import {
  animationFrames,
  animationModel,
} from "../src/web/lesson-animation/model";
import { lessons } from "../src/content/lessons";

const ids = addSubtractTemplates.map((t) => t.id);
const parse = (text: string) => Number(text.replaceAll(",", ""));
const numbersIn = (prompt: string) =>
  (prompt.match(/\d[\d,]*\d|\d/g) ?? []).map(parse);
// Numeric prompt and range checks protect stored version-1 problems. Current
// clause formats are checked separately against the independent oracle below.
const sample = (id: string, n = 300) =>
  Array.from({ length: n }, (_, i) => generateProblem(id, `as-${i}`, 1));

test("version 1 addition and subtraction families are deterministic, valid and exact", () => {
  for (const id of ids)
    for (const [i, p] of sample(id).entries()) {
      assert.deepEqual(p, generateProblem(id, `as-${i}`, 1));
      generatedProblemSchema.parse(p);
      assert.equal(templateRole(id), "assessment");
      assert.equal(p.public.response.kind, "number");
      const [a, b] = numbersIn(p.public.prompt) as [number, number];
      const expected =
        id === "make-hundred"
          ? 100 - a
          : p.public.prompt.includes("+")
            ? a + b
            : a - b;
      assert.equal(Number(p.answer), expected, p.public.prompt);
      assert.ok(expected > 0);
      assert.equal(gradeAnswer(p, p.answer), true);
      assert.equal(gradeAnswer(p, String(expected + 1)), false);
      // The worked solution ends on the answer, written with separators.
      assert.ok(
        p.explanation.some((line) =>
          line.includes(expected.toLocaleString("en-US")),
        ),
        p.public.prompt,
      );
    }
});

test("current addition and subtraction formats agree with the independent oracle", () => {
  const addedFormats: Record<string, string> = {
    "add-three-digit": "multi-part-choice",
    "subtract-three-digit": "multi-part-choice",
    "add-multidigit": "structured-work",
    "subtract-multidigit": "structured-work",
  };
  const cases = ids.flatMap((id) => {
    const problems = Array.from({ length: 120 }, (_, i) =>
      generateProblem(id, `as-current-${i}`),
    );
    const expectedFormats = [
      "number",
      ...(addedFormats[id] ? [addedFormats[id]] : []),
    ];
    assert.deepEqual(
      [...new Set(problems.map((p) => p.public.response.kind))].sort(),
      expectedFormats.sort(),
      id,
    );
    for (const [i, problem] of problems.entries()) {
      generatedProblemSchema.parse(problem);
      assert.deepEqual(problem, generateProblem(id, `as-current-${i}`));
      assert.equal(gradeAnswer(problem, problem.answer), true, `${id}/${i}`);
      assert.equal(gradeAnswer(problem, "-1"), false, `${id}/${i}`);
    }
    return problems;
  });
  const result = spawnSync(
    "python3",
    [
      "-c",
      String.raw`
import json, sys
sys.path.insert(0, "scripts")
import add_subtract_math_oracle as oracle
oracle.review_add_subtract_fixtures()
cases = json.load(sys.stdin)
for problem in cases:
    expected = json.loads(str(oracle.solve_add_subtract(problem["public"])))
    actual = json.loads(problem["answer"])
    assert actual == expected, (problem["public"]["templateId"], problem["public"]["seed"], actual, expected)
print(len(cases))
`,
    ],
    {
      input: JSON.stringify(cases),
      encoding: "utf8",
      timeout: 120000,
      maxBuffer: 4 * 1024 * 1024,
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), String(cases.length));
});

test("version 1 operands stay in each skill's range", () => {
  const bounds: Record<string, [number, number, number]> = {
    "add-two-digit-regroup": [10, 99, 100],
    "subtract-two-digit-regroup": [10, 100, 100],
    "add-three-digit": [100, 999, 1000],
    "subtract-three-digit": [100, 1000, 1000],
    "add-multidigit": [1000, 999999, 999999],
    "subtract-multidigit": [1000, 999999, 999999],
  };
  for (const [id, [low, high, limit]] of Object.entries(bounds))
    for (const p of sample(id)) {
      const [a, b] = numbersIn(p.public.prompt) as [number, number];
      for (const n of [a, b]) assert.ok(n >= low && n <= high, p.public.prompt);
      assert.ok(Number(p.answer) <= limit);
    }
  for (const p of sample("add-two-digit-regroup", 50))
    assert.deepEqual(p.public.figure, {
      kind: "base-ten-pair",
      values: numbersIn(p.public.prompt),
    });
});

test("current addition and subtraction formats preserve the arithmetic result", () => {
  const formats = {
    "add-three-digit": "multi-part-choice",
    "subtract-three-digit": "multi-part-choice",
    "add-multidigit": "structured-work",
    "subtract-multidigit": "structured-work",
  } as const;
  for (const [id, format] of Object.entries(formats)) {
    const seen = new Set<string>();
    for (let i = 0; i < 120; i++) {
      const seed = `as-current-${i}`;
      const p = generateProblem(id, seed);
      assert.deepEqual(p, generateProblem(id, seed));
      generatedProblemSchema.parse(p);
      const response = p.public.response;
      seen.add(response.kind);
      assert.ok(["number", format].includes(response.kind), id);
      const [a, b] = numbersIn(p.public.prompt) as [number, number];
      const expected = id.startsWith("add-") ? a + b : a - b;
      let actual = Number(p.answer);
      if (response.kind === "multi-part-choice") {
        const key = JSON.parse(p.answer) as Record<string, string>;
        const result = response.blanks.find((blank) =>
          blank.id === (id.startsWith("add-") ? "sum" : "diff"),
        )!;
        actual = Number(
          result.options.find((option) => option.id === key[result.id])!.label,
        );
      } else if (response.kind === "structured-work") {
        const rows = JSON.parse(p.answer) as string[][];
        actual = rows.reduce(
          (sum, row, place) => sum + Number(row[0]) * 10 ** place,
          0,
        );
      }
      assert.equal(actual, expected, p.public.prompt);
      assert.equal(gradeAnswer(p, p.answer), true);
      assert.equal(gradeAnswer(p, "not-an-answer"), false);
    }
    assert.deepEqual([...seen].sort(), ["number", format].sort(), id);
  }
});

test("version 1 hard cases appear: regrouping in each place, zeros, and controls", () => {
  const share = (id: string, has: (a: number, b: number) => boolean) =>
    sample(id, 400).filter((p) => {
      const [a, b] = numbersIn(p.public.prompt) as [number, number];
      return has(a, b);
    }).length / 400;
  const twoRegroup = share("add-two-digit-regroup", (a, b) =>
    carries(a, b).includes(0),
  );
  assert.ok(twoRegroup > 0.6 && twoRegroup < 0.95, `${twoRegroup}`);
  const across = share(
    "subtract-three-digit",
    (a, b) => borrows(a, b).acrossZero,
  );
  assert.ok(across > 0.15, `${across}`);
  const controls = share(
    "subtract-three-digit",
    (a, b) => !borrows(a, b).at.length,
  );
  assert.ok(controls > 0.08 && controls < 0.3, `${controls}`);
  const zeros = share(
    "subtract-multidigit",
    (a, b) => borrows(a, b).acrossZero && /[1-9]00/.test(String(a)),
  );
  assert.ok(zeros > 0.4, `${zeros}`);
  const newPlace = share(
    "add-multidigit",
    (a, b) => String(a + b).length > String(Math.max(a, b)).length,
  );
  assert.ok(newPlace > 0.2 && newPlace < 0.5, `${newPlace}`);
});

test("a take-away story within 1,000 asks for the difference", () => {
  assert.equal(642 - 275, 367);
  assert.equal(digitwiseGap(642, 275), 433);
  assert.equal(642 + 275, 917);
  const told = subtractionStory(() => 0, 642, 275);
  assert.match(told.prompt, /had 642 tickets and sold 275/);
  assert.equal((told.prompt.match(/\d[\d,]*/g) ?? []).length, 2);
  assert.ok(told.explanation.some((line) => line.includes("433")));
  assert.ok(told.explanation.some((line) => line.includes("917")));
  let stories = 0;
  for (let i = 0; i < 200; i++) {
    const stored = generateProblem("subtract-three-digit", `story:${i}`, 2);
    assert.equal(stored.variant?.axes?.setting, undefined);
    assert.doesNotMatch(stored.public.prompt, /How many .+ are left/);
    const p = generateProblem("subtract-three-digit", `story:${i}`);
    if (p.variant?.axes?.setting !== "story") continue;
    stories++;
    const nums = numbersIn(p.public.prompt);
    assert.equal(nums.length, 2, p.public.prompt);
    assert.equal(Number(p.answer), nums[0]! - nums[1]!);
    assert.equal(p.public.response.kind, "number");
    assert.equal(gradeAnswer(p, p.answer), true);
    const slip = digitwiseGap(nums[0]!, nums[1]!);
    if (slip !== nums[0]! - nums[1]!)
      assert.equal(gradeAnswer(p, String(slip)), false);
  }
  assert.ok(stories >= 40, `story draws ${stories}`);
});

test("column helpers match place-value arithmetic", () => {
  assert.deepEqual(carries(47, 38), [0]);
  assert.deepEqual(carries(999, 1), [0, 1, 2]);
  assert.deepEqual(borrows(503, 268), { at: [0], acrossZero: true });
  assert.deepEqual(borrows(523, 287), { at: [0, 1], acrossZero: false });
  assert.deepEqual(borrows(40003, 12456), { at: [0], acrossZero: true });
});

test("openers include the whole addition and subtraction items", () => {
  const openers = new Set(openerSlots.flat(2));
  for (const id of [
    "add-two-digit-regroup",
    "subtract-two-digit-regroup",
    "add-three-digit",
    "add-multidigit",
  ])
    assert.ok(openers.has(id), id);
});

test("the regroup animation conserves the sum", () => {
  let trades = 0;
  for (let i = 0; i < 80; i++) {
    const lesson = problemLesson("add-two-digit-regroup", `animation-${i}`);
    const model = animationModel(lesson);
    assert.ok(model && model.kind === "regroup-sum");
    const [a, b] = model.figure.values;
    const frames = animationFrames(model);
    assert.equal(frames.length, 3);
    assert.ok(frames[2]!.math.endsWith(`= ${a + b}$`), frames[2]!.math);
    assert.equal(Number(lesson.example.answer), a + b);
    if ((a % 10) + (b % 10) >= 10) trades++;
  }
  assert.ok(trades > 30);
});

test("every family has one illustrated reference lesson", () => {
  for (const id of ids) {
    const bound = lessons.filter((lesson) => lesson.templateIds.includes(id));
    assert.equal(bound.length, 1, id);
    assert.ok(bound[0]!.sections.some((s) => s.illustration));
  }
});
