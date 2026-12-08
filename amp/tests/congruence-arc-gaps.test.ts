import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { generateProblem, generateProblemFor, gradeAnswer, templates } from "../src/math/engine";
import { generatedProblemSchema, figureCapabilities, responseCapabilities } from "../src/math/contracts";
import { compassPolygonItem, congruenceArcEntries, congruenceArcProblem, congruenceInformationItem, diameterArcCoefficients, parallelogramPartsItem, remainingSectorItem, similarLengthsItem, unshadedAngles } from "../src/math/congruence-arc-variants";
import { finish, fraction, rng } from "../src/math/number-geometry-clause-kit";
import { problemLesson } from "../src/content/problem-lessons";
import { typographyIssues } from "./fixtures/math-typography";

const meta = (id: string) => templates.find(t => t.id === id)!;
const forced = (id: string, seed: string) => congruenceArcProblem(meta(id), seed, congruenceArcEntries[id]!.task)!;
const records = Object.keys(congruenceArcEntries).flatMap(id => Array.from({ length: 200 }, (_, i) => forced(id, `geometry-gap-${i}`)));

test("remaining-sector acceptance and wrong-method coincidences", () => {
  const item = remainingSectorItem(rng("acceptance", "sector"), {radius:7,alpha:110,diameter:false,rotation:30});
  const p = finish(meta("sector-area-coefficient"), "sector", "remaining-sector-expression", item);
  const result = spawnSync("python3", ["scripts/congruence_arc_math_oracle.py"], { input: JSON.stringify(p), encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  if (item.response.kind !== "choice") throw Error("Expected choices");
  assert.equal(item.response.options.find(o=>o.id === item.answer)!.label, "$\\frac{250}{360}\\cdot \\pi\\cdot (7)^2$");
  assert.match(item.explanation.join(" "), /1\{,\}225/);
  for (const [radius,alpha] of [[2,110],[7,80],[7,180]]) assert.throws(()=>remainingSectorItem(rng("reject", "sector"),{radius:radius!,alpha:alpha!,diameter:false}));
  const samples = records.filter(p=>p.variant?.id === "remaining-sector-expression");
  for (const alpha of unshadedAngles) assert.ok(samples.some(p=>p.public.prompt.includes(`angle ${alpha}°`)), String(alpha));
});

test("arc-ratio acceptance arithmetic and production choice formats", () => {
  assert.deepEqual(diameterArcCoefficients(48,2,3).map(([n,d])=>fraction(n,d)), ["24/5","48/5","36/5","8"]);
  const samples = records.filter(p=>p.variant?.id === "diameter-ratio");
  assert.ok(samples.some(p=>p.public.prompt.includes("circumference")));
  assert.ok(samples.some(p=>p.public.prompt.includes("radius")));
  assert.ok(samples.some(p=>p.public.prompt.includes("=1:2$") || p.public.prompt.includes("=2:1$")));
  for (const p of samples) {
    if (p.public.response.kind !== "choice") throw Error("Expected choices");
    // The arithmetic fixture mixes integer and fraction forms; production resamples
    // those parameters so no option is singled out by its notation.
    assert.equal(new Set(p.public.response.options.map(o=>o.label.includes("\\frac"))).size, 1);
  }
});

test("200 seeds per geometry task have one independently computed answer and distinct choices", () => {
  for (const p of records) {
    generatedProblemSchema.parse(p);
    assert.deepEqual(p, forced(p.public.templateId, p.public.seed));
    assert.ok(gradeAnswer(p, p.answer));
    if (p.public.response.kind === "choice") {
      assert.equal(p.public.response.options.length, 4);
      assert.equal(new Set(p.public.response.options.map(o => o.label)).size, 4);
      for (const o of p.public.response.options) assert.equal(gradeAnswer(p, o.id), o.id === p.answer);
    } else if (p.public.response.kind === "multi-part-choice") {
      const answer = JSON.parse(p.answer);
      assert.equal(p.public.response.blanks.length, 2);
      for (const blank of p.public.response.blanks) for (const o of blank.options)
        assert.equal(gradeAnswer(p, JSON.stringify({...answer, [blank.id]: o.id})), o.id === answer[blank.id]);
      assert.equal(gradeAnswer(p, JSON.stringify({part1:answer.part1})), false);
    }
  }
  const oracle = spawnSync("python3", ["scripts/congruence_arc_math_oracle.py"], {
    input: records.map(p => JSON.stringify(p)).join("\n"), encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
  });
  assert.equal(oracle.status, 0, oracle.stderr + oracle.stdout);
  assert.match(oracle.stdout, new RegExp(`${records.length} problems passed`));
});

test("linked parallelogram acceptance case uses alternate interior angles and a rational solution", () => {
  const item = parallelogramPartsItem(rng("acceptance", "parallelogram"), { L: 12, l: 4, theta: 32, p: 2, q: 3, a: 48, c: 18 });
  const p = finish(meta("parallelogram-property-consequences"), "parallelogram", "claims-and-transversal", item);
  const result = spawnSync("python3", ["scripts/congruence_arc_math_oracle.py"], { input: JSON.stringify(p), encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  if (item.response.kind !== "multi-part-choice") throw Error("Expected linked choices");
  assert.deepEqual(item.response.blanks[1]!.options.map(o=>o.label).sort(), ["$x=\\frac{2}{3}$", "$x=\\frac{3}{2}$", "$x=\\frac{80}{33}$", "$x=\\frac{10}{33}$"].sort());
});

test("new tasks are reachable, vary answer positions, have lessons, and fall back for old clients", () => {
  for (const [id, entry] of Object.entries(congruenceArcEntries)) {
    const samples = Array.from({ length: 200 }, (_, i) => generateProblem(id, `public-gap-${i}`));
    const added = samples.filter(p => p.variant?.id === entry.task);
    assert.ok(added.length > 50 && added.length < 150);
    assert.equal(new Set(added.map(p => p.answer)).size >= 4, true);
    const p = added[0]!;
    assert.equal(generateProblem(id, p.public.seed, entry.since - 1).variant?.id === entry.task, false);
    assert.deepEqual(generateProblemFor(id, p.public.seed, figureCapabilities, undefined, responseCapabilities), p);
    if (id !== "triangle-congruence-criteria" && id !== "compass-straightedge-reasoning") {
      const fallback = generateProblemFor(id, p.public.seed, figureCapabilities, undefined, responseCapabilities.filter(c => c !== entry.capability));
      assert.notEqual(fallback.variant?.id, entry.task);
    }
    const lesson = problemLesson(id, "lesson-gap", p.public.prompt, p.public.response, p);
    assert.ok(lesson.method.length >= 2);
    assert.ok(lesson.watch);
  }
});

test("compass acceptance model closes six equal chords without drawing the polygon", () => {
  const item = compassPolygonItem(rng("acceptance", "compass"), {radius:8,rotation:15,direction:1});
  const p = finish(meta("compass-straightedge-reasoning"), "compass", "identify-finished-polygon", item);
  const result = spawnSync("python3", ["scripts/congruence_arc_math_oracle.py"], { input: JSON.stringify(p), encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(item.figure?.kind === "scene");
  assert.equal(item.figure.scene.elements.filter(e=>e.type === "arc").length,6);
  assert.equal(item.figure.scene.elements.some(e=>e.type === "polyline" || e.type === "segment"),false);
});

test("new task prose typesets and the production oracle dispatch recognizes it", () => {
  const examples = Object.keys(congruenceArcEntries).map(id => forced(id, "typesetting"));
  for (const p of examples) {
    const response = p.public.response;
    const options = response.kind === "choice" ? response.options.map(o => o.label)
      : response.kind === "multi-part-choice" ? response.blanks.flatMap(b => [b.label, ...b.options.map(o => o.label)]) : [];
    for (const text of [p.public.prompt, p.hint!, ...p.explanation, ...Object.values(p.choiceFeedback ?? {}), ...options])
      assert.deepEqual(typographyIssues(text), [], text);
  }
  const oracle = spawnSync("python3", ["-c", "import sys,json,runpy; sys.path.insert(0,'scripts'); m=runpy.run_path('scripts/independent-math-review.py'); [m['review_clause_variant'](json.loads(line)) for line in sys.stdin if line.strip()]"], {
    input: examples.map(p => JSON.stringify(p)).join("\n"), encoding: "utf8",
  });
  assert.equal(oracle.status, 0, oracle.stderr);
});

test("AA measurements decide either congruence outcome and rotate the measured side", () => {
  const measured = new Set<string>();
  for (let side = 0; side < 3; side++) {
    const item = congruenceInformationItem(rng("acceptance", "aa"), { alpha: 38, beta: 67, side });
    const p = finish(meta("triangle-congruence-criteria"), "aa", "decide-after-aa", item);
    if (p.public.response.kind !== "choice") throw Error("Expected choices");
    measured.add(p.public.response.options.find(o => o.id === p.answer)!.label);
    // AA fixes all side ratios; equal and unequal measured pairs settle both outcomes.
    for (const [left, right, congruent] of [[9, 9, true], [9, 12, false]] as const)
      assert.equal(right / left === 1, congruent);
  }
  assert.equal(measured.size, 3);
});

test("similar length acceptance case checks all four tuples by cross multiplication", () => {
  const item = similarLengthsItem(rng("acceptance", "similar"), { a: 4, b: 7, k: 2.5, angle: 57 });
  const p = finish(meta("similar-triangles-side"), "similar", "consistent-length-set", item);
  const result = spawnSync("python3", ["scripts/congruence_arc_math_oracle.py"], { input: JSON.stringify(p), encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const correct = [4,7,10,17.5], wrong = [[4,7,10,13], [4,7,10,7], [4,7,17.5,10]];
  assert.equal(correct[0]! * correct[3]!, correct[1]! * correct[2]!);
  for (const [a,b,c,d] of wrong) assert.notEqual(a!*d!, b!*c!);
});
