import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  rationalModelFeatures as family,
  rationalModelRows,
  rationalModelTemplate,
  type RationalModel,
} from "../src/math/rational-model-features-practice";
import {
  clientCanDraw,
  generatedProblemSchema,
  type GeneratedProblem,
} from "../src/math/contracts";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import { PrintExerciseBody } from "../src/content/print-exercise";
import { layoutScene } from "../src/math/scene";
import { random } from "../src/math/distribution-practice";

function oracle(problems: GeneratedProblem[], valid = true) {
  const run = spawnSync(
    "python3",
    ["scripts/rational_model_features_math_oracle.py", "--cases"],
    {
      input: JSON.stringify(problems) + "\n",
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: 60_000,
    },
  );
  if (valid) {
    assert.equal(run.status, 0, run.stderr);
    assert.equal(JSON.parse(run.stdout).checked, problems.length);
  } else assert.equal(run.status, 1, run.stderr);
}

for (const context of ["average-cost", "dose"] as const)
  for (const task of ["graph", "table", "sketch"] as const)
    test(`rational model: 1000 independently verified ${context}/${task} seeds`, () => {
      const cases: GeneratedProblem[] = [],
        seen = new Map<string, number>(),
        positions = new Set<string>();
      for (let i = 0; i < 1000; i++) {
        const { model, problem } = family.generate(`rational-model:${i}`, {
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
          family.generate(`rational-model:${i}`, { context, task }).problem,
          problem,
        );
        cases.push(problem);
      }
      for (const count of seen.values())
        assert.ok(count >= 200, `Feature count ${count}`);
      assert.equal(positions.size, 4);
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
      const bad = structuredClone(p);
      bad.answer = p.answer === "option-a" ? "option-b" : "option-a";
      oracle([bad], false);
    });

function renderModel(
  model: RationalModel,
  task: "graph" | "table" | "sketch",
): GeneratedProblem {
  const seed = `accept:${model.context}:${task}`;
  const base = family.generate(seed, { context: model.context, task }).problem;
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
    public: { ...base.public, prompt, response, ...(figure ? { figure } : {}) },
  };
  generatedProblemSchema.parse(problem);
  return problem;
}

test("rational model acceptance tables and exhaustive parameter combinations", () => {
  assert.deepEqual(
    rationalModelRows({
      context: "average-cost",
      fixed: 240,
      cost: 6,
      guests: 40,
      feature: "long-run",
    }),
    [
      [10, 30],
      [20, 18],
      [40, 12],
      [60, 10],
      [120, 8],
      [240, 7],
    ],
  );
  const dose = rationalModelRows({
    context: "dose",
    b: 4,
    peak: 3,
    feature: "maximum",
  });
  assert.deepEqual(dose.slice(0, 5), [
    [0, 0],
    [1, 2.4],
    [2, 3],
    [4, 2.4],
    [6, 1.8],
  ]);
  assert.equal(dose[5]![1], 24 / 17);
  const cases: GeneratedProblem[] = [];
  for (const fixed of [120, 180, 240, 300, 360, 600])
    for (const cost of [4, 5, 6, 8, 10, 12])
      for (const guests of [40, 60, 120, 240]) {
        assert.notEqual(
          guests,
          cost + fixed / guests,
          "Swapping coordinates must be wrong",
        );
        for (const feature of ["point", "long-run"] as const)
          for (const task of ["graph", "table", "sketch"] as const)
            cases.push(
              renderModel(
                { context: "average-cost", fixed, cost, guests, feature },
                task,
              ),
            );
      }
  for (const b of [1, 4, 9, 16])
    for (const peak of [2, 3, 4, 5]) {
      const t = Math.sqrt(b),
        a = 2 * peak * t;
      assert.equal(
        a * b - a * t * t,
        0,
        "Independent derivative numerator at the peak",
      );
      assert.ok(a * b - a * (t / 2) ** 2 > 0);
      assert.ok(a * b - a * (2 * t) ** 2 < 0);
      assert.equal((a * t) / (t * t + b), peak);
      assert.ok(
        (a * 2 * t) / (4 * t * t + b) < peak,
        "Doubled-time replacement is wrong even when time equals peak",
      );
      for (const feature of ["maximum", "increasing", "long-run"] as const)
        for (const task of ["graph", "table", "sketch"] as const)
          cases.push(renderModel({ context: "dose", b, peak, feature }, task));
    }
  oracle(cases);
});

test("rational oracle rejects duplicated correct options and corrupted tables", () => {
  const p = renderModel(
    { context: "dose", b: 4, peak: 3, feature: "maximum" },
    "table",
  );
  const duplicate = structuredClone(p);
  assert.equal(duplicate.public.response.kind, "choice");
  if (duplicate.public.response.kind !== "choice") return;
  const correct = duplicate.public.response.options.find(
    (o) => o.id === duplicate.answer,
  )!;
  duplicate.public.response.options.find(
    (o) => o.id !== duplicate.answer,
  )!.label = correct.label;
  oracle([duplicate], false);
  const corrupted = structuredClone(p);
  assert.equal(corrupted.public.figure?.kind, "scene");
  if (corrupted.public.figure?.kind !== "scene") return;
  const element = corrupted.public.figure.scene.elements[0]!;
  assert.equal(element.type, "table");
  if (element.type !== "table") return;
  element.rows[2]!.cells[0] = "4";
  oracle([corrupted], false);
});

test("rational model public engine, version and capability admission", () => {
  for (let i = 0; i < 200; i++) {
    const seed = `public-model:${i}`;
    assert.deepEqual(
      generateProblem(rationalModelTemplate.id, seed, 1),
      family.generate(seed).problem,
    );
  }
  assert.ok(
    clientCanDraw(rationalModelTemplate, {
      responseCapabilities: ["single-choice-v1", "figure-choice-v1"],
      figureCapabilities: ["scenes-v1"],
    }),
  );
  assert.equal(
    clientCanDraw(rationalModelTemplate, {
      responseCapabilities: ["single-choice-v1"],
      figureCapabilities: ["scenes-v1"],
    }),
    false,
  );
  assert.equal(
    clientCanDraw(rationalModelTemplate, {
      responseCapabilities: ["single-choice-v1", "figure-choice-v1"],
      figureCapabilities: [],
    }),
    false,
  );
});
