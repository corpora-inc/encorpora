import assert from "node:assert/strict";
import test from "node:test";
import { generateProblem } from "../src/math/engine";
import { stepsAfter } from "../src/math/worked-steps";

test("steps after a wrong answer: its own reason first, and nothing twice", () => {
  assert.deepEqual(stepsAfter("Not that.", ["One.", "Two."]), [
    "Not that.",
    "One.",
    "Two.",
  ]);
  // The whole working as the feedback: the working, once.
  assert.deepEqual(stepsAfter("One. Two.", ["One.", "Two."]), ["One.", "Two."]);
  // One of the steps as the feedback: first, and not again.
  assert.deepEqual(stepsAfter("Two.", ["One.", "Two."]), ["Two.", "One."]);
});

test("teen numbers: every wrong choice says what is wrong with it, and no line says another again", () => {
  let choices = 0;
  for (let i = 0; i < 200; i++) {
    const p = generateProblem("teen-frame-compose", `teen-${i}`);
    assert.equal(new Set(p.explanation).size, p.explanation.length);
    if (p.public.response.kind !== "choice") continue;
    choices++;
    const wrong = p.public.response.options.filter((o) => o.id !== p.answer);
    for (const { id } of wrong) {
      const feedback = p.choiceFeedback![id]!;
      assert.ok(feedback, `${p.public.prompt} ${id}`);
      assert.deepEqual(stepsAfter(feedback, p.explanation), [
        feedback,
        ...p.explanation,
      ]);
    }
    assert.equal(
      new Set(wrong.map(({ id }) => p.choiceFeedback![id])).size,
      wrong.length,
    );
  }
  assert.ok(choices > 20);
});
