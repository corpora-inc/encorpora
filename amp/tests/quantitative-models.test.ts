import assert from "node:assert/strict";
import test from "node:test";
import { problemLesson } from "../src/content/problem-lessons";
import { generateProblem, generateProblemFor } from "../src/math/engine";
import { layoutScene, sceneCapability, sceneSchema } from "../src/math/scene";
import type { Scene } from "../src/math/scene";
import { targetRegion } from "../src/math/scene/chance-walkthroughs";

const IDs = [
  "measurement-report-meaning",
  "measurement-error-bound",
  "justified-report-from-measurements",
  "precision-report-critique",
  "addition-rule-steps",
  "independent-events-probability",
  "area-probability",
  "expected-value",
  "standard-deviation-compare",
  "sample-size-margin",
  "sample-proportion-estimate",
  "scope-of-inference-choice",
  "conditional-everyday-reasoning",
  "independence-test",
  "strategy-expected-value",
  "average-rate-steps",
  "average-rate-formula",
];

function checkLayout(scene: Scene, key: string) {
  assert.equal(sceneCapability(scene), "scenes-v1", key);
  const { items } = layoutScene(sceneSchema.parse(scene), { reveal: true });
  for (const step of scene.steps ?? [])
    for (const { target } of step.actions) {
      assert.ok(
        items.some((d) => d.id === target || d.id.startsWith(target + ".")),
        key + " missing " + target,
      );
    }
  const texts = items.filter((d) => d.k === "text");
  for (const [i, a] of texts.entries()) {
    for (const b of texts.slice(i + 1)) {
      assert.ok(
        a.box.x1 <= b.box.x0 ||
          b.box.x1 <= a.box.x0 ||
          a.box.y1 <= b.box.y0 ||
          b.box.y1 <= a.box.y0,
        key + " overlaps " + a.plain + " and " + b.plain,
      );
    }
  }
}

test("quantitative examples reveal the matching private model with valid scene targets", () => {
  for (const id of IDs) {
    for (const seed of ["library", "course-example"]) {
      const { example } = problemLesson(id, seed);
      assert.equal(example.figure?.kind, "scene", id);
      if (example.figure?.kind === "scene")
        checkLayout(example.figure.scene, id);
    }
    for (let i = 0; i < 24; i++) {
      const p = generateProblem(id, "worked-" + i);
      assert.ok(!("walkthrough" in p.public));
      // A few independence questions already show a two-way table as a given.
      if (!p.walkthrough) {
        assert.equal(id, "independence-test");
        assert.equal(p.public.figure?.kind, "scene");
        continue;
      }
      assert.equal(p.public.figure, undefined, id);
      checkLayout(p.walkthrough, id);
    }
  }
  const old = generateProblemFor("measurement-error-bound", "mass", []);
  assert.equal(old.walkthrough, undefined);
  assert.deepEqual(
    old.public,
    generateProblem("measurement-error-bound", "mass").public,
  );
});

test("both sides of an error bar agree with stated relative and absolute limits", () => {
  const kinds = new Set<string>();
  for (let i = 0; i < 64; i++) {
    const p = generateProblem("measurement-error-bound", "bounds-" + i);
    const m = /mass of ([\d.]+) g.+?at most ([\d.]+)(%| g)/.exec(
      p.public.prompt,
    )!;
    const center = Number(m[1]),
      limit = Number(m[2]) * (m[3] === "%" ? center / 100 : 1);
    kinds.add(m[3]!);
    const ends = p.walkthrough!.elements.filter(
      (e) => e.type === "text" && /^\d+(\.\d+)?$/.test(e.text),
    );
    assert.deepEqual(
      ends.map((t) => (t.type === "text" ? Number(t.text) : null)),
      [+(center - limit).toFixed(2), +(center + limit).toFixed(2)],
    );
    const rounded = generateProblem(
      "measurement-report-meaning",
      "bounds-" + i,
    ).walkthrough!;
    assert.deepEqual(
      rounded.elements.flatMap((e) =>
        e.type === "point" && e.id !== "reading" ? [e.shape] : [],
      ),
      ["dot", "open"],
    );
  }
  assert.equal(kinds.size, 2);
});

test("spinner mean includes zero sections and the cost of every play", () => {
  for (let i = 0; i < 64; i++) {
    const p = generateProblem("expected-value", "spinner-" + i);
    const t = p.walkthrough!.elements[0]!;
    assert.ok(t.type === "table");
    const cost = Number(/game costs (\d+)/.exec(p.public.prompt)?.[1] ?? 0);
    const sections = Number(/(\d+) equal sections/.exec(p.public.prompt)![1]);
    const [num, den = 1] = p.answer.split("/").map(Number);
    const rows = t.rows.slice(0, -1);
    assert.equal(
      rows.reduce((n, r) => n + Number(r.cells[0]), 0),
      sections,
    );
    const sum = rows.reduce(
      (n, r) => n + Number(r.label) * Number(r.cells[0]),
      0,
    );
    assert.deepEqual(t.rows.at(-1)!.cells, [sections, sum]);
    assert.equal((sum - sections * cost) * den, num! * sections);
  }
});

test("complementary dart questions keep the geometry and switch the shaded area", () => {
  const hit = targetRegion(9, 9, {
    shape: "circle",
    radius: 2,
    outside: false,
  });
  const miss = targetRegion(9, 9, {
    shape: "circle",
    radius: 2,
    outside: true,
  });
  for (const [scene, outer, inner] of [
    [hit, "paper", "accent-fill"],
    [miss, "accent-fill", "paper"],
  ] as const) {
    const [board, disk] = scene.elements;
    assert.ok(board?.type === "rect" && disk?.type === "circle");
    assert.deepEqual(board.size, [9, 9]);
    assert.equal(disk.r, 2);
    assert.equal(board.fill, outer);
    assert.equal(disk.fill, inner);
  }
});

test("a warranty price at the minimum can tie the mean repair bill", () => {
  const p = generateProblem("strategy-expected-value", "tie-2065");
  assert.match(p.public.prompt, /warranty costs 10 dollars/);
  const response = p.public.response;
  assert.ok(response.kind === "choice");
  assert.match(
    response.options.find((o) => o.id === p.answer)!.label,
    /Either choice:.*10 dollars/,
  );
  assert.match(
    p.explanation.join(" "),
    /Both options cost 10 dollars on average/,
  );
  const t = p.walkthrough!.elements[0]!;
  assert.ok(t.type === "table");
  assert.deepEqual(t.highlight?.rows, [0, 1]);
  assert.deepEqual(
    t.rows.map((r) => r.cells[0]),
    [10, 10],
  );
});

test("survey overlap states its independence assumption and uses expected counts", () => {
  for (let i = 0; i < 128; i++) {
    const p = generateProblem("independence-test", "overlap-" + i);
    if (!p.public.prompt.startsWith("A survey asked")) continue;
    const [n, a, b] = p.public.prompt
      .match(/\d+/g)!
      .map(Number)
      .filter((x) => x > 2);
    const v = p.walkthrough!.elements[0]!;
    assert.ok(v.type === "venn");
    assert.equal(v.universe, "Expected if independent");
    assert.equal(Number(v.regions?.ab), (a! * b!) / n!);
    assert.match(p.walkthrough!.steps![0]!.caption, /Under independence/);
    return;
  }
  assert.fail("No survey count in the seed bank");
});
