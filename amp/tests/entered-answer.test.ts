import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as polish from "../src/math/polish";
import { MathText } from "../src/web/MathText";

/** "You entered" repeats the learner's own answer; "Answer" may be set in the
 * form the topic uses. */
test("what was typed is shown as typed", () => {
  for (const typed of ["4/100", "40/100", "0.40", "3/10", "1 3/4", "635"])
    assert.equal(polish.enteredAnswer(typed), typed);
});
test("the worked answer keeps its form", () => {
  assert.equal(polish.workedAnswer("4/100", "decimals"), "0.04");
  assert.equal(polish.workedAnswer("4/100", "fractions"), "4/100");
});
test("a typed fraction is set as a stacked fraction", () => {
  const html = (typed: string) =>
    renderToStaticMarkup(
      createElement(MathText, { text: polish.enteredAnswer(typed) }),
    );
  assert.match(html("4/100"), /mfrac/);
  assert.match(html("1 3/4"), /mfrac/);
});
