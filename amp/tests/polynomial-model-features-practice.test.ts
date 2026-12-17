import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  polynomialModelFeatures as family,
  polynomialModelRows,
  polynomialModelTemplate,
  type PolynomialModel,
} from "../src/math/polynomial-model-features-practice";
import {
  clientCanDraw,
  generatedProblemSchema,
  type GeneratedProblem,
} from "../src/math/contracts";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import { PrintExerciseBody } from "../src/content/print-exercise";
import { layoutScene } from "../src/math/scene";
import { random } from "../src/math/distribution-practice";

function oracle(problems: GeneratedProblem[]) {
  const run = spawnSync(
    "python3",
    ["scripts/polynomial_model_features_math_oracle.py", "--cases"],
    {
      input: JSON.stringify(problems) + "\n",
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: 60_000,
    },
  );
  assert.equal(run.status, 0, run.stderr);
  assert.equal(JSON.parse(run.stdout).checked, problems.length);
}

for (const context of ["box", "track"] as const)
  for (const task of ["graph", "table", "sketch"] as const)
    test(`polynomial model: 1000 independently verified ${context}/${task} seeds`, () => {
      const cases: GeneratedProblem[] = [],
        seen = new Map<string, number>(),
        positions = new Set<string>();
      for (let i = 0; i < 1000; i++) {
        const { model, problem } = family.generate(`polynomial-model:${i}`, {
          context,
          task,
        });
        generatedProblemSchema.parse(problem);
        seen.set(model.feature, (seen.get(model.feature) ?? 0) + 1);
        positions.add(problem.answer);
        const response = problem.public.response;
        assert.ok(
          response.kind === "choice" || response.kind === "figure-choice",
        );
        assert.equal(new Set(response.options.map((o) => o.label)).size, 4);
        assert.equal(
          response.options.filter((o) => gradeAnswer(problem, o.id)).length,
          1,
        );
        assert.deepEqual(
          family.generate(`polynomial-model:${i}`, { context, task }).problem,
          problem,
        );
        cases.push(problem);
      }
      for (const count of seen.values())
        assert.ok(count >= 200, `Feature count ${count}`);
      assert.equal(positions.size, 4, "Answer uses every position");
      oracle(cases);
      const p = cases[0]!;
      if (p.public.figure?.kind === "scene") layoutScene(p.public.figure.scene);
      if (p.public.response.kind === "figure-choice")
        for (const o of p.public.response.options) layoutScene(o.scene);
      for (const solutions of [false, true])
        assert.ok(
          renderToStaticMarkup(
            createElement(PrintExerciseBody, {
              problem: p,
              number: 1,
              solutions,
            }),
          ),
        );
    });

test("polynomial model acceptance examples, all parameter extremes and independent derivatives", () => {
  assert.deepEqual(
    polynomialModelRows({ context: "box", s: 12, feature: "maximum" }),
    [
      [0, 0],
      [1, 100],
      [2, 128],
      [3, 108],
      [4, 64],
      [5, 20],
      [6, 0],
    ],
  );
  assert.deepEqual(
    polynomialModelRows({
      context: "track",
      p: 6,
      q: 12,
      m: 20,
      feature: "above",
    }),
    [
      [0, 0],
      [2, 4],
      [4, 3.2],
      [6, 0],
      [8, -3.2],
      [10, -4],
      [12, 0],
      [13, 4.55],
    ],
  );
  for (const s of [12, 18, 24, 30, 36]) {
    const model: PolynomialModel = { context: "box", s, feature: "increasing" };
    const peakX = s / 6;
    assert.equal(12 * peakX ** 2 - 8 * s * peakX + s * s, 0);
    assert.equal(24 * peakX - 8 * s, -4 * s);
    const rows = polynomialModelRows(model);
    assert.equal(rows[2]![1], (2 * s ** 3) / 27);
    if (s === 24)
      assert.deepEqual(rows.slice(1, 4), [
        [2, 800],
        [4, 1024],
        [6, 864],
      ]);
  }
  const cases: GeneratedProblem[] = [];
  for (const model of [
    { context: "box", s: 12, feature: "maximum" },
    { context: "box", s: 24, feature: "increasing" },
    { context: "track", p: 8, q: 14, m: 40, feature: "ground" },
  ] as PolynomialModel[]) {
    for (const task of ["graph", "table", "sketch"] as const) {
      const seed = `${model.context}-${task}`;
      const base = family.generate(seed, {
        context: model.context,
        task,
      }).problem;
      const surface = family.family.render(
        model,
        { context: model.context, task },
        random("acceptance", seed),
        random("surface", seed),
      )!;
      const { figure, prompt, response, ...privateFields } = surface;
      const problem = {
        ...base,
        ...privateFields,
        public: {
          ...base.public,
          prompt,
          response,
          ...(figure ? { figure } : {}),
        },
      };
      generatedProblemSchema.parse(problem);
      cases.push(problem);
    }
  }
  oracle(cases);
});

test("polynomial model public engine, version and capability admission", () => {
  for (let i = 0; i < 200; i++) {
    const seed = `public-model:${i}`;
    const direct = family.generate(seed).problem;
    const current = generateProblem(polynomialModelTemplate.id, seed);
    assert.equal(
      current.public.templateVersion,
      polynomialModelTemplate.version,
    );
    assert.deepEqual(
      {
        ...current,
        public: {
          ...current.public,
          templateVersion: direct.public.templateVersion,
        },
      },
      direct,
    );
    const legacy = generateProblem(polynomialModelTemplate.id, seed, 1);
    assert.equal(legacy.public.templateVersion, 1);
    const restored = JSON.parse(
      JSON.stringify(current)
        .replaceAll("cannot make a box.", "cannot make a usable box.")
        .replaceAll(
          "the largest cut that still makes a box.",
          "the largest cut that makes a usable box.",
        )
        .replace(
          `"templateVersion":${polynomialModelTemplate.version}`,
          `"templateVersion":1`,
        ),
    );
    assert.deepEqual(legacy, restored);
  }
  assert.ok(
    clientCanDraw(polynomialModelTemplate, {
      responseCapabilities: ["single-choice-v1", "figure-choice-v1"],
      figureCapabilities: ["scenes-v1"],
    }),
  );
  assert.equal(
    clientCanDraw(polynomialModelTemplate, {
      responseCapabilities: ["single-choice-v1"],
      figureCapabilities: ["scenes-v1"],
    }),
    false,
  );
  assert.equal(
    clientCanDraw(polynomialModelTemplate, {
      responseCapabilities: ["single-choice-v1", "figure-choice-v1"],
      figureCapabilities: [],
    }),
    false,
  );
});
