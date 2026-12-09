import assert from "node:assert/strict";
import test from "node:test";
import { checkTask } from "./standard-parts-helpers";
import {
  countRearranged,
  type CountModel,
} from "../src/math/count-rearranged-set";
import { random } from "../src/math/distribution-practice";
import { generateProblemFor, templates } from "../src/math/engine";
import { clientCanDraw } from "../src/math/contracts";
import { guessChanceOf } from "../src/math/guess-chance";

for (const task of ["rearranged-total", "recount-order"])
  test(`${task}: 240 independently counted seeds, distinct objects and answers`, () => {
    const cases = checkTask("count-objects", task);
    const counts = new Set(
      cases.map((p) =>
        Number(
          p.public.response.kind === "choice" &&
            p.public.response.options
              .find((o) => o.id === p.answer)!
              .label.split(" ")[0],
        ),
      ),
    );
    assert.ok(counts.has(3) && counts.has(20));
    for (const p of cases.slice(0, 20)) {
      const legacy = generateProblemFor(
        "count-objects",
        p.public.seed,
        ["scenes-v1"],
        undefined,
        [],
      );
      assert.equal(legacy.public.response.kind, "number");
    }
    assert.ok(
      clientCanDraw(
        templates.find((t) => t.id === "count-objects")!,
        { responseCapabilities: [], figureCapabilities: [] },
      ),
    );
    assert.equal(guessChanceOf("count-objects"), 1 / 4);
  });

test("count conservation acceptance arrangements", () => {
  for (const [n, shape, arrangement, task] of [
    [8, "dot", "rows", "rearranged-total"],
    [5, "square", "line-array", "rearranged-total"],
    [7, "dot", "scatter", "rearranged-total"],
    [12, "dot", "rows", "recount-order"],
  ] as const) {
    const p = countRearranged(random("fixture", String(n)), task, {
      n,
      shape,
      arrangement,
    } satisfies CountModel);
    assert.equal(p.response.kind, "choice");
    if (p.response.kind !== "choice") throw new Error();
    assert.equal(
      p.response.options.find((o) => o.id === p.answer)!.label,
      `${n} ${shape === "dot" ? "dots" : "squares"}`,
    );
  }
});
