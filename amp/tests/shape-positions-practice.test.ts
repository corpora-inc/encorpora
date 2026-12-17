import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import {
  shapePositions,
  positionScene,
  positionSurface,
  type PositionModel,
} from "../src/math/shape-positions-practice";
import { random } from "../src/math/distribution-practice";
import { generatedProblemSchema } from "../src/math/contracts";
import { gradeAnswer } from "../src/math/engine";

const tasks = ["where-is", "which-is", "object-shape"] as const;
test("a sphere rests on the projected support face without a floor shadow", () => {
  for (const kind of ["cube", "cylinder"] as const) {
    const m: PositionModel = {
      task: "where-is",
      layout: "stack",
      shapes: [
        { kind, size: 1, pose: { turn: 25 }, filled: true },
        { kind: "sphere", size: 0.9, pose: { turn: 0 }, filled: true },
      ],
      asked: 1,
      reference: 0,
      position: "above",
      gap: 0.5,
    };
    const elements = positionScene(m).elements;
    assert.ok(!elements.some((e) => e.id === "s1-g"));
    const face = elements.find(
      (e) => e.id === (kind === "cube" ? "s0-f1" : "s0-t"),
    )!;
    const ball = elements.find((e) => e.id === "s1-o")!;
    assert.ok(face.type === "polygon" && ball.type === "circle");
    const topCenterY =
      face.points.reduce((sum, p) => sum + p[1], 0) / face.points.length;
    assert.ok(
      Math.abs(
        ball.center[1] - ball.r * Math.cos((25 * Math.PI) / 180) - topCenterY,
      ) < 0.0002,
    );
  }
});

test("200 seeds per position task: geometry oracle, unique choices, grading and no note giveaways", () => {
  const cases = tasks.flatMap((task) =>
    Array.from({ length: 200 }, (_, i) => {
      const { problem: p } = shapePositions.generate(`positions-${i}`, {
        task,
      });
      generatedProblemSchema.parse(p);
      assert.equal(p.public.response.kind, "choice");
      if (p.public.response.kind !== "choice") throw new Error("choice");
      assert.equal(
        new Set(p.public.response.options.map((o) => o.label)).size,
        4,
      );
      assert.equal(
        p.public.response.options.filter((o) => gradeAnswer(p, o.id)).length,
        1,
      );
      assert.equal(Object.keys(p.choiceFeedback!).length, 3);
      assert.ok(p.public.figure?.kind === "scene");
      assert.doesNotMatch(
        p.public.figure.scene.note!,
        /\b(cube|cone|cylinder|sphere|circle|square|triangle)\b/i,
      );
      const labels = p.public.response.options.map((o) => o.label).join(" ");
      assert.ok(!(labels.includes("beside") && labels.includes("next to")));
      // Letter choices follow the lettered pictures, never "A. D".
      if (p.variant?.axes?.task === "object-shape")
        assert.equal(labels, "$A$ $B$ $C$ $D$");
      return p;
    }),
  );
  const result = spawnSync(
    "python3",
    [
      "-c",
      "import json,sys; sys.path.insert(0,'scripts'); import shape_positions_math_oracle as o; o.self_test(); ps=json.load(sys.stdin); [o.review_problem(p) for p in ps]; print(len(ps))",
    ],
    {
      input: JSON.stringify(cases),
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "600");
});

test("position acceptance cases and both directions are reachable", () => {
  const shapes = (kinds: PositionModel["shapes"][number]["kind"][]) =>
    kinds.map((kind) => ({ kind, size: 1, pose: { turn: 25 }, filled: true }));
  const cases: [PositionModel, string][] = [
    [
      {
        task: "where-is",
        layout: "stack",
        shapes: shapes(["cube", "cone"]),
        asked: 1,
        reference: 0,
        position: "above",
        gap: 0.5,
      },
      "above the cube",
    ],
    [
      {
        task: "which-is",
        layout: "stack",
        shapes: shapes(["cylinder", "sphere", "cube"]),
        asked: 0,
        reference: 1,
        position: "below",
        gap: 0.5,
      },
      "cylinder",
    ],
    [
      {
        task: "where-is",
        layout: "depth",
        shapes: shapes(["sphere", "cube"]),
        asked: 1,
        reference: 0,
        position: "behind",
        gap: 0.5,
      },
      "behind the sphere",
    ],
    [
      {
        task: "object-shape",
        layout: "objects",
        shapes: shapes(["cylinder", "circle", "cone", "cube"]),
        asked: 0,
        reference: 0,
        position: "beside",
        gap: 0,
        object: "a soup can",
      },
      "$A$",
    ],
  ];
  for (const [m, answer] of cases) {
    const s = positionSurface(m, random("acceptance", "shape"))!;
    assert.ok(s.response.kind === "choice");
    assert.equal(
      s.response.options.find((o) => o.id === s.answer)!.label,
      answer,
    );
  }
  const positions = new Set<string>(),
    slots = new Set<string>();
  for (let i = 0; i < 400; i++) {
    const { model, problem } = shapePositions.generate(`reach-${i}`, {
      task: "where-is",
    });
    positions.add(model.position);
    slots.add(problem.answer);
  }
  assert.equal(positions.size, 6);
  assert.equal(slots.size, 4);
});
