import assert from "node:assert/strict";
import test from "node:test";
import { skills, standards } from "../src/curriculum/catalog";
import { templates } from "../src/math/engine";
import { compileEdition } from "../src/curriculum/alignment/compiler";
import {
  alignmentEnabled,
  curriculumCatalog,
  previewEnabled,
  editionSources,
} from "../src/curriculum/alignment/catalog";
import {
  originalEdition,
  squaredEdition,
} from "../src/curriculum/alignment/eureka";
import type {
  MappedNode,
  MappedEdition,
} from "../src/curriculum/alignment/contracts";

const math = { skills, standards, families: templates };
const full = squaredEdition(math);
const grade = full.courses.find((c) => c.id === "g4")!;
const sample = grade.nodes.find((n) => n.id === "4-4-3")!;
const reviewed: MappedNode = {
  ...sample,
  review: "reviewed",
  reviewRef: sample.source,
};
const parents = grade.nodes.filter((n) => n.id === "4-4" || n.id === "4-4-A");
function subset(lesson = reviewed): MappedEdition {
  return {
    ...full,
    inventoryVerified: true,
    expectedCourses: ["g4"],
    courses: [
      { ...grade, expectedLessons: [lesson.id], nodes: [...parents, lesson] },
    ],
  };
}
test("a topic and module inherit a scoped target without expanding it to every sibling", () => {
  const compiled = compileEdition(subset(), math);
  assert.equal(compiled.summary.preview, false);
  for (const n of ["4-4", "4-4-A", "4-4-3"]) {
    const link = compiled.inspect(n)?.links.find((l) => l.role === "target");
    assert(link);
    assert.deepEqual(link.templateIds, ["fraction-decompositions-select"]);
    assert(compiled.byFamily.get(link.templateIds![0]!)?.has(n));
    assert(compiled.bySkill.get(link.skillId)?.has(n));
    const goal = compiled.goal("g4", n)!;
    assert.equal(goal, compiled.goal("g4", n));
    assert(
      goal.links.some((l) => l.distance === 0 && l.role === "prerequisite"),
    );
    assert(goal.links.some((l) => l.distance > 0 && l.role === "prerequisite"));
    assert(goal.links.some((l) => l.role === "extension"));
    assert(
      compiled
        .inspect(n)
        ?.standards.some((s) => s.framework === "CCSS" && s.version === "2010"),
    );
  }
  assert.equal(compiled.goal("g5", "4-4-3"), undefined);
  assert.equal(compiled.goal("g4", "missing"), undefined);
  const changed = compileEdition(
    subset({ ...reviewed, label: "Different" }),
    math,
  );
  assert.notEqual(compiled.summary.revision, changed.summary.revision);
  assert.notEqual(
    compiled.focusRevision(reviewed.id),
    changed.focusRevision(reviewed.id),
  );
  const more = compileEdition(subset(), {
    ...math,
    families: [
      ...templates,
      { id: "extra", skillId: "count-to-20", title: "Extra" },
    ],
  });
  assert.notEqual(more.summary.revision, compiled.summary.revision);
  assert.equal(
    more.focusRevision(reviewed.id),
    compiled.focusRevision(reviewed.id),
  );
});
test("a missing course, missing lesson, open review or absent inventory keeps the preview label", () => {
  const e = subset();
  const gap = { ...reviewed, review: "gap" as const, links: [] };
  for (const value of [
    { ...e, inventoryVerified: false },
    { ...e, expectedCourses: ["g4", "g5"] },
    {
      ...e,
      courses: [
        { ...e.courses[0]!, expectedLessons: [reviewed.id, "missing"] },
      ],
    },
    subset({ ...reviewed, reviewRef: "" }),
    subset({ ...reviewed, review: "candidate" }),
    subset(gap),
  ])
    assert.equal(compileEdition(value, math).summary.preview, true);
  assert.equal(compileEdition(subset(gap), math).goal("g4", "4-4"), undefined);
});
test("reject ambiguous hierarchy, missing explanations, wrong family, skill and facet", () => {
  const link = reviewed.links[0]!;
  for (const invalid of [
    { ...link, skillId: "bad-skill" },
    { ...link, templateIds: [] },
    { ...link, templateIds: ["equal-tray-total"] },
    { ...link, templateIds: [...link.templateIds!, ...link.templateIds!] },
    { ...link, facetId: "bad-facet" },
    { ...link, note: "" },
  ])
    assert.throws(
      () => compileEdition(subset({ ...reviewed, links: [invalid] }), math),
      /Curriculum alignment/,
    );
  for (const value of [
    { ...reviewed, parentId: reviewed.id },
    { ...reviewed, parentId: "missing" },
    { ...reviewed, id: "4-4-A" },
    { ...reviewed, instructional: false },
  ])
    assert.throws(
      () => compileEdition(subset(value), math),
      /Curriculum alignment/,
    );
});
test("every selectable node in every edition resolves to real AMP work in its own course", async () => {
  for (const { edition, compile } of await editionSources()) {
    const result = compile();
    assert.equal(
      result.summary.preview,
      edition.id !== "amp-upper-math",
      edition.id,
    );
    for (const [course, { nodes }] of result.courses) {
      for (const n of nodes) {
        const plan = result.goal(course, n.id);
        assert.equal(!!plan, n.selectable, n.id);
        if (!plan) continue;
        assert(plan.links.some((l) => l.distance === 0 && l.role === "target"));
        const preview = result.inspect(n.id)!;
        assert(preview.links.every((link) => link.examples.length > 0));
        assert(
          preview.standards.every((s) =>
            result.byStandard
              .get([s.framework, s.version, s.id].join("/"))
              ?.has(n.id),
          ),
        );
      }
    }
  }
  const original = originalEdition(math);
  assert.equal(original.courses.length, 13);
  assert.equal(original.courses.flatMap((c) => c.expectedLessons).length, 1766);
  assert.equal(full.courses.length, 9);
  assert.deepEqual(
    full.courses.map((c) => c.expectedLessons.length),
    [23, 25, 139, 145, 142, 135, 132, 131, 129],
  );
  const originalMatch = compileEdition(original, math).inspect("4-4-3")!;
  assert.notDeepEqual(originalMatch.links, sample.links);
});
test("numbered Math² lessons keep their sources and observed matches outrank ranges", () => {
  const compiled = compileEdition(full, math);
  for (const grade of ["g4", "g5"]) {
    const lessons = compiled.courses
      .get(grade)!
      .nodes.filter((n) => n.kind === "lesson");
    assert(lessons.every((n) => n.selectable));
  }
  const course = full.courses.find((c) => c.id === "g5")!;
  const indexed = new Map(course.nodes.map((n) => [n.id, n]));
  const range = indexed.get("5-4-17")!;
  assert.equal(range.parentId, "5-4");
  assert.equal(range.review, "range");
  assert.equal(range.links[0].skillId, "decimal-arithmetic");
  assert.match(range.source, /2027.*KY_G5/);
  assert.equal(compiled.courses.get("g5")!.lessonNumbering, "module");
  assert(
    compiled.goal("g5", range.id)?.links.some((l) => l.role === "prerequisite"),
  );
  assert(compiled.pending.includes(range.id));
  const observed = indexed.get("5-4-18")!;
  assert.equal(observed.parentId, "5-4-C");
  assert.match(observed.source, /edreports/);
  assert.deepEqual(observed.links[0].templateIds, ["decimal-area-model"]);
  assert.equal(indexed.get("5-2-3")?.review, "candidate");
  assert.equal(indexed.get("5-2-3")?.parentId, "5-2-A");
  assert.equal(indexed.get("5-2-3")?.links[0].skillId, "fraction-as-division");
  assert.equal(compiled.goal("g3", "3-2-2"), undefined);
  assert.equal(compiled.goal("g7", "7-3-11"), undefined);
  assert(!indexed.has("5-2-15"));
  assert(indexed.has("5-2-16"));
  assert(!indexed.has("5-6-10"));
  assert(!indexed.has("5-6-19"));
  assert(!indexed.has("5-4-31"));
});
test("production offers explicit suggestions in catalog order without certifying incomplete mappings", async (t) => {
  const previous = { ...process.env };
  t.after(() => {
    process.env = previous;
  });
  process.env.NODE_ENV = "production";
  delete process.env.AMP_CURRICULUM_EDITIONS;
  delete process.env.AMP_CURRICULUM_PREVIEW;
  const ids = [
    "eureka-original-2015",
    "eureka-squared-2027",
    "im-k12-2021",
    "amp-upper-math",
  ];
  assert.equal(alignmentEnabled(), true);
  const all = await curriculumCatalog();
  assert.deepEqual([...all.keys()], ids);
  for (const edition of all.values()) {
    const original = edition.summary.id === "amp-upper-math";
    assert.equal(edition.summary.preview, !original);
    assert.equal(edition.pending.length > 0, !original);
  }
  process.env.AMP_CURRICULUM_PREVIEW = "1";
  process.env.AMP_AUTH_MODE = "development";
  assert.equal(previewEnabled(), false);
  process.env.AMP_CURRICULUM_EDITIONS = [
    ids[2],
    "unknown",
    " " + ids[0],
    ids[2],
  ].join(",");
  assert.deepEqual([...(await curriculumCatalog()).keys()], [ids[0], ids[2]]);
  for (const rollback of ["", "   ", "off", "unknown", "__proto__,toString"]) {
    process.env.AMP_CURRICULUM_EDITIONS = rollback;
    assert.equal(alignmentEnabled(), false);
    assert.equal((await curriculumCatalog()).size, 0);
  }
  process.env.NODE_ENV = "development";
  process.env.AMP_AUTH_MODE = "accounts";
  assert.equal(previewEnabled(), false);
  process.env.AMP_AUTH_MODE = "development";
  assert.equal(previewEnabled(), true);
  assert.equal((await curriculumCatalog()).size, 0);
  delete process.env.AMP_CURRICULUM_EDITIONS;
  assert.deepEqual(
    [...(await curriculumCatalog()).keys()],
    (await editionSources()).map(({ edition }) => edition.id),
  );
});
