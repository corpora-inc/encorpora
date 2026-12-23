import { test } from "node:test";
import assert from "node:assert/strict";
import { generatedProblemSchema } from "../src/math/contracts";
import type { MultiPartChoiceResponse } from "../src/math/multi-part-choice";
import {
  apFunctionConceptsGenerate as generate,
  apFunctionConceptsTemplates as templates,
} from "../src/math/ap-function-concepts-practice";

type P = ReturnType<typeof generate>;
const sample = (id: string, n = 300) =>
  Array.from({ length: n }, (_, i) => generate(id, `m${i}`));
const SKILLS: Record<string, string> = {
  "invertible-from-graph": "inverse-functions",
};

test("same seed, same problem; every problem meets the contract", () => {
  for (const t of templates) {
    assert.equal(t.skillId, SKILLS[t.id]);
    assert.ok(
      t.difficultyOffset! >= 0 && t.difficultyOffset! <= 0.85,
      `${t.id}: offset`,
    );
    for (let i = 0; i < 40; i++) {
      const a = generate(t.id, `d${i}`);
      assert.deepEqual(generate(t.id, `d${i}`), a);
      assert.equal(a.public.skillId, t.skillId);
      generatedProblemSchema.parse(a);
    }
  }
});

/* ------------------------------------------ invertible from a graph */

/** The curve and its marked points, read back from the public figure. */
function readCurve(p: P) {
  const fig = p.public.figure;
  if (fig?.kind !== "scene") throw new Error("scene figure");
  const g = fig.scene.elements[0]!;
  if (g.type !== "graph") throw new Error("graph");
  const parts = g.curves!.map((c) => {
    if (c.fn.f !== "poly" || !c.domain) throw new Error("polynomial piece");
    return { lo: c.domain[0], hi: c.domain[1], c: c.fn.c };
  });
  const y = (x: number) => {
    const part = parts.find((q) => x <= q.hi) ?? parts.at(-1)!;
    return part.c.reduceRight((acc, a) => acc * x + a, 0);
  };
  return { g, parts, y, points: g.points! };
}
const blanksOf = (p: P) => {
  const r = p.public.response as MultiPartChoiceResponse;
  const key = JSON.parse(p.answer) as Record<string, string>;
  const chosen = (id: string) =>
    r.blanks.find((b) => b.id === id)!.options.find((o) => o.id === key[id])!
      .label;
  return { r, key, chosen };
};

test("invertible: every shape is reached and about half the graphs have an inverse", () => {
  const shapes = new Map<string, number>();
  let does = 0;
  const all = sample("invertible-from-graph", 400);
  for (const p of all) {
    shapes.set(p.variant!.id, (shapes.get(p.variant!.id) ?? 0) + 1);
    if (blanksOf(p).chosen("does") === "does") does++;
  }
  for (const s of ["rising", "falling", "wave", "hill", "step"])
    assert.ok((shapes.get(s) ?? 0) >= 40, `${s}: ${shapes.get(s)}`);
  assert.ok(Math.abs(does / all.length - 0.5) <= 0.08, `${does}`);
});

test("invertible: the key follows from the drawn curve, and exactly one piece of evidence is true", () => {
  for (const p of sample("invertible-from-graph", 400)) {
    const { g, parts, y, points } = readCurve(p);
    assert.deepEqual(
      points.map((q) => q.label),
      ["A", "B", "C", "D", "E"],
    );
    // Lattice points, left to right, on the curve; the curve spans A to E.
    for (const q of points) {
      assert.ok(Number.isInteger(q.x) && Number.isInteger(q.y));
      assert.ok(Math.abs(y(q.x) - q.y) < 1e-9, `${q.label} off the curve`);
      assert.ok(q.x > g.x[0] && q.x < g.x[1] && q.y > g.y[0] && q.y < g.y[1]);
    }
    assert.equal(parts.length, 4);
    parts.forEach((part, i) => {
      assert.equal(part.lo, points[i]!.x);
      assert.equal(part.hi, points[i + 1]!.x);
    });
    assert.ok(g.x[0] >= -8 && g.x[1] <= 8 && g.y[0] >= -7 && g.y[1] <= 8);
    const [lo, hi] = [points[0]!.x, points[4]!.x];
    assert.match(
      p.public.prompt,
      new RegExp(`\\$${lo}\\\\le x\\\\le ${hi}\\$`),
    );
    // A fine scan: one-to-one exactly when it only rises or only falls.
    const n = 4000;
    const steps = Array.from(
      { length: n },
      (_, k) => y(lo + ((hi - lo) * (k + 1)) / n) - y(lo + ((hi - lo) * k) / n),
    );
    const oneToOne = steps.every((s) => s > 0) || steps.every((s) => s < 0);
    const { r, chosen } = blanksOf(p);
    assert.equal(chosen("does"), oneToOne ? "does" : "does not");
    assert.equal(
      oneToOne,
      p.variant!.id === "rising" || p.variant!.id === "falling",
    );
    const height = Object.fromEntries(points.map((q) => [q.label, q.y]));
    const evidence = r.blanks.find((b) => b.id === "evidence")!;
    assert.equal(evidence.options.length, 6);
    const pairs = evidence.options.filter(
      (o) => /have the same output$/.test(o.label) && o.label.startsWith("$"),
    );
    assert.equal(pairs.length, 3);
    const truths = evidence.options.filter((o) => {
      const m = /^\$([A-E])\$ and \$([A-E])\$ have the same output$/.exec(
        o.label,
      );
      if (m) return height[m[1]!] === height[m[2]!];
      return (
        o.label === "no two points of the graph have the same output" &&
        oneToOne
      );
    });
    assert.equal(truths.length, 1, p.public.seed);
    assert.equal(chosen("evidence"), truths[0]!.label);
    assert.equal(chosen("rule"), "each output must come from only one input");
    // Exactly one pair of marked points shares an output when f has no inverse.
    const heights = points.map((q) => q.y);
    let shared = 0;
    for (let i = 0; i < 5; i++)
      for (let j = i + 1; j < 5; j++) if (heights[i] === heights[j]) shared++;
    assert.equal(shared, oneToOne ? 0 : 1);
    if (oneToOne) {
      // Uneven steepness: a nearly level place and a steep one.
      const steep = parts.map(
        (part, i) =>
          Math.abs(heights[i + 1]! - heights[i]!) / (part.hi - part.lo),
      );
      assert.ok(Math.min(...steep) <= 0.5 && Math.max(...steep) >= 1.5);
    }
  }
});

test("invertible: the hint and the prompt give nothing away, and keys spread over positions", () => {
  const positions = {
    evidence: new Map<string, number>(),
    rule: new Map<string, number>(),
  };
  for (const p of sample("invertible-from-graph", 400)) {
    const { key } = blanksOf(p);
    for (const id of ["evidence", "rule"] as const)
      positions[id].set(key[id]!, (positions[id].get(key[id]!) ?? 0) + 1);
    assert.doesNotMatch(p.hint, /does not|same output|only one input/);
    assert.doesNotMatch(p.public.prompt, /\(-?\d+, -?\d+\)/);
    assert.match(p.hint, /\$x=-?\d+\$/);
    // The worked steps name the points or say why none exist.
    const text = p.explanation.join(" ");
    if (p.variant!.id === "rising" || p.variant!.id === "falling")
      assert.match(text, /only (rises|falls)/);
    else assert.match(text, /are at the same height/);
  }
  for (const o of ["a", "b", "c", "d", "e", "f"])
    assert.ok(
      (positions.evidence.get(o) ?? 0) >= 35,
      `evidence ${o}: ${positions.evidence.get(o)}`,
    );
  for (const o of ["a", "b", "c", "d"])
    assert.ok(
      (positions.rule.get(o) ?? 0) >= 60,
      `rule ${o}: ${positions.rule.get(o)}`,
    );
});
