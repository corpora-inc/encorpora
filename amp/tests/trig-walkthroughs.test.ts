import { coneCut, displacement } from "../src/math/trig-walkthroughs";
import { strict as assert } from "node:assert";
import test from "node:test";
import { generateProblem } from "../src/math/engine";
import { problemLesson } from "../src/content/problem-lessons";
import { sceneSchema, type Scene } from "../src/math/scene/spec";
import { sceneCapability } from "../src/math/scene/capability";
import { layoutScene } from "../src/math/scene/layout";
import { missingTargets } from "../src/math/scene/timeline";
import {
  specialAngleCase,
  trigAreaCase,
  trigEquationCase,
  periodicModelCase,
} from "../src/math/trigonometry-practice";

const families = [
  "right-triangle-missing-leg",
  "complex-distance-midpoint",
  "sinusoid-model",
  "unit-circle-coordinate",
  "special-angle-exact-value",
  "trig-symmetry-value",
  "odd-sine-parameters",
  "sinusoid-parameters",
  "tangent-quadrant-cosine",
  "inverse-trig-value",
  "trig-equation-solutions",
  "trig-triangle-area",
  "geo-sas-triangle-area",
  "rg-triangle-area-sas",
  "sas-area-steps",
  "special-angle-match",
  "polar-cartesian-conversion",
  "polar-graph-identify",
  "parametric-rectangular-convert",
  "parametric-linear-motion",
  "conic-standard-form",
  "cone-section-name",
  "conic-foci",
  "vector-components",
  "fl-vector-dot-product",
  "fl-vector-angle",
];
test("native worked examples keep solved geometry private and compatible with scenes-v1", () => {
  for (const id of families) {
    const example = problemLesson(id, "library").example;
    assert.equal(example.figure?.kind, "scene", id);
    if (example.figure?.kind !== "scene") continue;
    const scene = sceneSchema.parse(example.figure.scene);
    assert.equal(sceneCapability(scene), "scenes-v1", id);
    const layout = layoutScene(scene, { reveal: true });
    // The existing sinusoid graph can omit optional intermediate tick
    // labels. A worked diagram must keep every authored label.
    if (scene.elements.some((e) => e.type === "graph"))
      assert.ok(
        layout.dropped.every((d) => /\.label\.[xy]\./.test(d)),
        id,
      );
    else assert.deepEqual(layout.dropped, [], id);
    assert.deepEqual(missingTargets(layout, scene.steps ?? []), [], id);
    const classic = generateProblem(id, "walkthrough-check", 1);
    const reprint =
      id === "right-triangle-missing-leg" || id === "complex-distance-midpoint";
    if (reprint) assert.ok(!("walkthrough" in classic), id);
    const draw = reprint
      ? Array.from({ length: 30 }, (_, i) =>
          generateProblem(id, `library:lesson:${i}`),
        ).find((problem) => problem.walkthrough)
      : classic;
    assert.ok(draw, id);
    assert.ok(draw.walkthrough || draw.public.figure, id);
    assert.ok(!("walkthrough" in draw.public), id);
    if (draw.walkthrough) assert.ok(!draw.public.figure, id);
  }
});

function near(actual: number, expected: number) {
  assert.ok(
    Math.abs(actual - expected) < 1e-8,
    `${actual} should equal ${expected}`,
  );
}
const get = (s: Scene, id: string) => s.elements.find((p) => p.id === id);
test("the terminal point and every solution ray match the trigonometric argument", () => {
  let offGrid = false;
  for (let i = 0; i < 180; i++) {
    const seed = "rays-" + i;
    const special = specialAngleCase(seed);
    const point = get(special.problem.walkthrough!, "end");
    assert.ok(point?.type === "point");
    near(point.at[0], Math.cos((special.deg * Math.PI) / 180));
    near(point.at[1], Math.sin((special.deg * Math.PI) / 180));
    const { fn, target, doubled, problem } = trigEquationCase(seed);
    const rays = problem.walkthrough!.elements.filter((e) =>
      e.id?.startsWith("ray"),
    );
    const solutions = Array.from(
      { length: 48 },
      (_, j) => (j * Math.PI) / 24,
    ).filter((x) => Math.abs(Math[fn]((doubled ? 2 : 1) * x) - target) < 1e-8);
    assert.equal(rays.length, solutions.length);
    rays.forEach((ray, index) => {
      assert.ok(ray.type === "segment");
      near(ray.to[0], Math.cos(solutions[index]));
      near(ray.to[1], Math.sin(solutions[index]));
      if (doubled && fn === "tan" && Math.abs(target) === 1) offGrid = true;
    });
  }
  assert.ok(
    offGrid,
    "Include tangent arguments whose solutions fall between 15° ticks",
  );
});
test("the perpendicular height gives the worked area and the waveform uses the model's own scale", () => {
  for (let i = 0; i < 54; i++) {
    const seed = "mesh-" + i;
    const area = trigAreaCase(seed);
    const base = get(area.problem.walkthrough!, "tri0");
    const height = get(area.problem.walkthrough!, "height0");
    assert.ok(base?.type === "polygon" && height?.type === "segment");
    near(height.from[0], height.to[0]);
    near(height.from[1], 0);
    if (area.variant !== 3)
      near((base.points[1][0] * height.to[1]) / 2, area.area);
    const { expected, problem, P } = periodicModelCase(seed);
    if (!expected) continue;
    const scene = problem.walkthrough!;
    const graph = get(scene, "wave");
    assert.ok(graph?.type === "polyline");
    const labels = scene.elements
      .filter((e) => e.type === "text")
      .map((e) => e.text);
    const { A, k, B, form } = expected;
    assert.deepEqual(
      labels.slice(0, 3),
      [k - Math.abs(A), k, k + Math.abs(A)].map(String),
    );
    for (const [x, y] of graph.points)
      near(
        k + Math.abs(A) * y,
        k + A * (form === "sin" ? Math.sin : Math.cos)((B * P * x) / 4),
      );
  }
});

test("displacement labels clear the entire rise and arrow in every direction", () => {
  for (const dx of [-3, 0, 3])
    for (const dy of [-4, 0, 4]) {
      if (!dx && !dy) continue;
      const { items } = layoutScene(displacement(0, 0, dx, dy), {
        reveal: true,
      });
      const text = items.filter((e) => e.k === "text");
      const lineY = items.flatMap((e) => (e.k === "line" ? [e.y1, e.y2] : []));
      assert.equal(text.length, 2);
      assert.ok(lineY.length >= 2);
      const top = Math.min(...lineY),
        bottom = Math.max(...lineY);
      assert.ok(text.some((t) => t.box.y1 < top));
      assert.ok(text.some((t) => t.box.y0 > bottom));
    }
});

test("the edge-on cutting plane has the intended angle and clears the vertex unless specified", () => {
  for (const alpha of [25, 45, 54, 65]) {
    for (const beta of [0, alpha - 5, alpha, alpha + 5, 90]) {
      for (const through of [false, true]) {
        const segment = get(coneCut(alpha, beta, through), "cut");
        assert.ok(segment?.type === "segment");
        const [x1, y1] = segment.from,
          [x2, y2] = segment.to;
        const dx = x2 - x1,
          dy = y2 - y1;
        near((Math.atan2(dx, dy) * 180) / Math.PI, beta);
        const distance = Math.abs(x1 * y2 - y1 * x2) / Math.hypot(dx, dy);
        if (through) near(distance, 0);
        else assert.ok(distance > 0.05);
      }
    }
  }
});
