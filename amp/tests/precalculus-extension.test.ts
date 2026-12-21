import assert from "node:assert/strict";
import test from "node:test";
import { guide, newSkills } from "../src/curriculum/precalculus-extension";
import { family, tasks } from "../src/families/precalculus-extension";
import { generatedProblemSchema } from "../src/math/contracts";
import { layoutScene, sceneCapability } from "../src/math/scene";
import { missingTargets, visibleSteps } from "../src/math/scene/timeline";

test("Precalculus covers each framework topic once and exposes the additional teacher evidence", () => {
  const official = [14, 15, 15, 14].flatMap((n, i) =>
    Array.from({ length: n }, (_, j) => `${i + 1}.${j + 1}`),
  );
  const rows = guide.benchmarks.filter((row) => !row.id.startsWith("AMP."));
  assert.deepEqual(
    rows.map((row) => row.id),
    official,
  );
  for (const row of rows)
    assert.ok(row.templateIds.length && row.teacherEvidence, row.id);
  const printed = guide.units.flatMap((u) => u.templateIds);
  assert.equal(new Set(printed).size, printed.length);
  assert.deepEqual(
    new Set(printed),
    new Set(guide.benchmarks.flatMap((row) => row.templateIds)),
  );
  for (const skill of newSkills)
    assert.ok(
      tasks.some((t) => t.skill === skill.id),
      skill.id,
    );
  for (const t of tasks) assert.ok(printed.includes(t.id), t.id);
});

test("Both Precalculus variants have a usable illustration and private steps", () => {
  for (const t of tasks) {
    const seen = new Set();
    for (let i = 0; i < 32; i++) {
      const p = family.practice.generate(t.id, "verify-" + i);
      generatedProblemSchema.parse(p);
      assert.equal(Boolean(p.public.figure), Boolean(t.shown), t.id);
      assert.ok(!("walkthrough" in p.public), t.id);
      const target = p.variant?.axes?.target;
      if (seen.has(target)) continue;
      seen.add(target);
      const walk = p.walkthrough!;
      assert.ok(walk.steps && walk.steps.length >= 2, t.id);
      // The last cue must explain the requested quantity, even if an
      // intermediate value has the opposite sign or different units.
      assert.ok(
        walk.steps.at(-1)!.caption.endsWith(p.explanation.at(-1)!),
        t.id,
      );
      assert.deepEqual(visibleSteps(walk.steps, "hint"), [], t.id);
      assert.equal(sceneCapability(walk), "scenes-v1", t.id);
      for (const width of [272, 360]) {
        const layout = layoutScene({ ...walk, width }, { reveal: true });
        assert.deepEqual(missingTargets(layout, walk.steps), [], t.id);
        // The renderer suppresses optional axis ticks that collide with
        // a curve. It must retain all plotted labels and table entries.
        const required = (id: string) => !/^g\.label\.(x|y|origin)\b/.test(id);
        assert.deepEqual(layout.dropped.filter(required), [], t.id);
        if (p.public.figure?.kind === "scene") {
          assert.deepEqual(
            layoutScene({ ...p.public.figure.scene, width }).dropped.filter(
              required,
            ),
            [],
            t.id,
          );
        }
      }
    }
    assert.deepEqual(seen, new Set(t.targets), t.id);
  }
});

test("The open point, circle branch and semilog reading agree with the graphed rule", () => {
  for (const id of ["pcx-hole", "pcx-circle", "pcx-semilog"]) {
    for (let i = 0; i < 64; i++) {
      const problem = family.practice.generate(id, "image-" + i);
      const g = problem.walkthrough!.elements[0];
      assert.ok(g?.type === "graph", id);
      const p = g.points!.at(-1)!;
      if (id === "pcx-circle") {
        const c = g.circles![0]!;
        assert.equal(
          (p.x - c.center[0]) ** 2 + (p.y - c.center[1]) ** 2,
          c.r ** 2,
        );
        assert.equal(p.y, Number(problem.answer));
        assert.equal(
          p.y < c.center[1],
          problem.public.prompt.includes("lower"),
        );
      } else {
        const line = g.curves![0]!.fn;
        assert.ok(line.f === "poly", id);
        assert.equal(p.y, line.c[0]! + line.c[1]! * p.x);
        if (id === "pcx-hole") {
          assert.ok(p.open);
          assert.equal(p.y, Number(problem.answer));
          assert.ok(problem.public.prompt.includes(`x-${p.x}`));
        } else {
          assert.equal(p.x, 1);
          const base = Number(problem.public.prompt.match(/log_\{(\d+)\}/)![1]);
          assert.equal(
            base ** (problem.variant?.id === "factor" ? line.c[1]! : p.y),
            Number(problem.answer),
          );
        }
      }
    }
  }
});

test("Worked tables retain all the original observations at the right inputs", () => {
  for (const id of [
    "pcx-model-window",
    "pcx-log-scale",
    "pcx-rate-table",
    "pcx-polar-distance",
  ]) {
    for (let i = 0; i < 24; i++) {
      const p = family.practice.generate(id, "table-" + i);
      const a = p.public.figure;
      assert.ok(a?.kind === "scene");
      const source = a.scene.elements[0];
      const worked = p.walkthrough!.elements[0];
      assert.ok(source?.type === "table" && worked?.type === "table");
      for (const row of source.rows) {
        const expanded: typeof row | undefined = worked.rows.find(
          (entry) => entry.label.split(" ")[0] === row.label,
        );
        assert.ok(expanded, id);
        assert.equal(
          expanded.cells[id === "pcx-log-scale" ? 1 : 0],
          row.cells[0],
          id,
        );
      }
      if (id === "pcx-polar-distance") {
        for (const row of worked.rows)
          assert.equal(row.cells[1], Math.abs(Number(row.cells[0])));
      }
    }
  }
});
