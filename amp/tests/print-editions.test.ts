import assert from "node:assert/strict";
import test from "node:test";
import { installmentLoans } from "../books/installment-loans/book.js";
import { balanceAndChange } from "../books/balance-and-change/book.js";
import { numberBuilders } from "../books/number-builders/book.js";
import { renderPublication } from "../src/publishing/book.js";
import { parsePublishingArgs } from "../src/publishing/options.js";

test("print pairs keep tasks aligned and keys out of the learner copy", () => {
  for (const source of [installmentLoans, balanceAndChange, numberBuilders]) {
    const student = renderPublication(source, "student");
    const teacher = renderPublication(source, "teacher");
    assert.deepEqual(
      teacher.pages.slice(0, student.pages.length),
      student.pages,
    );
    assert.ok(teacher.pages.length > student.pages.length);
    assert.doesNotMatch(
      student.html,
      /id="solution-|href="#solution-|class="solution"|Teacher guide/,
    );
    const tasks = student.pages
      .flatMap((page) => page.blocks)
      .filter((block) => block.kind === "task");
    assert.ok(tasks.length);
    for (const [index, task] of tasks.entries()) {
      assert.ok(
        student.html.includes(
          'id="' +
            task.id +
            '"><div class="task-header"><span class="task-label">Try ' +
            (index + 1) +
            "</span>",
        ),
      );
      assert.ok(
        teacher.html.includes(
          'href="#solution-' + task.id + '">Try ' + (index + 1) + "</a>",
        ),
      );
      assert.ok(
        teacher.html.includes(
          'href="#' + task.id + '">Task ' + (index + 1) + "</a>",
        ),
      );
    }
  }
});
test("student rendering validates solutions before filtering", () => {
  assert.throws(
    () =>
      renderPublication(
        { ...installmentLoans, pages: installmentLoans.pages.slice(0, -1) },
        "student",
      ),
    /Missing solution/,
  );
  assert.throws(
    () =>
      renderPublication(
        {
          ...installmentLoans,
          pages: installmentLoans.pages.map((page) =>
            page.kind === "solutions" ? { ...page, kind: "lesson" } : page,
          ),
        },
        "student",
      ),
    /separate pages/,
  );
});
test("default destinations keep student and teacher HTML separate", () => {
  for (const edition of ["student", "teacher"]) {
    const options = parsePublishingArgs([
      "--edition",
      edition,
      "--book",
      installmentLoans.id,
    ]);
    assert.equal(
      options.outputDirectory,
      "artifacts/books/installment-loans/" + edition,
    );
  }
  assert.throws(() => parsePublishingArgs(["--edition", "other"]));
  assert.throws(() =>
    parsePublishingArgs(["--edition", "student", "--edition", "teacher"]),
  );
});
