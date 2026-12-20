import assert from "node:assert/strict";
import test from "node:test";
import { skills, standards } from "../src/curriculum/catalog";
import { templates } from "../src/math/engine";
import { compileEdition } from "../src/curriculum/alignment/compiler";
import { im } from "../src/curriculum/alignment/im/index";
import { checked } from "../src/curriculum/alignment/im/review";
import suggestions from "../src/curriculum/alignment/im/targets.json";
import indexes from "../src/curriculum/alignment/im/source/units.json";

const compiled = compileEdition(im, { skills, standards, families: templates });
const all = im.courses.flatMap((c) => c.nodes);
const lessons = all.filter((n) => n.kind === "lesson");
const unitIds = all.filter((n) => n.kind === "unit").map((u) => u.id);

test("IM first-edition public inventory retains the complete numbered sequence of each teacher index", () => {
  assert.equal(im.license, "CC-BY-4.0");
  assert.ok(
    im.attribution.includes("https://creativecommons.org/licenses/by/4.0/"),
  );
  assert.ok(im.attribution.includes("Open Up Resources"));
  assert.equal(im.courses.length, 15);
  assert.equal(lessons.length, 2123);
  assert.equal(unitIds.length, 124);
  assert.deepEqual(new Set(unitIds), new Set(Object.keys(indexes)));
  assert.equal(new Set(all.map((n) => n.source)).size, all.length);
  for (const c of im.courses) {
    const ls = c.nodes.filter((n) => n.kind === "lesson");
    assert.deepEqual(
      ls.map((n) => n.id),
      c.expectedLessons,
    );
    for (const n of c.nodes) {
      assert.equal(new URL(n.source).origin, "https://im.kendallhunt.com");
      assert.doesNotMatch(n.label, /\$|<[^>]*>/);
    }
    assert.ok(
      ls.some((n) => n.review === "reviewed"),
      c.id,
    );
  }
  const ids = new Set(lessons.map((n) => n.id));
  assert.ok(!ids.has("algebra-1-supports-u1-l6"));
  assert.ok(!ids.has("algebra-1-supports-u6-l13"));
  assert.ok(ids.has("algebra-1-supports-u1-l9"));
  assert.equal(
    lessons.find((n) => n.id === "algebra-1-supports-u6-l14")?.source,
    "https://im.kendallhunt.com/HS/teachers/4/6/14/preparation.html",
  );
});

test("IM practice suggestions only reference active lessons and checked task types, and unresolved rows keep the edition in preview", () => {
  assert.ok(compiled.summary.preview);
  assert.deepEqual(
    new Set(Object.keys(suggestions)),
    new Set(lessons.filter((n) => n.links.length).map((n) => n.id)),
  );
  assert.deepEqual(
    new Set(Object.keys(checked)),
    new Set(lessons.filter((n) => n.review === "reviewed").map((n) => n.id)),
  );
  const pending = new Set(compiled.pending);
  for (const n of lessons) {
    if (n.review === "reviewed") {
      assert.equal(n.reviewRef, n.source);
      assert.ok(
        n.links.every((l) => l.templateIds?.length && l.note?.trim()),
        n.id,
      );
      assert.ok(n.standards?.length);
    } else assert.ok(pending.has(n.id), n.id);
    assert.equal(n.review === "gap", !n.links.length, n.id);
    assert.equal(new Set(n.links.map((l) => l.skillId)).size, n.links.length);
  }
  assert.equal(compiled.goal("gk", "gk-u1-l1"), undefined);
  assert.equal(compiled.goal("g5", "g4-u1-l2"), undefined);
});

test("a change in the direction of fraction division changes the target task and the teaching note", () => {
  const sharing = compiled.inspect("g5-u3-l11")!.links[0];
  const grouping = compiled.inspect("g5-u3-l13")!.links[0];
  assert.deepEqual(sharing.templateIds, ["unit-fraction-share"]);
  assert.deepEqual(grouping.templateIds, ["whole-unit-groups"]);
  assert.notEqual(sharing.note, grouping.note);
  assert.deepEqual(compiled.inspect("g4-u1-l2")!.links[0].templateIds, [
    "list-all-pairs",
  ]);
  assert.deepEqual(compiled.inspect("g4-u1-l1")!.links[0].templateIds, [
    "multiples-select",
  ]);
});

test("numbered center days keep lesson IDs and reflect the center's stated math", () => {
  const centers = lessons.filter((n) => /· Center Day \d+/.test(n.label));
  assert.equal(centers.length, 46);
  const center = compiled.inspect("g1-u7-l17")!;
  assert.match(center.node.label, /Lesson 17 · Center Day 3/);
  assert.ok(
    center.links.some((l) => l.templateIds?.includes("flat-or-solid-name")),
  );
  assert.ok(!center.links.some((l) => l.skillId.startsWith("clock")));
  assert.equal(compiled.goal("g1", "g1-u5-l4"), undefined);
  assert.ok(compiled.goal("g1", "g1-u5-l8"));
  const graph = compiled.inspect("g2-u1-l8")!;
  assert.deepEqual(graph.links[0].templateIds, ["picture-graph-questions"]);
  assert.ok(!compiled.goal("algebra-1", "algebra-1-u7-l19"));
  assert.ok(compiled.goal("algebra-1", "algebra-1-u7-l16"));
});
