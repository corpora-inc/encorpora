import assert from "node:assert/strict";
import test from "node:test";
import { lessons } from "../src/content/lessons.js";
import { radicalWorksheet } from "../src/content/radical-worksheets.js";
import { generateProblem, templates } from "../src/math/engine.js";

/* A workbook's results replay each problem from its seed and the version
   stamped on it. A sheet stamped with an older version than it was drawn at
   would replay as that older version's draw: a two-term denominator would
   come back as a single root. */
for (const templateId of [
  "simplify-square-root",
  "combine-square-roots",
  "multiply-square-roots",
  "rationalize-radical-denominator",
]) {
  test(`${templateId} worksheets replay from the seed and version they print`, () => {
    const lesson = lessons.find((row) => row.templateIds.includes(templateId));
    assert.ok(lesson);
    const current = templates.find((t) => t.id === templateId)!.version;
    for (const edition of ["1", "7", "16"]) {
      const problems = radicalWorksheet(templateId, lesson.id, edition);
      assert.equal(problems.length, 12);
      for (const problem of problems) {
        assert.equal(problem.public.templateVersion, current);
        assert.deepEqual(
          problem,
          generateProblem(
            templateId,
            problem.public.seed,
            problem.public.templateVersion,
          ),
          `Printed seed ${problem.public.seed} must replay as printed`,
        );
      }
    }
  });
}

test("a radical sheet of the current version includes a two-term denominator", () => {
  const problems = radicalWorksheet(
    "rationalize-radical-denominator",
    lessons.find((row) =>
      row.templateIds.includes("rationalize-radical-denominator"),
    )!.id,
    "1",
  );
  assert.ok(problems.some((p) => p.variant?.id === "binomial-denominator"));
});
