import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { generateProblem, generateProblemFor, gradeAnswer, templates } from "../src/math/engine";
import { generatedProblemSchema, responseCapabilities, figureCapabilities } from "../src/math/contracts";
import { arcCentralItem, circleCoordinateItem, circleCoordinateTasks, circleGapEntries, circleGapProblem, drawnRadiusItem, pointCircleItem, tangentPointItem, type CircleCoordinateFixture } from "../src/math/circle-gap-variants";
import { rng, finish } from "../src/math/number-geometry-clause-kit";
import { problemLesson } from "../src/content/problem-lessons";
import { layoutScene } from "../src/math/scene";

const meta = (id: string) => templates.find((t) => t.id === id)!;
const forced = (id: string, task: string, seed: string) => circleGapProblem(meta(id), seed, task)!;
const records = Object.entries(circleGapEntries).flatMap(([id, entry]) => entry.tasks.flatMap((task) => Array.from({ length: 200 }, (_, i) => forced(id, task, `circle-gap-${i}`))));

test("every circle task has 200 deterministic, independently checked seeds", () => {
  for (const p of records) {
    generatedProblemSchema.parse(p);
    assert.deepEqual(p, forced(p.public.templateId, p.variant!.id, p.public.seed));
    assert.ok(gradeAnswer(p, p.answer));
    if (p.public.response.kind === "choice") {
      assert.equal(p.public.response.options.length, 4);
      assert.equal(new Set(p.public.response.options.map((o) => o.label)).size, 4);
      for (const option of p.public.response.options) assert.equal(gradeAnswer(p, option.id), option.id === p.answer);
    }
  }
  const oracle = spawnSync("python3", ["scripts/circle_gap_math_oracle.py"], { input: records.map((p) => JSON.stringify(p)).join("\n"), encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  assert.equal(oracle.status, 0, oracle.stderr + oracle.stdout);
  assert.ok(oracle.stdout.includes(`${records.length} problems passed`));
});

test("point-circle fixtures include inside, boundary and exterior comparisons", () => {
  for (const [P, expected] of [[[6, 2], "Inside"], [[0, 7], "On"], [[8, 2], "Outside"]] as const) {
    const item = pointCircleItem(rng("point-fixture", expected), { C: [0, 0], R: [-7, 0], P: [...P] });
    assert.ok(item.response.kind === "choice");
    assert.ok(item.response.options.find((o) => o.id === item.answer)!.label.startsWith(expected));
  }
  const seen = new Set(records.filter((p) => p.variant?.id === "compare-to-circle").map((p) => p.public.response.kind === "choice" && p.public.response.options.find((o) => o.id === p.answer)!.label.split(",")[0]));
  assert.deepEqual([...seen].sort(), ["Inside", "On", "Outside"]);
});

test("tangent membership includes exact halves and axis-aligned radii", () => {
  for (const [C, T] of [[[2, -3], [8, 5]], [[-2, 3], [-2, 10]], [[4, -1], [-5, -1]]] as const) {
    const item = tangentPointItem(rng("tangent-fixture", String(T)), { C: [...C], T: [...T], t: 0.5 });
    assert.ok(item.response.kind === "choice");
    const correct = item.response.options.find((o) => o.id === item.answer)!.label;
    if (T[0] === 8) assert.equal(correct, "$(12,2)$");
    const result = spawnSync("python3", ["scripts/circle_gap_math_oracle.py"], { input: JSON.stringify(finish(meta("circle-segment-lengths"), "fixture", "point-membership", item)), encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
  }
  for (const [Q, residual] of [[[14, 13], 50], [[12, 8], 24], [[12, 3], 4]] as const) assert.equal(3*(Q[0]-8)+4*(Q[1]-5), residual);
});

test("major arcs use the long sweep while minor arcs accept exact half degrees", () => {
  const major = arcCentralItem(rng("arc-fixture", "major"), { theta: 112, arcGiven: "major", format: "choice" });
  assert.ok(major.response.kind === "choice");
  assert.deepEqual(major.response.options.map((o) => o.label).sort(), ["112°", "124°", "248°", "56°"].sort());
  const minor = arcCentralItem(rng("arc-fixture", "minor"), { theta: 73.5, arcGiven: "minor", format: "number" });
  assert.equal(minor.answer, "73.5");
  const result = spawnSync("python3", ["scripts/circle_gap_math_oracle.py"], { input: [major, minor].map((item) => JSON.stringify(finish(meta("circle-angles"), "fixture", "arc-to-central", item))).join("\n"), encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const seen = new Set(records.filter((p) => p.variant?.id === "arc-to-central").map((p) => `${p.variant!.axes!["arc-given"]}/${p.public.response.kind}`));
  assert.deepEqual([...seen].sort(), ["major/choice", "major/number", "minor/choice", "minor/number"]);
});

test("drawn radius fixture offers a radius, proper chord, diameter and interior segment", () => {
  const item = drawnRadiusItem(rng("radius-fixture", "five"), { radius: 5, rotation: 0, interior: [0, 2], names: ["A", "B", "C", "D", "E"] });
  assert.ok(item.response.kind === "choice");
  assert.equal(item.response.options.find((o) => o.id === item.answer)!.label, "$\\overline{OA}$");
  assert.deepEqual(item.response.options.map((o) => o.label).sort(), ["$\\overline{OA}$", "$\\overline{BC}$", "$\\overline{CD}$", "$\\overline{OE}$"].sort());
  const result = spawnSync("python3", ["scripts/circle_gap_math_oracle.py"], { input: JSON.stringify(finish(meta("mcas-circle-radius-distance"), "fixture", "identify-segment", item)), encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
});

test("seven original acceptance models have exact answers", () => {
  const fixtures: [typeof circleCoordinateTasks[number], CircleCoordinateFixture, string][] = [
    ["translated-equation", { h: 3, k: -2, R: 49, u: 0, v: -5 }, "$(x-3)^2+(y+7)^2=49$"],
    ["possible-coordinate", { h: -6, k: 11, R: 64, possibleX: -13 }, "-13"],
    ["translated-resized-equation", { h: -3, k: 2, R: 16, u: 0, v: -7, scale: 3 }, "$(x+3)^2+(y+5)^2=144$"],
    ["symbolic-center-radius", { h: -9, k: 0, R: 100, parameterAxis: "y" }, "Center $(-9,t)$ and radius 10"],
    ["expanded-radical-radius", { h: 5, k: -2, R: 53, expandedMoved: false }, "$\\sqrt{53}$"],
    ["axis-tangency-equation", { h: 6, k: -2, R: 36, axis: "y" }, "$(x-6)^2+(y+2)^2=36$"],
    ["concentric-radius-squared", { h: 2, k: -5, R: 81, scale: 1.5 }, "729/4"],
  ];
  const corpus = fixtures.map(([task, fixed, expected]) => {
    const item = circleCoordinateItem(rng("fixture", task), task, fixed);
    const label = item.response.kind === "choice" ? item.response.options.find((o) => o.id === item.answer)!.label : item.answer;
    assert.equal(label, expected);
    const p = finish(meta("circle-equation"), `fixture-${task}`, task, item);
    if (task === "concentric-radius-squared") {
      assert.ok(gradeAnswer(p, "182.25"));
      assert.ok(gradeAnswer(p, "729/4"));
      assert.ok(!gradeAnswer(p, "121.5"));
    }
    return p;
  });
  const result = spawnSync("python3", ["scripts/circle_gap_math_oracle.py"], { input: corpus.map((p) => JSON.stringify(p)).join("\n"), encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
});

test("old circle versions preserve their complete 200-seed payloads", () => {
  const digests: Record<string, string[]> = {
    "circle-equation": ["ff9e9828722182c9306cc1a465ebb54fa3b2dec155ea6efc9ecec68b1a236fca", "2ee46583276d2b1bbbe936d65f55652b9b157750c0c9525442451c6a8dee37a4"],
    "coordinate-distance-exact": ["ebcf2d2abc898e668b759e9343d6c52bbc61628a2642e4806b185a4aabd42469"],
    "circle-segment-lengths": ["4f1eb45b0eb3ea091b8b2bfb90b9db863496cb51a8e0707c579d5ccb7f3104cc"],
    "circle-angles": ["1389ed945d6a341842277c55950a29dfb949759d2946e12e1f05cf921d65b28f", "40badb78298bfdfcdd6aed1404d1e1e6a182cc5e023e5e4f856967ed787915bb"],
    "mcas-circle-radius-distance": ["5904f3cc89e372fa36768773b45bcd7fdbc6c23139a8f3b422dc214712669b25"],
  };
  for (const [id, hashes] of Object.entries(digests)) hashes.forEach((expected, i) => {
    const payloads = Array.from({ length: 200 }, (_, n) => generateProblem(id, `circle-replay-${n}`, i + 1));
    assert.equal(createHash("sha256").update(JSON.stringify(payloads)).digest("hex"), expected, `${id} v${i + 1}`);
  });
});

test("new task values are reachable, capability gated and have matching lessons", () => {
  for (const [id, entry] of Object.entries(circleGapEntries)) {
    const found = new Map<string, ReturnType<typeof generateProblem>>();
    for (let i = 0; i < 600 && found.size < entry.tasks.length; i++) {
      const p = generateProblem(id, `reach-circle-${i}`);
      if (entry.tasks.includes(p.variant?.id ?? "")) found.set(p.variant!.id, p);
    }
    assert.equal(found.size, entry.tasks.length, id);
    assert.ok(meta(id).requiredResponseCapabilities?.includes("single-choice-v1"));
    for (const [task, p] of found) {
      assert.deepEqual(generateProblem(id, p.public.seed, p.public.templateVersion), p);
      assert.deepEqual(generateProblemFor(id, p.public.seed, figureCapabilities, undefined, responseCapabilities), p);
      if (p.public.response.kind === "choice") {
        const old = generateProblemFor(id, p.public.seed, figureCapabilities, undefined, []);
        assert.equal(old.public.response.kind === "number" || old.public.response.kind === "fraction" || meta(id).requiredResponseCapability === "single-choice-v1", true);
      }
      const lesson = problemLesson(id, `lesson-${task}`, p.public.prompt, p.public.response, p);
      assert.ok(lesson.method.length >= 2);
      assert.ok(lesson.watch);
      assert.ok(lesson.principle);
      if (p.public.figure?.kind === "scene") {
        const scene = p.public.figure.scene;
        for (const width of [320, 390, 612]) assert.doesNotThrow(() => layoutScene({ ...scene, width }));
      }
    }
  }
});
