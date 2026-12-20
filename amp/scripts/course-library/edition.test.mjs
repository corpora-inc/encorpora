import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { esc, profiles, render, validate } from "./edition.mjs";
import { study } from "./study.mjs";
import { audit } from "./catalog.mjs";
import { library } from "./library.mjs";
import { bank } from "./bank.mjs";

const load = (slug) =>
  JSON.parse(
    readFileSync(
      new URL("../../books/course-library/" + slug + ".json", import.meta.url),
      "utf8",
    ),
  );
const books = Object.fromEntries(
  Object.keys(profiles).map((slug) => [slug, load(slug)]),
);
for (const [slug, book] of Object.entries(books)) {
  const figures = load(slug + "-figures");
  test(
    slug + " has a matching figure and worked solutions for every lesson",
    () => {
      validate(book, figures);
      assert.equal(
        book.semesters.flatMap((s) => s.units).length,
        profiles[slug][2].length,
      );
      const student = render(slug, book, figures),
        teacher = render(slug, book, figures, true);
      const builder = bank(slug, book);
      for (const u of book.semesters.flatMap((s) => s.units)) {
        for (const l of u.lessons) {
          assert.ok(student.includes(esc(figures[l.title].alt)));
          assert.ok(teacher.includes(esc(l.teach)));
          for (const [q, , r] of l.tasks) {
            assert.ok(student.includes(esc(q)));
            assert.ok(teacher.includes(esc(r)));
          }
        }
        for (const [q, , r] of u.assessment) {
          assert.ok(student.includes(esc(q)));
          assert.ok(builder.includes(esc(q)));
          assert.ok(teacher.includes(esc(r)));
        }
        assert.ok(teacher.includes(esc(u.project[1])));
      }
    },
  );
  test(
    slug +
      " keeps assessment solutions and teacher notes out of student material",
    () => {
      const copy = structuredClone(book);
      const u = copy.semesters[0].units[0];
      u.lessons[0].teach =
        u.assessment[0][1] =
        u.assessment[0][2] =
        u.project[1] =
          "TEACHER_SECRET";
      u.lessons[0].tasks[0][1] = u.lessons[0].tasks[0][2] = "PRACTICE_SOLUTION";
      const learner = render(slug, copy, figures);
      assert.doesNotMatch(learner, /TEACHER_SECRET|PRACTICE_SOLUTION/);
      const practice = study(slug, copy, figures);
      assert.doesNotMatch(practice, /TEACHER_SECRET/);
      assert.match(practice, /PRACTICE_SOLUTION/);
      assert.match(render(slug, copy, figures, true), /TEACHER_SECRET/);
    },
  );
}
test("incomplete figures, unsafe markup and incomplete keys fail the build", () => {
  const b = structuredClone(books.quantitative);
  const figures = load("quantitative-figures"),
    u = b.semesters[0].units[0];
  const k = u.lessons[0].title;
  assert.throws(() => validate(b, {}), /Missing figure/);
  assert.throws(
    () =>
      validate(b, {
        ...figures,
        [k]: { ...figures[k], svg: '<svg onload="bad()"></svg>' },
      }),
    /Bad illustration/,
  );
  u.assessment[0][1] = "";
  assert.throws(() => validate(b, figures), /Incomplete item/);
});
test("student catalog only links to student editions", () => {
  const html = library(books, [], true);
  const links = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(links.length, Object.keys(books).length * 2);
  for (const href of links) assert.match(href, /-student\.(pdf|html)$/);
});
test("video evidence distinguishes a related skill from verified alignment", () => {
  const rows = audit().slice(1);
  for (const group of ["skill", "standard", "problem type"]) {
    const groupRows = rows.filter(([level]) => level === group);
    assert.ok(groupRows.length > 0);
    for (const [level, , title, method, links] of groupRows) {
      assert.ok(title);
      assert.equal(method === "missing", !links);
      if (level === "standard" && links) assert.match(method, /candidate/);
    }
  }
});

test("each lesson and assessment has working links to matching student and key pages", () => {
  for (const [slug, book] of Object.entries(books)) {
    const refs = [];
    const html = render(slug, book, load(slug + "-figures"), true, refs);
    const ids = new Set(
      [...html.matchAll(/<section class="[^"]*" id="([^"]+)"/g)].map(
        (m) => m[1],
      ),
    );
    for (const [, href] of html.matchAll(/href="#([^"]+)"/g))
      assert.ok(ids.has(href), href);
    assert.equal(
      refs.length,
      book.semesters
        .flatMap((s) => s.units)
        .reduce((n, u) => n + 1 + u.lessons.length, 0),
    );
    for (const [, , kind, , , student, practice, key, testPath] of refs) {
      assert.ok(html.includes('href="#p' + key + '"'));
      assert.ok(html.includes('href="#p' + student + '"'));
      if (kind === "Lesson") assert.equal(practice, student + 1);
      else assert.ok(testPath.endsWith(".xml"));
    }
  }
});
