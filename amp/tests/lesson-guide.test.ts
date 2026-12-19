import assert from "node:assert/strict";
import test from "node:test";
import { templates } from "../src/math/engine";
import { focusFilter } from "../src/web/features/practice/curriculum-filter";
import {
  practiceFocus,
  practicePath,
} from "../src/web/features/spaces/identity";
import { hasPage, skillPath } from "../src/library/catalog";
import {
  books,
  lessonCount,
  lessonFor,
} from "../src/web/features/schools/lesson-practice";

test("all grade 4 and 5 lesson numbers reach live AMP activities", () => {
  const sizes = {
    4: [19, 5, 38, 16, 41, 16, 18],
    5: [16, 29, 16, 33, 21, 34],
  };
  const byId = new Map(templates.map((template) => [template.id, template]));
  const catalog = { templates, skills: [] };
  for (const grade of [4, 5] as const) {
    assert.deepEqual(books[grade].map(lessonCount), sizes[grade]);
    books[grade].forEach((book, i) => {
      const unit = i + 1;
      let previous = 0;
      for (const [
        end,
        target,
        review,
        question,
        explanation,
        step,
      ] of book.groups) {
        assert.ok(end > previous);
        assert.notEqual(target, review);
        assert.ok(question && explanation);
        for (let n = previous + 1; n <= end; n++) {
          const id = `${grade}-${unit}-${n}`;
          const guide = lessonFor(id);
          assert.ok(guide, id);
          assert.equal(guide.first, previous + 1);
          assert.equal(guide.last, end);
          assert.equal(guide.target.id, target);
          assert.equal(guide.review.id, review);
          assert.equal(guide.teachingStep, step);
          for (const { id, skill, title } of [guide.target, guide.review]) {
            const type = byId.get(id);
            const focus = practiceFocus(
              practicePath("student", { template: id }),
            );
            assert.deepEqual(focusFilter(focus, catalog), {
              template: id,
              skill,
            });
            assert.equal(type?.title, title);
            assert.equal(type?.skillId, skill);
            const href = skillPath(skill);
            assert.ok(hasPage(href), href);
          }
        }
        previous = end;
      }
      assert.equal(lessonFor(`${grade}-${unit}-${previous + 1}`), null);
    });
  }
});

test("a shared address never silently substitutes the default lesson", () => {
  for (const id of [
    "",
    "4-5-0",
    "4-5-42",
    "5-7-1",
    "6-1-2",
    "4-1-2a",
    "5-2-01",
  ]) {
    assert.equal(lessonFor(id), null);
  }
  assert.equal(lessonFor()?.target.id, "add-fractions");
  assert.equal(lessonFor("5-3-5")?.target.id, "unlike-fraction-difference");
  assert.equal(lessonFor("4-5-3")?.target.id, "unit-fraction-multiple-blanks");
});

test("a partial match carries the teacher step and the direct example stands alone", () => {
  assert.equal(lessonFor("5-3-3")?.teachingStep, undefined);
  assert.match(lessonFor("5-2-25")!.teachingStep!, /place the decimal/);
  assert.equal(
    lessonFor("5-2-25")?.teachingStep,
    lessonFor("5-2-27")?.teachingStep,
  );
});
