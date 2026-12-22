import test from "node:test";
import assert from "node:assert/strict";
import { courses, courseIndex } from "../src/curriculum/courses";
import { skills, standards } from "../src/curriculum/catalog";
import { templates } from "../src/math/engine";
import { upperMath, apReview } from "../src/curriculum/alignment/upper-math";
import { compileEdition } from "../src/curriculum/alignment/compiler";
import { frqPoints } from "../src/curriculum/precalculus-evidence";
const math = { skills, standards, families: templates };
const mapped = upperMath(math);
const compiled = compileEdition(mapped, math);
const index = courseIndex();
test("each native course, unit and lesson resolves to its exact inventory", () => {
  assert.equal(compiled.summary.preview, false);
  assert.equal(mapped.courses.length, 4);
  for (const course of mapped.courses) {
    const ids = index[course.id]!;
    const review = compiled.goal(course.id, course.id + "-review")!;
    assert.deepEqual(new Set(Object.keys(review.targetShares!)), new Set(ids));
    assert.ok(
      review.links.some(
        (l) =>
          l.role === "prerequisite" &&
          skills.find((s) => s.id === l.skillId)?.gradeBand === "K",
      ),
    );
    for (const n of course.nodes) {
      const goal = compiled.goal(course.id, n.id)!;
      const targets = goal.links
        .filter((l) => l.role === "target")
        .flatMap((l) => l.templateIds!);
      if (n.kind === "lesson") {
        assert.equal(targets.length, 1);
        assert.equal(n.id, course.id + "-lesson-" + targets[0]);
      } else
        assert.deepEqual(
          new Set(targets),
          new Set(Object.keys(goal.targetShares!)),
        );
    }
  }
});
test("AP review keeps the unit blueprint and the 72 point-level exercise mappings separate", () => {
  const { mc, written, combined } = apReview(courses.precalculus.benchmarks);
  for (const vector of [mc, written, combined])
    assert.ok(
      Math.abs(Object.values(vector).reduce((a, b) => a + b, 0) - 1) < 1e-10,
    );
  const expected = new Map<string, number>();
  for (const p of frqPoints)
    for (const id of new Set(p.templateIds))
      expected.set(
        id,
        (expected.get(id) ?? 0) + 1 / (72 * new Set(p.templateIds).size),
      );
  for (const [id, w] of expected)
    assert.ok(Math.abs(written[id]! - w) < 1e-10, id);
  for (const [id, w] of Object.entries(combined))
    assert.ok(
      Math.abs(w - 0.625 * mc[id]! - 0.375 * (written[id] ?? 0)) < 1e-10,
    );
  const goal = compiled.goal("precalculus", "precalculus-exam")!;
  assert.deepEqual(goal.targetShares, combined);
  const preview = compiled.inspect("precalculus-exam")!;
  assert.deepEqual(preview.targetShares, combined);
  const refs = preview.standards.filter(
    (r) => r.framework === "AP Precalculus" || r.framework === "AMP",
  );
  assert.ok(refs.length > 0 && refs.every((r) => /^[123]\./.test(r.id)));
});
test("partial and invalid lesson weights fail compilation", () => {
  for (const value of [0, -1, Infinity, NaN, undefined]) {
    const edition = upperMath(math);
    const node = edition.courses[0]!.nodes[0]!;
    const copy = { ...node.targetShares };
    const id = Object.keys(copy)[0]!;
    if (value === undefined) delete copy[id];
    else copy[id] = value;
    node.targetShares = copy;
    assert.throws(() => compileEdition(edition, math));
  }
});
