import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { generateProblem, templates } from "../src/math/engine";
import type { GeneratedProblem } from "../src/math/contracts";
import type { PegBoardResponse } from "../src/math/peg-board";
import { PegBoardInput } from "../src/web/PegBoardInput";

const texts = (p: GeneratedProblem) => [
  p.public.prompt,
  p.hint,
  ...p.explanation,
  ...(p.public.response.kind === "choice"
    ? p.public.response.options.map((o) => o.label)
    : []),
  ...Object.values(p.choiceFeedback ?? {}),
];

test("one stick and one corner are counted in the singular", () => {
  let response: PegBoardResponse | undefined;
  for (const t of templates) {
    const p = generateProblem(t.id, "peg-0").public;
    if (p.response.kind === "peg-board") response = p.response;
    if (response) break;
  }
  assert.ok(response);
  const html = renderToStaticMarkup(
    createElement(PegBoardInput, {
      response: { ...response, given: [] },
      resetKey: 0,
      value: JSON.stringify({ sticks: [[0, 1]] }),
      onChange() {},
      locked: false,
      resolved: false,
    } as unknown as Parameters<typeof PegBoardInput>[0]),
  );
  assert.match(html, /<span>1 stick<\/span>/);
  assert.doesNotMatch(html, /\b1 (sticks|corners)\b/);
});

test("a balance choice names the object once, beside its own letter", () => {
  const p = generateProblem("compare-weights", "wording-0").public;
  assert.equal(p.response.kind, "choice");
  if (p.response.kind !== "choice") return;
  for (const o of p.response.options) assert.doesNotMatch(o.label, /^[AB] \(/);
});

const equations = [
  "substitute-linear-expression",
  "combine-like-coefficient",
  "grouped-linear-equation",
  "negative-coefficient-equation",
  "rational-coefficient-equation",
  "both-sides-linear-equation",
  "check-equation-candidate",
];
test("an equation never adds zero or divides by one", () => {
  const bad =
    /[−+] 0(?![\d./])|[Dd]ivide both sides[^.]* by 1\b(?!\/)|(?<![\d./])1\(x/;
  for (const id of equations)
    for (let i = 0; i < 300; i++)
      for (const text of texts(generateProblem(id, `wording-${i}`)))
        assert.doesNotMatch(text, bad, `${id} wording-${i}`);
});
test("a stored first version still says what it said", () => {
  let zero = 0;
  for (let i = 0; i < 300; i++) {
    const p = generateProblem(
      "negative-coefficient-equation",
      `wording-${i}`,
      1,
    );
    assert.equal(p.public.templateVersion, 1);
    if (/\+ 0 =/.test(p.public.prompt)) zero++;
  }
  assert.ok(zero > 0);
});
