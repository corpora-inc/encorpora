import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { clauseProblem } from "../src/math/clause-extensions";
import {
  rightTriangleTestExtensions,
  ratioTransfer,
} from "../src/math/right-triangle-test-clauses";
import {
  specialTriangleTestExtensions,
  specialConfigurations,
} from "../src/math/special-triangle-test-clauses";
import {
  cofunctionExpressions,
  cofunctionProblem,
  cofunctionTasks,
} from "../src/math/cofunction-test-clauses";
import {
  radianComposition,
  radianTestExtensions,
} from "../src/math/radian-test-clauses";
import {
  generateProblem,
  generateProblemFor,
  gradeAnswer,
  templates,
} from "../src/math/engine";
import { generatedProblemSchema } from "../src/math/contracts";
import { layoutScene } from "../src/math/scene";
import { problemLesson } from "../src/content/problem-lessons";
import { rightTriangleTestMethods } from "../src/content/right-triangle-test-methods";
import { typographyIssues } from "./fixtures/math-typography";
const extensions = {
  ...rightTriangleTestExtensions,
  ...specialTriangleTestExtensions,
  ...radianTestExtensions,
  "complementary-trig": { variants: cofunctionTasks },
};
const forced = (id: string, seed: string, task: string) => {
  const meta = templates.find((t) => t.id === id)!;
  return (
    id === "complementary-trig"
      ? cofunctionProblem(meta, seed, task)
      : clauseProblem(meta, seed, task)
  )!;
};

const before: [string, number, string][] = [
  [
    "trig-ratio",
    1,
    "93126131874af8a8ee9971d1d63117fd3e2b48fcfd8c71f8461127ab01b385b6",
  ],
  [
    "special-triangle-in-figure",
    1,
    "d19f256218a43cab1d4c16d5a0081aebf69549ed633b9dc0863c26b9f09818b2",
  ],
  [
    "complementary-trig",
    1,
    "10c457265563c18acc919d2f0a2e69c857f751109f801b2708c2ecfa8b488442",
  ],
  [
    "complementary-trig",
    2,
    "f02ffb4f1091b5ddfb46280b8a329ee0f8abd88e42fb19ffccf0741d87231196",
  ],
  [
    "degree-radian-conversion",
    1,
    "6f82c1b7a41231a5f5dfc450b4018dd88bf0e8ba39f0a747ef63abde45884ec0",
  ],
];

test("ratio-transfer acceptance cases use the full requested answers", () => {
  const fixtures: [string, number[], string][] = [
    ["cosine-other-angle", [0, 1, 12], "3/5"],
    ["special-angle-tangent", [1, 92, 0], "$\\sqrt{3}$"],
    ["similar-sine", [3, 0, 3, 0, 0, 2], "$\\frac{7}{25}$"],
    ["hypotenuse-expression", [37, 1, 17, 0], "$\\frac{17}{\\sin 37^\\circ}$"],
    ["altitude-tangent", [3, 0, 60], "$\\frac{4}{3}$"],
  ];
  for (const [task, draws, expected] of fixtures) {
    let index = 0;
    const p = ratioTransfer((lo, hi) => {
      const n = draws[index++] ?? lo;
      assert.ok(n >= lo && n <= hi);
      return n;
    }, task);
    const answer =
      p.response.kind === "choice"
        ? p.response.options.find((o) => o.id === p.answer)!.label
        : p.answer;
    assert.equal(answer, expected, task);
    if (task === "cosine-other-angle") {
      const base = clauseProblem(
        templates.find((t) => t.id === "trig-ratio")!,
        "fixture",
        task,
      )!;
      const generated = { ...base, answer: p.answer };
      assert.ok(gradeAnswer(generated, "0.6"));
      assert.ok(!gradeAnswer(generated, "4/5"));
    }
  }
});

test("every historical version replays its pre-extension bytes", () => {
  for (const [id, version, expected] of before) {
    const digest = createHash("sha256");
    for (let i = 0; i < 200; i++)
      digest.update(
        JSON.stringify(generateProblem(id, `replay-hs-${i}`, version)),
      );
    assert.equal(digest.digest("hex"), expected, `${id} v${version}`);
  }
});

test("special configurations retain complete radical answers and numeric diameter", () => {
  const fixtures: [string, number[], string][] = [
    ["coordinate-radius-chord", [2, 77, 0, 0], "$9\\sqrt{2}$"],
    ["square-side-choice", [9, 1], "$18$"],
    ["isosceles-perimeter", [15], "$15+15\\sqrt{2}$"],
    ["inscribed-rectangle-area", [26], "52"],
  ];
  for (const [task, draws, expected] of fixtures) {
    let index = 0;
    const p = specialConfigurations((lo, hi) => {
      const n = draws[index++] ?? lo;
      assert.ok(n >= lo && n <= hi);
      return n;
    }, task);
    assert.equal(
      p.response.kind === "choice"
        ? p.response.options.find((o) => o.id === p.answer)!.label
        : p.answer,
      expected,
    );
    if (task === "inscribed-rectangle-area") {
      const base = clauseProblem(
        templates.find((t) => t.id === "special-triangle-in-figure")!,
        "fixture",
        task,
      )!;
      assert.ok(!gradeAnswer({ ...base, answer: p.answer }, "26"));
      assert.ok(!gradeAnswer({ ...base, answer: p.answer }, "676"));
    }
  }
});

test("cofunction acceptance cases rewrite both products and retain exact radicals", () => {
  for (const [task, draws, expected] of [
    ["product-sum-rewrite", [32], "$\\cos^2 58^\\circ+\\cos^2 32^\\circ$"],
    ["radical-transfer", [1, 4, 4, 0], "$\\frac{\\sqrt{7}}{4}$"],
  ] as const) {
    let i = 0;
    const p = cofunctionExpressions((lo, hi) => {
      const v = draws[i++] ?? lo;
      assert.ok(v >= lo && v <= hi);
      return v;
    }, task);
    assert.equal(p.response.kind, "choice");
    if (p.response.kind === "choice")
      assert.equal(
        p.response.options.find((o) => o.id === p.answer)!.label,
        expected,
      );
  }
});

test("radian acceptance cases add before converting and use a qualitative quadrant", () => {
  for (const [task, draws, expected] of [
    ["sum-then-convert", [2, 4, 1, 5, 0], "$195^\\circ$"],
    ["quadrant-angle", [1, 2], "$\\frac{5\\pi}{4}$"],
  ] as const) {
    let i = 0;
    const p = radianComposition((lo, hi) => {
      const v = draws[i++] ?? lo;
      assert.ok(v >= lo && v <= hi);
      return v;
    }, task);
    assert.equal(p.response.kind, "choice");
    if (p.response.kind === "choice")
      assert.equal(
        p.response.options.find((o) => o.id === p.answer)!.label,
        expected,
      );
  }
});

test("each task survives 200 seeds, exact independent math, grading, and scene layout", () => {
  const records = [];
  for (const [id, extension] of Object.entries(extensions)) {
    for (const task of extension.variants)
      for (let i = 0; i < 200; i++) {
        const seed = `hs-transfer-${i}`;
        const p = forced(id, seed, task);
        generatedProblemSchema.parse(p);
        assert.deepEqual(p, forced(id, seed, task));
        assert.ok(gradeAnswer(p, p.answer));
        if (p.public.response.kind === "choice") {
          assert.equal(p.public.response.options.length, 4);
          assert.equal(
            new Set(p.public.response.options.map((o) => o.label)).size,
            4,
          );
          for (const option of p.public.response.options) {
            assert.equal(gradeAnswer(p, option.id), option.id === p.answer);
            if (option.id !== p.answer)
              assert.ok(p.choiceFeedback?.[option.id]);
          }
        }
        if (p.public.figure?.kind === "scene") {
          for (const width of [280, 360, 540]) {
            const layout = layoutScene({ ...p.public.figure.scene, width });
            assert.ok(Number.isFinite(layout.height) && layout.height > 0);
          }
        }
        records.push(p);
      }
  }
  // Also review the learner-facing engine payload after production polishing.
  for (const [id, extension] of Object.entries(extensions)) {
    for (let i = 0; i < 100; i++) {
      const p = generateProblem(id, `public-hs-${i}`);
      if (
        p.variant &&
        (extension.variants as readonly string[]).includes(p.variant.id)
      )
        records.push(p);
    }
  }
  const input = records
    .map((p) => JSON.stringify({ public: p.public, answer: p.answer }))
    .join("\n");
  const result = spawnSync(
    "python3",
    ["scripts/right_triangle_test_oracle.py"],
    { input, encoding: "utf8", maxBuffer: 4 * 1024 * 1024 },
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(
    result.stdout,
    new RegExp(`${records.length} right-triangle task cases passed`),
  );
  const routed = spawnSync(
    "python3",
    [
      "-c",
      "import sys,json,importlib.util; sys.path.insert(0,'scripts'); s=importlib.util.spec_from_file_location('review','scripts/independent-math-review.py'); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); import sat_completion_math_oracle as sat; cases=[json.loads(l) for l in sys.stdin]; [m.clause_coverage_oracle.review_problem(p) for p in cases]; [sat.review_problem(p) for p in cases if p['public']['templateId']=='degree-radian-conversion']; assert all(m.solve_family(p['public'])==m.clause_coverage_oracle.solve(p['public']) for p in cases)",
    ],
    { input, encoding: "utf8", maxBuffer: 4 * 1024 * 1024 },
  );
  assert.equal(routed.status, 0, routed.stderr || routed.stdout);
  const mutant = { ...records[0]!, answer: "99999" };
  assert.notEqual(
    spawnSync("python3", ["scripts/right_triangle_test_oracle.py"], {
      input: JSON.stringify(mutant),
      encoding: "utf8",
    }).status,
    0,
  );
});

test("each active task uses its own teaching and valid mathematical typography", () => {
  for (const [id, extension] of Object.entries(extensions))
    for (const task of extension.variants) {
      const method = rightTriangleTestMethods[task]!;
      assert.ok(method, task);
      for (let i = 0; i < 20; i++) {
        const p = forced(id, `instruction-hs-${i}`, task);
        const texts = [
          p.public.prompt,
          p.hint,
          ...p.explanation,
          ...Object.values(p.choiceFeedback ?? {}),
          method.goal,
          method.intuition ?? "",
          ...method.method,
          method.watch ?? "",
        ];
        if (p.public.response.kind === "choice")
          texts.push(...p.public.response.options.map((o) => o.label));
        for (const text of texts)
          assert.deepEqual(typographyIssues(text), [], `${task}: ${text}`);
        if (i === 0) {
          const lesson = problemLesson(
            id,
            "task-help",
            p.public.prompt,
            p.public.response,
            p,
          );
          assert.equal(lesson.goal, method.goal);
          assert.ok(lesson.example.steps.length >= 2);
        }
      }
    }
});

test("current engine reaches every task and older clients get compatible responses", () => {
  for (const [id, extension] of Object.entries(extensions)) {
    const seen = new Set<string>();
    for (let i = 0; i < 240; i++) {
      const seed = `reach-hs-${i}`,
        p = generateProblem(id, seed);
      if (p.variant) seen.add(p.variant.id);
      if (id === "degree-radian-conversion") {
        const fallback = generateProblemFor(id, seed, [], undefined, [
          "single-choice-v1",
        ]);
        assert.equal(fallback.variant?.axes?.clause, undefined);
        assert.equal(fallback.public.response.kind, "choice");
      } else {
        const fallback = generateProblemFor(
          id,
          seed,
          ["scenes-v1"],
          undefined,
          [],
        );
        assert.ok(
          ["number", "fraction"].includes(fallback.public.response.kind),
        );
      }
    }
    for (const task of extension.variants)
      assert.ok(seen.has(task), `Unreachable ${id}/${task}`);
  }
});
