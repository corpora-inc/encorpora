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
  studentBook,
} from "../src/web/features/schools/eureka-math";

test("original Eureka Math workbook lesson numbers reach live AMP activities", () => {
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
      assert.equal(book.pages.length, lessonCount(book));
      assert.ok(
        book.pages.every(
          (page, i) => page > 1 && (!i || page >= book.pages[i - 1]),
        ),
      );
      assert.ok(
        studentBook(grade, unit, 1).endsWith(
          `/EM_G${grade}_M${unit}_StudentWorkbook.pdf#page=${book.pages[0]}`,
        ),
      );
      let previous = 0;
      for (const [end, target, review, question, explanation] of book.groups) {
        assert.ok(end > previous);
        assert.notEqual(target, review);
        assert.ok(question && explanation);
        for (let n = previous + 1; n <= end; n++) {
          const id = `${grade}-${unit}-${n}`;
          const guide = lessonFor(id);
          assert.ok(guide, id);
          assert.equal(guide.first, previous + 1);
          assert.ok(
            studentBook(grade, unit, n).endsWith(`#page=${book.pages[n - 1]}`),
          );
          assert.equal(guide.last, end);
          assert.equal(guide.target.id, target);
          assert.equal(guide.review.id, review);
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
