import assert from "node:assert/strict";
import test from "node:test";
import { checkTask } from "./standard-parts-helpers";
import { describeMeasurement } from "../src/math/describe-data-measurement";
import { random } from "../src/math/distribution-practice";
import { clientCanDraw } from "../src/math/contracts";
import { generateProblemFor, templates } from "../src/math/engine";
import { skills } from "../src/curriculum/catalog";
import { standardPracticeFacetMappings } from "../src/content/standard-practice";

test("measurement-description: 240 independent plans, ranges, grading and old-client fallback", () => {
  const cases = checkTask(
    "statistical-question-distribution-answer",
    "measurement-description",
  );
  const contexts = new Set<string>();
  for (const p of cases) {
    if (p.public.response.kind !== "choice") throw new Error();
    contexts.add(
      p.public.response.options
        .find((o) => o.id === p.answer)!
        .label.split(";")[0]!,
    );
    const legacy = generateProblemFor(
      p.public.templateId,
      p.public.seed,
      ["scenes-v1"],
      undefined,
      ["multi-part-choice-v1"],
    );
    assert.equal(legacy.public.response.kind, "multi-part-choice");
  }
  assert.equal(contexts.size, 4);
  assert.ok(
    clientCanDraw(
      templates.find(
        (t) => t.id === "statistical-question-distribution-answer",
      )!,
      {
        responseCapabilities: ["multi-part-choice-v1"],
        figureCapabilities: ["scenes-v1"],
      },
    ),
  );
  const skill = skills.find((s) => s.id === "describe-distributions")!;
  assert.ok(skill.alignments.some((a) => a.standardId === "6.SP.A.2"));
  assert.ok(
    skill.alignments.some(
      (a) =>
        a.standardId === "6.SP.B.5" &&
        /attribute.*procedure.*units/.test(a.facet),
    ),
  );
  assert.ok(
    standardPracticeFacetMappings.some(
      (m) =>
        m.templateId === "statistical-question-distribution-answer" &&
        m.facetId === "describe-distributions.6.SP.B.5" &&
        m.extent === "partial",
    ),
  );
});

test("measurement acceptance datasets identify elapsed time, referenced height and packed mass", () => {
  for (const fixture of [
    { context: "wait", values: [2, 3, 3, 5, 7, 8], expected: "Waiting time" },
    {
      context: "height",
      values: [12, 14, 14, 15, 17, 18],
      expected: "Plant height",
    },
    {
      context: "mass",
      values: [2.1, 2.4, 2.4, 3, 3.2, 3.5],
      expected: "Bag mass",
    },
  ] as const) {
    const p = describeMeasurement(
      random("fixture", fixture.context),
      "measurement-description",
      { context: fixture.context, values: [...fixture.values] },
    );
    if (p.response.kind !== "choice") throw new Error();
    assert.ok(
      p.response.options
        .find((o) => o.id === p.answer)!
        .label.startsWith(fixture.expected + ";"),
    );
  }
});
