import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
import { saxon } from "../src/curriculum/alignment/saxon/index";
import { books } from "../src/curriculum/alignment/saxon/books";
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
  // An unreviewed source outside the suggested set stays out of production
  // even by name.
  process.env.AMP_CURRICULUM_EDITIONS = "saxon-math";
  assert.equal((await curriculumCatalog()).size, 0);
  delete process.env.AMP_CURRICULUM_EDITIONS;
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
test("Saxon lists each book's numbered lessons in tens from a public list, and its README states the same coverage", () => {
  const edition = saxon(math);
  const compiled = compileEdition(edition, math);
  assert.equal(compiled.summary.preview, true);
  assert.equal(edition.inventoryVerified, false);
  assert.match(edition.attribution, /not affiliated with or endorsed by/);
  assert.deepEqual(
    edition.courses.map((c) => [c.id, c.expectedLessons.length]),
    [
      ["math-k-1e", 108],
      ["math-1-1e", 117],
      ["math-2-1e", 132],
      ["math-3-1e", 140],
      ["math-54-3e", 132],
      ["math-65-3e", 132],
      ["math-76-4e", 132],
      ["math-87-3e", 132],
      ["algebra-half-3e", 123],
      ["algebra-1-3e", 120],
      ["algebra-2-3e", 129],
      ["advanced-math-2e", 125],
      ["intermediate-3", 121],
      ["intermediate-4", 132],
      ["intermediate-5", 132],
      ["course-1", 132],
      ["course-2", 132],
      ["course-3", 132],
      ["algebra-1-4e", 132],
      ["geometry-1e", 132],
      ["algebra-2-4e", 131],
    ],
  );
  const readme = readFileSync(
    new URL("../src/curriculum/alignment/saxon/README.md", import.meta.url),
    "utf8",
  );
  for (const c of edition.courses) {
    const [book, targets] = books[c.id]!;
    // A lesson the book titles only "Assessment" keeps its place and gets no
    // practice. It is not counted as listed.
    const tests = c.nodes.filter(
      (n) => n.kind === "lesson" && !n.instructional,
    );
    assert.equal(tests.length, book.assessments?.length ?? 0, c.id);
    for (const n of tests) {
      assert.match(n.label, /^Lesson \d+ · (Re)?assessment$/i, n.id);
      assert.equal(n.review, "non-instructional");
      assert.equal(n.links.length, 0);
    }
    const leaves = c.nodes.filter(
      (n) => n.kind === "lesson" && n.instructional,
    );
    // Every number the source states has a title read from a public list.
    assert.deepEqual(
      leaves.map((n) => n.id),
      c.expectedLessons,
    );
    assert.equal(new URL(book.source).protocol, "https:");
    const listed = new Set(c.expectedLessons);
    for (const key of Object.keys(targets))
      assert.ok(listed.has(c.id + "-" + key), c.id + " " + key);
    const count = { candidate: 0, range: 0, gap: 0 };
    for (const n of leaves) {
      assert.ok(n.review in count, n.id);
      count[n.review as keyof typeof count]++;
      assert.equal(n.review === "gap", !n.links.length, n.id);
      assert.equal(
        new Set(n.links.map((l) => l.skillId)).size,
        n.links.length,
        n.id,
      );
      assert.ok(
        n.links.every((l) => l.role === "target" && l.coverage === "partial"),
        n.id,
      );
      assert.doesNotMatch(n.label, /\$|<[^>]*>/);
      assert.ok(compiled.pending.includes(n.id), n.id);
      // Each gap is listed beside the task that would close it.
      if (n.review === "gap")
        assert.ok(
          readme.includes(`| ${book.label} | ${n.label.split(" · ")[0]} |`),
          n.id,
        );
    }
    assert.ok(
      readme.includes(
        `| ${book.label} | ${leaves.length} | ${count.candidate} | ${count.range} | ${count.gap} |`,
      ),
      `${c.id}: ${leaves.length} listed, ${count.candidate} candidates, ${count.range} range, ${count.gap} gaps`,
    );
  }
  // Lesson 47 of Math 7/6 sits in the fifth ten. Prev and Next cross from an
  // investigation to the first lesson of the next ten.
  const course = compiled.courses.get("math-76-4e")!;
  const at = (id: string) => course.nodes.find((n) => n.id === id)!;
  assert.equal(at("math-76-4e-s5").label, "Lessons 41–50");
  assert.equal(at("math-76-4e-l47").parentId, "math-76-4e-s5");
  assert.equal(at("math-76-4e-l47").order, 7);
  assert.match(at("math-76-4e-l47").label, /^Lesson 47 · /);
  assert.equal(at("math-76-4e-i5").order, 11);
  assert.match(at("math-76-4e-i5").label, /^Investigation 5 · /);
  assert.equal(at("math-76-4e-l51").order, 1);
  // Algebra 1/2 has 123 lessons and no investigations.
  const half = compiled.courses.get("algebra-half-3e")!;
  assert.equal(half.nodes.at(-1)!.id, "algebra-half-3e-l123");
  assert.equal(
    half.nodes.find((n) => n.id === "algebra-half-3e-s13")!.label,
    "Lessons 121–123",
  );
  assert.ok(!half.nodes.some((n) => /-i\d+$/.test(n.id)));
  // Algebra 2, 4th edition, lists 119 lessons: its last section is short and
  // still ends with an investigation.
  const second = compiled.courses.get("algebra-2-4e")!;
  assert.equal(
    second.nodes.find((n) => n.id === "algebra-2-4e-s12")!.label,
    "Lessons 111–119",
  );
  assert.equal(second.nodes.at(-1)!.id, "algebra-2-4e-i12");
  assert.equal(second.nodes.at(-1)!.order, 10);
  // Math 1 gives every tenth lesson to an assessment: in the tree and, like
  // a gap, not selectable.
  const first = compiled.courses.get("math-1-1e")!;
  const tenth = first.nodes.find((n) => n.id === "math-1-1e-l10")!;
  assert.equal(tenth.label, "Lesson 10 · Assessment");
  assert.equal(tenth.selectable, false);
  assert.equal(compiled.goal("math-1-1e", tenth.id), undefined);
  // A title that does not settle a match borrows the lesson before it. A
  // lesson with no suitable practice cannot be chosen.
  const all = edition.courses.flatMap((c) => c.nodes);
  const range = all.find((n) => n.review === "range");
  if (range) {
    const c = edition.courses.find((c) => c.nodes.includes(range))!;
    const earlier = c.nodes
      .slice(0, c.nodes.indexOf(range))
      .filter((n) => n.review === "candidate" && /-l\d+$/.test(n.id))
      .at(-1)!;
    assert.equal(range.links[0]!.skillId, earlier.links[0]!.skillId);
    assert.ok(compiled.goal(c.id, range.id));
  }
  const gap = all.find((n) => n.review === "gap")!;
  const owner = edition.courses.find((c) => c.nodes.includes(gap))!;
  assert.equal(compiled.goal(owner.id, gap.id), undefined);
});
