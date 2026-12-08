import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import {
  generateMeasureFractionPlot,
  measurementProblem,
  measureFractionPlotTemplate,
  type MeasurementModel,
} from "../src/math/measure-fraction-plot-practice";
import { clientCanDraw, generatedProblemSchema } from "../src/math/contracts";
import { random } from "../src/math/distribution-practice";
import { layoutScene } from "../src/math/scene/layout";
import { gradeAnswer } from "../src/math/engine";
import { fixedHint, unnamedGivens } from "./fixtures/hint-rules";

test("measurement hints name the instance's stated givens", () => {
  assert.equal(fixedHint("measure-fraction-plot"), false);
  assert.equal(unnamedGivens("measure-fraction-plot"), false);
});

test("200 seeds each in halves and fourths: exact independent counts, choices, misconceptions and layout", () => {
  const seen = { halves: 0, fourths: 0 };
  const cases = [];
  for (let i = 0; Math.min(...Object.values(seen)) < 200; i++) {
    assert.ok(i < 3000);
    const p = generateMeasureFractionPlot(
      "measure-fraction-plot",
      `measure-${i}`,
    );
    const task = p.variant!.axes!.task as keyof typeof seen;
    if (seen[task] >= 200) continue;
    seen[task]++;
    cases.push(p);
    generatedProblemSchema.parse(p);
    assert.ok(gradeAnswer(p, p.answer));
    const response = p.public.response;
    assert.ok(response.kind === "multi-part-choice");
    const key = JSON.parse(p.answer);
    for (const b of response.blanks) {
      assert.equal(new Set(b.options.map((o) => o.label)).size, 5);
      for (const o of b.options)
        assert.equal(
          gradeAnswer(p, JSON.stringify({ ...key, [b.id]: o.id })),
          o.id === key[b.id],
        );
    }
    assert.ok(p.public.figure?.kind === "scene");
    const figure = p.public.figure.scene;
    const rulers = figure.elements.filter((e) => e.type === "ruler");
    const d = rulers[0]!.parts;
    const ticks = rulers.map((e) => e.object!.to);
    const sorted = (vs: number[]) => [...vs].sort((a, b) => a - b);
    for (const wrong of [
      ticks.map((t) => Math.floor(t / d) * d),
      ticks.map((t) => t + 1),
      [...new Set(ticks)],
      ...(d === 4 ? [ticks.map((t) => Math.round(t / 2) * 2)] : []),
    ])
      assert.notDeepEqual(sorted(wrong), sorted(ticks));
    // Scene-only checks, without a browser: all labels visible at phone width.
    const layout = layoutScene(figure);
    assert.ok(layout.width <= 300);
    assert.deepEqual(layout.dropped, []);
    const plotText = layout.items
      .filter((x) => x.k === "text")
      .filter((x) => x.id.startsWith("plot-"));
    assert.equal(plotText.length, response.blanks.length + 1);
    for (let j = 1; j < plotText.length - 1; j++)
      assert.ok(
        plotText[j - 1]!.box.x1 < plotText[j]!.box.x0,
        "plot labels do not overlap",
      );
    const rulerText = layout.items
      .filter((x) => x.k === "text")
      .filter((x) => x.id.startsWith("measurement-"));
    const rulerBottom = Math.max(...rulerText.map((x) => x.box.y1));
    const plotTop = Math.min(...plotText.map((x) => x.box.y0)) - 8;
    assert.ok(rulerBottom < plotTop, "plot stays below every ruler");
    for (const a of rulerText)
      for (const b of rulerText) {
        if (a.id.split(".")[0] === b.id.split(".")[0]) continue;
        assert.ok(
          a.box.x1 <= b.box.x0 ||
            b.box.x1 <= a.box.x0 ||
            a.box.y1 <= b.box.y0 ||
            b.box.y1 <= a.box.y0,
          `ruler labels do not overlap: ${p.public.seed}, ${a.id}, ${b.id}`,
        );
      }
  }
  const result = spawnSync(
    "python3",
    [
      "-c",
      "import json,sys; sys.path.insert(0,'scripts'); import measure_fraction_plot_math_oracle as o; o.self_test(); ps=json.load(sys.stdin); [o.review_problem(p) for p in ps]; print(len(ps))",
    ],
    {
      input: JSON.stringify(cases),
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "400");
});

test("fractional measurement requires ruler and count-picker capabilities", () => {
  assert.equal(
    clientCanDraw(measureFractionPlotTemplate, {
      responseCapabilities: ["multi-part-choice-v1"],
      figureCapabilities: ["scenes-v1"],
    }),
    false,
  );
  assert.equal(
    clientCanDraw(measureFractionPlotTemplate, {
      responseCapabilities: [],
      figureCapabilities: ["scenes-v2"],
    }),
    false,
  );
  assert.equal(
    clientCanDraw(measureFractionPlotTemplate, {
      responseCapabilities: ["multi-part-choice-v1"],
      figureCapabilities: ["scenes-v2"],
    }),
    true,
  );
});

test("fractional measurement acceptance cases", () => {
  const models: MeasurementModel[] = [
    {
      d: 4,
      origin: 4,
      counts: [0, 2, 1, 2, 1],
      ticks: [5, 7, 6, 5, 8, 7],
      noun: "crayon",
      shape: "pencil",
    },
    {
      d: 2,
      origin: 4,
      counts: [0, 2, 0, 3],
      ticks: [5, 7, 5, 7, 7],
      noun: "ribbon",
      shape: "ribbon",
    },
    {
      d: 4,
      origin: 12,
      counts: [0, 2, 0, 2, 1, 1],
      ticks: [13, 16, 15, 13, 17, 15],
      noun: "pencil",
      shape: "pencil",
    },
  ];
  for (const m of models) {
    const p = measurementProblem(
      m,
      "acceptance",
      random("measurement", "acceptance"),
    );
    assert.ok(p.public.response.kind === "multi-part-choice");
    const key = JSON.parse(p.answer);
    assert.deepEqual(
      p.public.response.blanks.map((b) =>
        Number(b.options.find((o) => o.id === key[b.id])!.label),
      ),
      m.counts,
    );
  }
});
