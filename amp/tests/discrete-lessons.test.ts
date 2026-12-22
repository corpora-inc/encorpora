import assert from "node:assert/strict";
import test from "node:test";
import katex from "katex";
import { lessons } from "../src/content/lessons";
import { problemLesson } from "../src/content/problem-lessons";
import { isDiscreteType } from "../src/curriculum/discrete-extension";
import { generateProblem } from "../src/math/engine";

function checkMath(id: string, texts: string[]) {
  for (const text of texts) {
    const chunks = text.split("$");
    assert.equal(chunks.length % 2, 1, id + ": " + text);
    for (let i = 0; i < chunks.length; i += 2) {
      assert.doesNotMatch(chunks[i]!, /[×÷≤≥≠⇒−]/, id + ": " + text);
    }
    for (let i = 1; i < chunks.length; i += 2) {
      const math = chunks[i]!;
      assert.ok(math.trim(), id + ": " + text);
      assert.doesNotThrow(
        () => katex.renderToString(math, { throwOnError: true }),
        id + ": " + math,
      );
    }
  }
}

test("Discrete opens with a distinct small example in both the reference and practice lesson", () => {
  const references = lessons.filter((l) => isDiscreteType(l.id));
  assert.equal(references.length, 109);
  for (const l of references) {
    const { id } = l;
    const first = l.sections[0]!;
    assert.equal(first.stage, "intuition", id);
    assert.ok(
      first.title && first.paragraphs[0] && first.paragraphs[0] !== l.summary,
      id,
    );
    const view = problemLesson(id, "library");
    assert.equal(
      view.intuition,
      [l.summary, ...first.paragraphs].join("\n\n"),
      id,
    );
    assert.deepEqual(
      l.closingSections?.map((s) => s.stage),
      ["method", "formal"],
      id,
    );
    assert.ok(view.method.length >= 2 && view.watch && view.principle, id);
    assert.equal(l.workedExample.figure?.kind, "scene", id);
    assert.ok(new Set(l.objectives).size >= 2, id);
    assert.ok(new Set(l.pitfalls).size >= 2, id);
    checkMath(id, [
      ...l.objectives,
      ...l.pitfalls,
      view.goal,
      view.intuition!,
      ...view.method,
      view.watch,
      view.principle,
      l.workedExample.prompt,
      ...l.workedExample.steps,
      view.example.prompt,
      ...view.example.steps,
    ]);
    const targets = new Set();
    for (let i = 0; i < 64 && targets.size < 2; i++) {
      const p = generateProblem(id, "notation-" + i);
      const target = p.variant?.axes?.target;
      if (targets.has(target)) continue;
      targets.add(target);
      checkMath(id, [p.public.prompt, ...p.explanation]);
    }
    assert.equal(targets.size, 2, id);
  }
});

test("the worked cases require the reasoning named by the lesson", () => {
  const example = (id: string) => problemLesson(id, "library").example;
  const rotation = example("fd-turn-order");
  assert.match(rotation.prompt, /10 sides.*forward 4.*complete revolutions/);
  assert.equal(rotation.answer, "2");
  assert.ok(Number(example("fd-venn-bound").answer) > 0);
  assert.ok(Number(example("fd-coalitions").answer) > 1);
  assert.ok(Number(example("fd-power-share").answer) > 0);
  const trip = example("dm-vertex-degree");
  assert.match(trip.prompt, /minimum number of links/);
  assert.ok(Number(trip.answer) > 1);
  const schedule = example("dm-project-slack");
  assert.match(schedule.prompt, /start late/);
  assert.ok(Number(schedule.answer) > 0);
  const tree = example("dm-spanning-cost");
  assert.match(tree.steps.join(" "), /skip \$AD\$/i);
  assert.equal(tree.answer, "11");
});

test("ambiguous terms link to definitions for the current problem", () => {
  for (const [id, form, sense] of [
    ["dm-vertex-degree", "vertices", "graph-vertex"],
    ["dm-vertex-degree", "degree", "graph-degree"],
    ["dm-edge-trails", "trail", "graph-trail"],
    ["dm-project-slack", "slack", "project-slack"],
    ["fd-equivalence-proof", "symmetry", "relation-symmetry"],
    [
      "fd-runoff-change",
      "independence of irrelevant alternatives",
      "irrelevant-alternatives",
    ],
    ["dm-share-envy", "proportional share", "proportional-share"],
  ] as const) {
    const lesson = problemLesson(id, "library");
    assert.equal(lesson.glossaryLexicon?.[form], sense, id);
    assert.ok(
      lesson.glossary?.some((entry) => entry.id === sense),
      id,
    );
  }
});

test("policy examples apply the violation to the correct side of both arrows", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 64 && seen.size < 4; i++) {
    const p = generateProblem("fd-policy-logic", "policy-" + i);
    const prompt = p.public.prompt;
    const only = prompt.includes("only if");
    const both = prompt.includes("sign in and");
    const group = both ? "(S \\land P)" : "(S \\lor P)";
    const failure = only
      ? "B \\land \\neg " + group
      : group + " \\land \\neg B";
    assert.ok(p.explanation[1]!.includes("$" + failure + "$"), prompt);
    const symbol = only ? "B \\to " + group : group + " \\to B";
    assert.ok(p.explanation[0]!.includes("$" + symbol + "$"), prompt);
    seen.add(symbol);
  }
  assert.equal(seen.size, 4);
});
