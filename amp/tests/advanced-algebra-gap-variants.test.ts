import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { generateProblem, generateProblemFor, gradeAnswer, templates } from "../src/math/engine";
import { generatedProblemSchema, figureCapabilities, responseCapabilities } from "../src/math/contracts";
import { advancedAlgebraGapEntries, advancedAlgebraGapProblem, absoluteOutputItem } from "../src/math/advanced-algebra-gap-variants";
import { rng } from "../src/math/number-geometry-clause-kit";
import { q } from "../src/math/advanced-algebra-gap-kit";
import { typographyIssues } from "./fixtures/math-typography";
import { revealsAnswer } from "./fixtures/hint-rules";
import { clauseMethods } from "../src/content/clause-methods";

const meta = (id: string) => templates.find(t => t.id === id)!;
const forced = (id: string, task: string, seed: string) => advancedAlgebraGapProblem(meta(id), seed, task)!;
const records = Object.entries(advancedAlgebraGapEntries).flatMap(([id, e]) => e.tasks.flatMap(task =>
  Array.from({ length: 200 }, (_, i) => forced(id, task, `advanced-gap-${i}`))));

test("each added algebra task has 200 exact independent checks and shuffled answers", () => {
  for (const [id, e] of Object.entries(advancedAlgebraGapEntries)) for (const task of e.tasks) {
    const ps = records.filter(p => p.public.templateId === id && p.variant!.id === task);
    assert.equal(ps.length, 200);
    assert.equal(new Set(ps.map(p => p.answer)).size, 4, `${task}: all answer positions`);
    assert.ok(clauseMethods[task]?.watch);
    assert.ok(clauseMethods[task]!.method.length >= 2);
    for (const p of ps) {
      generatedProblemSchema.parse(p);
      assert.deepEqual(p, forced(id, task, p.public.seed));
      assert.ok(gradeAnswer(p, p.answer));
      assert.equal(revealsAnswer(p, false), false, `${task}: ${p.hint}`);
      assert.equal(p.public.response.kind, "choice");
      if (p.public.response.kind !== "choice") throw new Error("Choice expected");
      assert.equal(new Set(p.public.response.options.map(o => o.label)).size, 4);
      for (const o of p.public.response.options) assert.equal(gradeAnswer(p, o.id), o.id === p.answer);
      for (const text of [p.public.prompt, p.hint, ...p.explanation, ...p.public.response.options.map(o => o.label), ...Object.values(p.choiceFeedback ?? {})])
        assert.deepEqual(typographyIssues(text), [], text);
    }
  }
  const result = spawnSync("python3", ["scripts/advanced_algebra_gap_math_oracle.py"], {
    input: records.map(p => JSON.stringify(p)).join("\n"), encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.ok(result.stdout.includes(`${records.length} problems passed`));
});

test("production dispatch and capability fallback reach the added tasks", () => {
  const examples = [];
  for (const [id, e] of Object.entries(advancedAlgebraGapEntries)) {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = generateProblemFor(id, `reach-${i}`, figureCapabilities, undefined, responseCapabilities);
      if (!e.tasks.includes(p.variant?.id ?? "")) continue;
      seen.add(p.variant!.id);
      examples.push(p);
      if (meta(id).hasNumericVariants) {
        const old = generateProblemFor(id, `reach-${i}`, figureCapabilities, undefined, []);
        assert.ok(["number", "fraction"].includes(old.public.response.kind));
        assert.deepEqual(old, generateProblem(id, `reach-${i}`, 1));
      }
    }
    assert.deepEqual([...seen].sort(), [...e.tasks].sort());
  }
  const result = spawnSync("python3", ["-c", "import sys,json,runpy; sys.path.insert(0,'scripts'); m=runpy.run_path('scripts/independent-math-review.py'); [m['review_clause_variant'](json.loads(line)) for line in sys.stdin if line.strip()]"], {
    input: examples.map(p => JSON.stringify(p)).join("\n"), encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("all historical algebra versions preserve complete bytes including problem ids", () => {
  // Captured from trunk before adding these tasks. Never replace to accept changed replay.
  const digests: [string, number, string][] = [
    ["absolute-value-transformed-equation", 1, "479415ed3183290e47fda438273469528b988a400b98fe8eac97bcd55d0f4d52"],
    ["solve-square-cube-equation", 1, "5507811de413e60aa43c00c3bd0ca89568e5e391fac779c1d7a5c5835d58c5af"],
    ["solve-square-cube-equation", 2, "09be5fd42834528d6231d835b0c31aa2d321ab6bed590ca098dc9d9e97abc2e3"],
    ["negative-integer-power", 1, "3f99810e8eab768ff9b04abd39f016c84c92e3f1e085d6718adc7265a1ef0faf"],
    ["rg-exponent-monomial-power", 1, "c3b6a06c4e532ac8cabaa0313c46b8d31ee2a66597ad97ad4a9802f363a005ee"],
    ["exponential-model-value", 1, "8310a78de22043c60ae66499276f3b8bf78ff525cbb734febce908cfd3e6361b"],
  ];
  for (const [id, version, expected] of digests) {
    const hash = createHash("sha256");
    for (let i = 0; i < 200; i++) hash.update(JSON.stringify(generateProblem(id, `adv-a-replay-${i}`, version)));
    assert.equal(hash.digest("hex"), expected, `${id} v${version}`);
  }
});

test("absolute-output difference checks both branches and combines like terms", () => {
  const p = absoluteOutputItem(rng("acceptance", "absolute"), "like-terms", "integer", {
    a: 1, b: -5, c: 0, d: 0, p: 2, q: 7, t: q(3), u: q(7),
  });
  assert.match(p.prompt, /f\(3\)-f\(u\)=-20/);
  assert.equal(p.response.kind, "choice");
  if (p.response.kind !== "choice") return;
  assert.equal(p.response.options.find(o => o.id === p.answer)!.label, "$7$");
  assert.ok(!p.response.options.some(o => o.label === "$-7$"));
});
