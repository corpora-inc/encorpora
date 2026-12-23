import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import katex from "katex";
import type { GeneratedProblem } from "../src/math/contracts";
import {
  generateProblem,
  generateProblemFor,
  gradeAnswer,
  templates,
} from "../src/math/engine";

/*
 * Existing problem types whose draw grew: each got a new version, and every
 * problem stored at an older version still reprints exactly. The digests
 * below were taken from the generators before they were widened.
 */

/** A digest of whole problems that is the same on every machine: numbers that
 * come from sines, roots or logs can differ in the last binary digit, so they
 * are compared to nine decimals. Text is exact. */
function replayDigest(problems: Iterable<GeneratedProblem>): string {
  const hash = createHash("sha256");
  for (const problem of problems)
    hash.update(
      JSON.stringify(problem, (_, value: unknown) =>
        typeof value === "number" ? Number(value.toFixed(9)) : value,
      ),
    );
  return hash.digest("hex").slice(0, 16);
}

/** [type, version, digest of seeds replay:0 … replay:39 at that version]. */
const frozen: [string, number, string][] = [
  ["transform-point", 1, "c071ed40c97406a7"],
  ["transform-point", 2, "1a996790236eda8d"],
];
/** The version that widened each type, and the share of seeds that still
 * draw the problem of the version before. */
const widened: Record<string, { version: number; kept: number }> = {
  "transform-point": { version: 3, kept: 0.6 },
};

const SEEDS = 300;
const draws = (id: string, version?: number) =>
  Array.from({ length: SEEDS }, (_, i) =>
    generateProblem(id, `wide:${i}`, version),
  );
const taskOf = (p: GeneratedProblem) => p.variant?.axes?.task ?? "legacy";

function checkTex(problem: GeneratedProblem) {
  const response = problem.public.response;
  const texts = [
    problem.public.prompt,
    problem.hint,
    ...problem.explanation,
    ...Object.values(problem.choiceFeedback ?? {}),
    ...(response.kind === "choice" ? response.options.map((o) => o.label) : []),
  ];
  for (const text of texts)
    for (const [, span] of text.matchAll(/\$([^$]+)\$/g))
      assert.doesNotThrow(
        () => katex.renderToString(span!, { throwOnError: true }),
        `${problem.public.templateId}: ${span}`,
      );
}

/** The key of a choice problem, its labels, and a check of grading and feedback. */
function choice(problem: GeneratedProblem) {
  const response = problem.public.response;
  assert.equal(response.kind, "choice", problem.public.prompt);
  if (response.kind !== "choice") throw new Error("choice");
  const labels = response.options.map((o) => o.label);
  assert.equal(new Set(labels).size, 4, labels.join(" | "));
  assert.equal(gradeAnswer(problem, problem.answer), true);
  for (const option of response.options) {
    if (option.id === problem.answer) continue;
    assert.equal(gradeAnswer(problem, option.id), false);
    assert.ok(problem.choiceFeedback?.[option.id], option.label);
  }
  const index = response.options.findIndex((o) => o.id === problem.answer);
  return { labels, index, key: labels[index]! };
}

function spread(counts: number[], label: string) {
  const total = counts.reduce((a, b) => a + b, 0);
  for (const count of counts) {
    assert.ok(count > 0, `${label}: a position never holds the key`);
    assert.ok(count / total < 0.45, `${label}: ${counts.join("/")}`);
  }
}

test("every older version of a widened type reprints exactly", () => {
  for (const [id, version, digest] of frozen) {
    const saved = Array.from({ length: 40 }, (_, i) =>
      generateProblem(id, `replay:${i}`, version),
    );
    assert.equal(replayDigest(saved), digest, `${id} v${version}`);
    for (const problem of saved)
      assert.equal(problem.public.templateVersion, version);
  }
  for (const [id, { version }] of Object.entries(widened)) {
    const meta = templates.find((t) => t.id === id)!;
    assert.equal(meta.version, version, id);
    assert.equal(meta.reprintsFrom ?? meta.version, 1, id);
    assert.ok(
      frozen.filter(([type]) => type === id).length === version - 1,
      `${id}: every older version is frozen`,
    );
  }
});

test("a seed that draws no added form is the problem of the version before", () => {
  for (const [id, { version, kept }] of Object.entries(widened)) {
    let same = 0;
    const now = draws(id);
    const before = draws(id, version - 1);
    now.forEach((problem, i) => {
      const old = before[i]!;
      if (problem.public.prompt !== old.public.prompt) return;
      same++;
      assert.deepEqual(problem.public.response, old.public.response);
      assert.deepEqual(problem.public.figure, old.public.figure);
      assert.equal(problem.answer, old.answer);
      assert.equal(problem.hint, old.hint);
      assert.deepEqual(problem.explanation, old.explanation);
      assert.deepEqual(problem.choiceFeedback, old.choiceFeedback);
    });
    // The added forms take their stated share of seeds and no more.
    assert.ok(
      Math.abs(same / SEEDS - kept) < 0.1,
      `${id}: ${same} of ${SEEDS} seeds kept their problem, expected about ${kept * SEEDS}`,
    );
  }
});

/* ---------------------------------------------------------- transform-point */

test("transform-point: a chain of described dilations and a shift, from a table", () => {
  const factors = new Map<string, number>();
  let seen = 0,
    reflected = 0;
  for (const problem of draws("transform-point")) {
    if (taskOf(problem) !== "described-chain") continue;
    seen++;
    checkTex(problem);
    const prompt = problem.public.prompt;
    const m =
      /in (three|four) steps, in this order: a horizontal dilation by a factor of (\d+|\$\\frac\{1\}\{2\}\$), a vertical dilation by a factor of (\d+), (a reflection across the \$x\$-axis, )?and a shift (up|down) (\d+) units?\. What is \$g\((-?\d+)\)\$\?$/.exec(
        prompt,
      );
    assert.ok(m, prompt);
    const k = m[2]!.startsWith("$") ? 0.5 : Number(m[2]);
    const tall = Number(m[3]);
    const flip = m[4] ? -1 : 1;
    const shift = Number(m[6]) * (m[5] === "up" ? 1 : -1);
    const x0 = Number(m[7]);
    assert.equal(m[1], m[4] ? "four" : "three");
    if (m[4]) reflected++;
    factors.set(m[2]!, (factors.get(m[2]!) ?? 0) + 1);
    assert.equal(problem.public.response.kind, "fraction");
    const figure = problem.public.figure;
    assert.equal(figure?.kind, "scene");
    if (figure?.kind !== "scene") continue;
    const table = figure.scene.elements.find((e) => e.type === "lineTable");
    assert.ok(table && table.type === "lineTable");
    const cell = (c: string | { text: string }) =>
      Number(typeof c === "string" ? c : c.text);
    const xs = table.rows[0]!.slice(1).map(cell);
    const ys = table.rows[1]!.slice(1).map(cell);
    assert.equal(xs.length, 6);
    assert.equal(new Set(xs).size, 6);
    assert.equal(new Set(ys).size, 6);
    assert.deepEqual(
      xs,
      [...xs].sort((a, b) => a - b),
    );
    // The input the answer needs, and the inputs the misreadings need.
    for (const x of [x0 / k, x0, x0 * k])
      assert.ok(xs.includes(x), `${prompt}: no entry at ${x}`);
    const f = (x: number) => ys[xs.indexOf(x)]!;
    const key = flip * tall * f(x0 / k) + shift;
    assert.equal(Number(problem.answer), key, prompt);
    assert.equal(gradeAnswer(problem, String(key)), true);
    // The factor applied the wrong way, no horizontal step, the shift before
    // the stretch, no stretch, and no reflection: none gives the key.
    for (const wrong of [
      flip * tall * f(x0 * k) + shift,
      flip * tall * f(x0) + shift,
      flip * tall * (f(x0 / k) + shift),
      f(x0 / k) + shift,
      ...(flip === -1 ? [tall * f(x0 / k) + shift] : []),
    ]) {
      assert.notEqual(wrong, key, `${prompt}: a misreading gives the key`);
      assert.equal(gradeAnswer(problem, String(wrong)), false);
    }
    assert.ok(!ys.includes(key), "the answer is not an entry of the table");
    assert.notEqual(Math.abs(key), Math.abs(x0), "the answer is not the input");
    assert.ok(key !== 0 && key !== 1, "the answer is not 0 or 1");
    assert.ok(
      !problem.hint.includes(`f(${x0 / k})`),
      `the hint names the entry to read: ${problem.hint}`,
    );
    assert.match(problem.explanation.at(-1)!, /^As one rule, \$g\(x\) = /);
  }
  assert.ok(seen >= SEEDS * 0.12, `described chains: ${seen} of ${SEEDS}`);
  assert.ok(
    reflected > seen * 0.1 && reflected < seen * 0.45,
    `reflected ${reflected} of ${seen}`,
  );
  for (const factor of ["2", "3", "4", "$\\frac{1}{2}$"])
    assert.ok(factors.get(factor), `no chain with factor ${factor}`);
});

test("transform-point: where a maximum or minimum moves", () => {
  const positions = [0, 0, 0, 0];
  const forms = new Set<string>();
  let seen = 0;
  for (const problem of draws("transform-point")) {
    if (taskOf(problem) !== "moved-extreme") continue;
    seen++;
    checkTex(problem);
    const { labels, index, key } = choice(problem);
    positions[index]!++;
    const prompt = problem.public.prompt;
    const m =
      /has a (maximum|minimum) at the point \$\((-?\d+), (-?\d+)\)\$\. At which point does the graph of \$y = f\(x(?: ([+-]) (\d+))?\)(?: ([+-]) (\d+))?\$ have its \1\?$/.exec(
        prompt,
      );
    assert.ok(m, prompt);
    const inside = m[4] ? Number(m[5]) * (m[4] === "+" ? 1 : -1) : 0;
    const outside = m[6] ? Number(m[7]) * (m[6] === "+" ? 1 : -1) : 0;
    assert.ok(inside !== 0 || outside !== 0, prompt);
    forms.add(`${inside ? "in" : ""}${outside ? "out" : ""}`);
    // f(x + c) reaches the old input where x + c equals it.
    const want = `$(${Number(m[2]) - inside}, ${Number(m[3]) + outside})$`;
    assert.equal(key, want, prompt);
    assert.ok(
      problem.explanation.at(-1)!.includes(want.slice(1, -1)),
      "the steps reach the key",
    );
    assert.ok(!problem.hint.includes(want.slice(1, -1)), problem.hint);
    // No coordinate of the key is the one most choices share.
    const points = labels.map((label) =>
      /\((-?\d+), (-?\d+)\)/.exec(label)!.slice(1, 3).map(Number),
    );
    for (const axis of [0, 1]) {
      const sameAsKey = points.filter(
        (point) => point[axis] === points[index]![axis],
      ).length;
      assert.ok(sameAsKey <= 2, `${labels.join(" ")}: the key's coordinate`);
    }
    assert.doesNotMatch(prompt, /is on the graph of/);
  }
  assert.ok(seen >= SEEDS * 0.12, `moved extremes: ${seen} of ${SEEDS}`);
  assert.deepEqual([...forms].sort(), ["in", "inout", "out"]);
  spread(positions, "moved extreme");
});

test("transform-point: a client without single choice is served a numeric task", () => {
  let choices = 0;
  for (let i = 0; i < 120; i++) {
    const seed = `wide:${i}`;
    if (generateProblem("transform-point", seed).public.response.kind !== "choice")
      continue;
    choices++;
    const served = generateProblemFor(
      "transform-point",
      seed,
      ["scenes-v1"],
      undefined,
      [],
    );
    assert.notEqual(served.public.response.kind, "choice", seed);
  }
  assert.ok(choices > 20);
});
