import assert from "node:assert/strict";
import test from "node:test";
import { rationalLocation } from "../src/math/rational-location-choice";
import { random } from "../src/math/distribution-practice";
import { checkTask } from "./standard-parts-helpers";

for (const task of [
  "rational-horizontal",
  "rational-vertical",
  "rational-pair",
])
  test(`${task}: 240 independent answers, unique choices, varied positions, replay and KaTeX`, () => {
    const cases = checkTask("point-on-signed-grid", task);
    if (task === "rational-pair") {
      const points = cases.map((p) => {
        assert.equal(p.public.response.kind, "figure-choice");
        if (p.public.response.kind !== "figure-choice") throw new Error();
        const e = p.public.response.options.find((o) => o.id === p.answer)!
          .scene.elements[0]!;
        assert.equal(e.type, "graph");
        if (e.type !== "graph") throw new Error();
        return e.points![0]!;
      });
      assert.ok(points.some((p) => p.x === 0));
      assert.ok(points.some((p) => p.y === 0));
      for (const sx of [-1, 1])
        for (const sy of [-1, 1])
          assert.ok(points.some((p) => p.x * sx > 0 && p.y * sy > 0));
    }
  });

test("rational location acceptance models", () => {
  for (const [task, model] of [
    [
      "rational-horizontal",
      {
        denominator: 2,
        target: [-2.5, 0],
        candidates: [
          [-2.5, 0],
          [2.5, 0],
          [-2, 0],
          [0.5, 0],
        ],
        window: [-3, 3],
      },
    ],
    [
      "rational-vertical",
      {
        denominator: 4,
        target: [-0.75, 0],
        candidates: [
          [-0.75, 0],
          [0.75, 0],
          [-0.25, 0],
          [0.25, 0],
        ],
        window: [-1, 1],
      },
    ],
    [
      "rational-pair",
      {
        denominator: 2,
        target: [-1.5, 0.5],
        candidates: [
          [-1.5, 0.5],
          [0.5, -1.5],
          [1.5, -0.5],
          [-0.5, 1.5],
        ],
        window: [-2, 2],
      },
    ],
  ] as const) {
    const p = rationalLocation(
      random("fixture", task),
      task,
      structuredClone(
        model,
      ) as unknown as import("../src/math/rational-location-choice").LocationModel,
    );
    assert.equal(p.response.kind, "figure-choice");
    if (p.response.kind !== "figure-choice") throw new Error();
    const e = p.response.options.find((o) => o.id === p.answer)!.scene
      .elements[0]!;
    assert.deepEqual(
      e.type === "graph"
        ? [e.points![0]!.x, e.points![0]!.y]
        : e.type === "numberLine"
          ? [e.marks![0]!.at, 0]
          : null,
      model.target,
    );
  }
});
