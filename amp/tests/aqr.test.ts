import test from "node:test";
import assert from "node:assert/strict";
import { family, tasks } from "../src/families/aqr";
import { guide } from "../src/curriculum/aqr";
import { layoutScene, sceneSchema } from "../src/math/scene";
import { missingTargets, visibleSteps } from "../src/math/scene/timeline";

const generate = family.practice.generate;
const givens = (text: string) => text.match(/\d+/g)!.map(Number);

test("AQR includes each Texas process and content expectation and keeps original study evidence with the teacher", () => {
  const expected = [7, 8, 8, 20].flatMap((n, section) =>
    Array.from(
      { length: n },
      (_, i) => String(section + 1) + String.fromCharCode(i + 65),
    ),
  );
  assert.deepEqual(
    guide.benchmarks.map((b) => b.id),
    expected,
  );
  for (const id of [
    "1G",
    "2D",
    "2H",
    "3A",
    "4G",
    "4M",
    "4P",
    "4R",
    "4S",
    "4T",
  ]) {
    assert.ok(guide.benchmarks.find((b) => b.id === id)?.teacherEvidence, id);
  }
  assert.deepEqual(
    new Set(guide.units.flatMap((u) => u.templateIds)),
    new Set(guide.benchmarks.flatMap((b) => b.templateIds)),
  );
});

test("Both AQR targets have a private, readable sequence of steps on a phone", () => {
  for (const t of tasks) {
    const seen = new Set<string>();
    for (let i = 0; i < 48 && seen.size < 2; i++) {
      const p = generate(t.id, "walk-" + i);
      const target = p.variant?.axes?.target;
      assert.ok(target, t.id);
      if (seen.has(target)) continue;
      seen.add(target);
      assert.ok(!("walkthrough" in p.public), t.id);
      const scene = sceneSchema.parse(p.walkthrough);
      assert.ok(scene.steps && scene.steps.length >= 2, t.id);
      assert.deepEqual(visibleSteps(scene.steps, "hint"), []);
      for (const width of [272, 360]) {
        const layout = layoutScene({ ...scene, width }, { reveal: true });
        assert.deepEqual(layout.dropped, [], t.id);
        assert.deepEqual(missingTargets(layout, scene.steps), [], t.id);
        const labels = layout.items.filter((item) => item.k === "text");
        for (const [j, { box: a }] of labels.entries()) {
          assert.ok(
            a.x0 >= 0 &&
              a.y0 >= 0 &&
              a.x1 <= layout.width &&
              a.y1 <= layout.height,
            t.id + " clips",
          );
          for (const { box: b } of labels.slice(j + 1))
            assert.ok(
              a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0,
              t.id + " overlaps",
            );
        }
      }
    }
    assert.deepEqual(seen, new Set(t.targets), t.id);
  }
});

test("Survey and inspection tables use whole counts and the correct denominator", () => {
  for (let i = 0; i < 180; i++) {
    const survey = generate("aq-strata", "study-" + i);
    const [east, west, sample, a, b] = givens(survey.public.prompt);
    assert.ok(sample! < east! && sample! < west!);
    const table = survey.walkthrough!.elements[0]!;
    assert.equal(table.type, "table");
    const yes = (east! * a!) / sample! + (west! * b!) / sample!;
    assert.ok(Number.isInteger(yes));
    assert.deepEqual(
      table.rows.map((row) => row.cells),
      [
        [east, (east! * a!) / sample!, `${a}%`],
        [west, (west! * b!) / sample!, `${b}%`],
        [east! + west!, yes, `${(100 * yes) / (east! + west!)}%`],
      ],
    );
    const p = generate("aq-alert", "study-" + i);
    const [hit, bad, miss, good] = givens(p.public.prompt);
    const flags = hit! + miss!;
    assert.ok(bad! < good! && flags !== bad && flags !== good);
    const grid = p.walkthrough!.elements[0]!;
    assert.equal(grid.type, "table");
    assert.deepEqual(
      grid.rows.map((row) => row.cells),
      [
        [bad, hit, `${(100 * hit!) / flags}%`],
        [good, miss, `${(100 * miss!) / flags}%`],
        [bad! + good!, flags, "100%"],
      ],
    );
  }
});

test("Ordinary and adjusted comparisons visibly reverse and the solution uses the requested mix", () => {
  for (let i = 0; i < 80; i++) {
    const p = generate("aq-mix", "reverse-" + i);
    const grid = p.walkthrough!.elements[0]!;
    assert.equal(grid.type, "table");
    const [actual, balanced] = grid.rows[2]!.cells.map(Number);
    assert.ok(actual! < 0 && balanced! > 0);
    assert.equal(
      Number(p.answer),
      p.public.prompt.includes("actual") ? actual : balanced,
    );
    for (const j of [0, 1])
      assert.equal(
        Number(grid.rows[0]!.cells[j]) - Number(grid.rows[1]!.cells[j]),
        grid.rows[2]!.cells[j],
      );
  }
});
test("The signed residual in the chart reaches the requested observation from the fitted mean", () => {
  for (let i = 0; i < 60; i++) {
    const p = generate("aq-curve", "residual-" + i);
    const data = givens(p.public.prompt);
    const power = data.slice(5, 10);
    const target = data.slice(0, 5).indexOf(data[10]!);
    const mean = power.reduce((sum, v) => sum + v, 0) / power.length;
    const parts = p.walkthrough!.elements;
    const line = parts.find((part) => part.id === "forecast");
    const residual = parts.find((part) => part.id === "error");
    assert.ok(line?.type === "segment" && residual?.type === "segment");
    const reading = parts.find((part) => part.id === "reading" + target);
    assert.ok(reading?.type === "circle");
    assert.deepEqual(residual.from, [reading.center[0], line.from[1]]);
    assert.deepEqual(residual.to, reading.center);
    for (const [i, y] of power.entries()) {
      const point = parts.find((part) => part.id === "reading" + i);
      assert.ok(point?.type === "circle");
      const label = parts.find(
        (part) => part.type === "text" && part.text === String(y),
      );
      assert.ok(label?.type === "text");
      assert.equal(point.center[1], label.at[1]);
      assert.ok(
        parts.some(
          (part) =>
            part.type === "text" &&
            part.at[0] === point.center[0] &&
            part.text === String(data[i]) + "°C",
        ),
      );
    }
    assert.equal(Number(p.answer), power[target]! - mean);
    assert.equal(
      Math.sign(Number(p.answer)),
      Math.sign(residual.to[1] - residual.from[1]),
    );
  }
});
test("AQR hints use only numbers already given in the question", () => {
  for (const { id } of tasks)
    for (let seed = 0; seed < 32; seed++) {
      const p = generate(id, "hint-" + seed);
      const numbers = new Set(givens(p.public.prompt));
      for (const n of givens(p.hint))
        assert.ok(numbers.has(n), id + " " + p.hint);
    }
});

test("AQR public diagrams encode the question and expose no solution steps", () => {
  const conditions = new Set<string>(),
    patches = new Set<string>();
  for (const id of [
    "aq-tree",
    "aq-overlap",
    "aq-region",
    "aq-truncated-axis",
  ]) {
    for (let i = 0; i < 120; i++) {
      const p = generate(id, "diagram-" + i);
      const figure = p.public.figure;
      assert.ok(figure?.kind === "scene", id);
      const diagram = sceneSchema.parse(figure.scene);
      assert.equal(diagram.steps?.length ?? 0, 0);
      const text = p.public.prompt;
      const [a, b, c, d, e] = text.match(/\d+(?:\.\d+)?/g)!.map(Number);
      const parts = diagram.elements;
      if (id !== "aq-truncated-axis")
        assert.deepEqual(parts, sceneSchema.parse(p.walkthrough).elements);
      if (id === "aq-tree") {
        const tree = parts[0]!;
        assert.equal(tree.type, "tree");
        assert.deepEqual(
          tree.branches.map((r) => r.label),
          ["Hill", "Lake"],
        );
        for (const [j, branch] of tree.branches.entries()) {
          const rate = j === 0 ? b : c;
          assert.equal(Number(branch.p), (j ? 100 - a : a) / 100);
          assert.deepEqual(
            branch.children!.map((r) => r.label),
            ["Late", "On time"],
          );
          assert.deepEqual(
            branch.children!.map((r) => Number(r.p)),
            [rate / 100, (100 - rate) / 100],
          );
        }
      } else if (id === "aq-overlap") {
        const venn = parts[0]!;
        assert.equal(venn.type, "venn");
        assert.deepEqual(venn.sets, ["Drama", "Music"]);
        assert.deepEqual(venn.regions, {
          a: String(a),
          ab: String(b),
          b: String(c),
          none: String(d),
        });
        assert.equal(venn.universe, a + b + c + d + " students");
        conditions.add(
          text.includes("drama members")
            ? "drama"
            : text.includes("music members")
              ? "music"
              : "all",
        );
      } else if (id === "aq-region") {
        const phone = layoutScene(
          { ...diagram, width: 272 },
          { reveal: false },
        );
        const labels = phone.items.filter((item) => item.k === "text");
        for (const [index, { box: x }] of labels.entries())
          for (const { box: y } of labels.slice(index + 1))
            assert.ok(
              x.x1 <= y.x0 || y.x1 <= x.x0 || x.y1 <= y.y0 || y.y1 <= x.y0,
              p.public.prompt,
            );
        const rectangles = parts.filter((r) => r.type === "rect");
        assert.deepEqual(
          rectangles.map((r) => r.size),
          [
            [a * 6, b * 6],
            [c * 6, b * 6],
            [d * 6, e * 6],
            [Math.min(c, d) * 6, e * 6],
          ],
        );
        assert.deepEqual(
          rectangles.map((r) => r.at),
          [
            [0, 0],
            [0, 0],
            [0, (b - e) * 6],
            [0, (b - e) * 6],
          ],
        );
        if (text.includes("Given")) {
          patches.add(d < c ? "inside" : "extends");
          assert.notEqual(Number(p.answer), (100 * d * e) / (a * b));
        }
      } else {
        for (const [els, base] of [
          [parts, c],
          [p.walkthrough!.elements, 0],
        ] as const) {
          const bars = els.filter((r) => r.type === "rect");
          assert.equal(bars.length, 2);
          assert.ok(
            Math.abs(
              bars[1]!.size[1] / bars[0]!.size[1] - (b - base) / (a - base),
            ) < 1e-10,
          );
          const label = els.find((r) => r.id === "tick");
          assert.ok(label?.type === "text");
          assert.equal(label.text, String(base));
        }
      }
    }
  }
  assert.deepEqual(conditions, new Set(["drama", "music", "all"]));
  assert.deepEqual(patches, new Set(["inside", "extends"]));
});

test("AQR measurements and random designs require using the supplied data", () => {
  const pairs = new Set<string>();
  for (let i = 0; i < 120; i++) {
    const seed = "validity-" + i;
    const [ref, ...readings] = givens(
      generate("aq-repeats", seed).public.prompt,
    );
    const avg = readings.reduce((a, b) => a + b, 0) / readings.length;
    assert.ok(!readings.includes(avg));
    assert.ok(
      readings.every((x) => Math.sign(x - ref) === Math.sign(avg - ref)),
    );
    const [groups, size, take] = givens(
      generate("aq-grid-sample", seed).public.prompt,
    );
    assert.ok(size <= 32 && take < size);
    pairs.add(groups * take === size ? "equal" : "unequal");
    const p = generate("aq-pooled", seed);
    if (new Set(givens(p.public.prompt)).size < 8) pairs.add("ties");
  }
  assert.deepEqual(pairs, new Set(["equal", "unequal", "ties"]));
});
