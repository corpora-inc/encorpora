import assert from "node:assert/strict";
import test from "node:test";
import { problemLesson } from "../src/content/problem-lessons";
import { clauseExtensions } from "../src/math/clause-extensions";
import { generateProblem, templates } from "../src/math/engine";
import type { GeneratedProblem } from "../src/math/contracts";

const lessonFor = (p: GeneratedProblem) =>
  problemLesson(
    p.public.templateId,
    p.public.seed,
    p.public.prompt,
    p.public.response,
    p,
  ).example.prompt;

/** A form of the type that its wording alone gives away. */
const forms: Readonly<Record<string, RegExp>> = {
  "sinusoid-parameters": /^Which graph shows/,
  "piecewise-reading": /^Which graph shows/,
  "graph-sqrt-points": /\\sqrt\[3\]/,
  "event-set-count": /This Venn diagram sorts/,
  "rationalize-radical-denominator": /\\frac\{\d+\}\{\d+ [+-] \\sqrt/,
  "quadratic-vertex": /x\^2/,
};

for (const [id, form] of Object.entries(forms))
  test(`${id}: the lesson works the learner's form`, () => {
    const seen = new Set<boolean>();
    for (let i = 0; i < 60; i++) {
      const p = generateProblem(id, `surface-${i}`);
      const mine = form.test(p.public.prompt);
      seen.add(mine);
      assert.equal(form.test(lessonFor(p)), mine, `${i}: ${p.public.prompt}`);
    }
    assert.equal(seen.size, 2);
  });

test("no added task is the example of a type's own exercise", () => {
  const added: string[] = [];
  for (const id of Object.keys(clauseExtensions)) {
    const type = templates.find((t) => t.id === id);
    if (!type) continue;
    // Every prompt the added tasks print for these seeds.
    const tasks = new Set<string>();
    const own: GeneratedProblem[] = [];
    for (let i = 0; i < 24; i++) {
      const p = generateProblem(id, `own-${i}`);
      const clause = p.variant?.axes?.clause;
      if (clause && clause !== "legacy") tasks.add(shape(p.public.prompt));
      else own.push(p);
    }
    const ownShapes = new Set(own.map((p) => shape(p.public.prompt)));
    for (const p of own.slice(0, 8)) {
      const example = shape(lessonFor(p));
      if (tasks.has(example) && !ownShapes.has(example))
        added.push(`${id} ${p.public.seed}`);
    }
  }
  assert.deepEqual(added, []);
});

/** A prompt's first words, without its numbers and formulas. */
function shape(prompt: string): string {
  return prompt
    .replace(/\$[^$]*\$/g, "$")
    .replace(/\d+/g, "#")
    .slice(0, 40);
}
