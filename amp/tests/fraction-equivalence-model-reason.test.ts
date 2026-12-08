import assert from "node:assert/strict";
import test from "node:test";
import { checkTask } from "./standard-parts-helpers";
import {
  fractionModelReason,
  equivalencePairs,
} from "../src/math/fraction-equivalence-model-reason";
import { random } from "../src/math/distribution-practice";
import { layoutScene } from "../src/math/scene";
import { generatedProblemSchema, clientCanDraw } from "../src/math/contracts";
import { generateProblemFor, templates } from "../src/math/engine";

for (const task of ["strip-equality-reason", "line-equality-reason"])
  test(`${task}: 240 independently checked models and reasons, all pairs and both orders`, () => {
    const cases = checkTask("fraction-equivalence-choice", task);
    const names = new Set(cases.map((p) => p.public.prompt));
    assert.equal(names.size, equivalencePairs.length * 2);
    for (const p of cases) {
      generatedProblemSchema.parse(p);
      const fallback = generateProblemFor(
        p.public.templateId,
        p.public.seed,
        [],
        undefined,
        ["single-choice-v1"],
      );
      assert.equal(fallback.public.figure?.kind, "fraction-strips");
      assert.equal(fallback.variant?.axes?.task, undefined);
    }
    assert.ok(
      clientCanDraw(
        templates.find((t) => t.id === "fraction-equivalence-choice")!,
        { responseCapabilities: ["single-choice-v1"], figureCapabilities: [] },
      ),
    );
  });

test("equivalence acceptance models and grouped smaller pieces", () => {
  for (const [task, n, d, k, reverse] of [
    ["strip-equality-reason", 1, 2, 2, false],
    ["line-equality-reason", 2, 3, 2, false],
    ["strip-equality-reason", 3, 4, 2, true],
  ] as const) {
    const p = fractionModelReason(random("fixture", task), task, {
      n,
      d,
      k,
      reverse,
    });
    assert.equal(p.response.kind, "choice");
    if (p.response.kind !== "choice") throw new Error();
    assert.match(
      p.response.options.find((o) => o.id === p.answer)!.label,
      /lengths match|equal lengths/,
    );
    const bracket = p.walkthrough.elements.at(-1)!;
    assert.equal(bracket.type, "brace");
    if (bracket.type !== "brace") throw new Error();
    assert.equal(
      Math.abs(bracket.to[0] - bracket.from[0]),
      (task === "line-equality-reason" ? 8 : 10) / d,
    );
  }
});

test("the grouping label stays outside both fraction bars in either order", () => {
  for (const [n, d, k] of equivalencePairs)
    for (const reverse of [false, true]) {
      const p = fractionModelReason(
        random("layout", `${n}/${d}`),
        "strip-equality-reason",
        { n, d, k, reverse },
      );
      const layout = layoutScene({ ...p.walkthrough, width: 264 });
      const label = layout.items.find(
        (i) => i.k === "text" && i.id.startsWith("grouping"),
      );
      assert.ok(label && label.k === "text");
      for (const bar of layout.items.filter((i) => i.k === "rect")) {
        if (bar.k !== "rect") throw new Error();
        assert.ok(
          label.box.y1 <= bar.y || label.box.y0 >= bar.y + bar.h,
          `grouping label intersects a bar: ${n}/${d}, reverse=${reverse}`,
        );
      }
    }
});
