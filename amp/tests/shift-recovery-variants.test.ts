import assert from "node:assert/strict";
import test from "node:test";
import katex from "katex";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import type { FigureChoiceResponse } from "../src/math/figure-choice";

const SEEDS = 240;

function problems(id: string, prefix = "sr") {
  return Array.from({ length: SEEDS }, (_, i) =>
    generateProblem(id, `${prefix}:${i}`),
  );
}

function mathSpans(text: string): string[] {
  return [...text.matchAll(/\$([^$]+)\$/g)].map((m) => m[1]!);
}

function checkTex(text: string, where: string) {
  for (const span of mathSpans(text)) {
    assert.doesNotThrow(
      () => katex.renderToString(span, { throwOnError: true }),
      `${where}: ${span}`,
    );
  }
}

function choiceLabels(problem: ReturnType<typeof generateProblem>) {
  const response = problem.public.response;
  assert.equal(response.kind, "choice");
  if (response.kind !== "choice") throw new Error("choice");
  const labels = response.options.map((o) => o.label);
  assert.equal(new Set(labels).size, 4, problem.public.prompt);
  assert.equal(response.options.filter((o) => o.id === problem.answer).length, 1);
  assert.equal(gradeAnswer(problem, problem.answer), true);
  for (const option of response.options) {
    if (option.id === problem.answer) continue;
    assert.equal(gradeAnswer(problem, option.id), false);
    assert.ok(problem.choiceFeedback?.[option.id], option.id);
  }
  return {
    labels,
    correct: response.options.find((o) => o.id === problem.answer)!.label,
    index: response.options.findIndex((o) => o.id === problem.answer),
  };
}

function positionsOk(counts: number[], label: string) {
  const total = counts.reduce((a, b) => a + b, 0);
  assert.ok(total >= 40, `${label}: only ${total} draws`);
  for (const count of counts) {
    assert.ok(count > 0, `${label}: an option slot was never correct`);
    assert.ok(count / total < 0.45, `${label}: slot ${count}/${total}`);
  }
}

test("version 1 reprints stay on the previous tasks", () => {
  const banned = [
    /for \$x \\ge 0\$/,
    /Which list gives the first four terms/,
    /Which table shows values of/,
    /Which equation defines \$f\$/,
    /Which expression gives term \$n\$/,
  ];
  for (const id of [
    "graph-after-shift",
    "transform-equation",
    "transform-point",
    "geometric-rule-forms",
  ]) {
    for (let i = 0; i < 40; i++) {
      const problem = generateProblem(id, `old:${i}`, 1);
      assert.equal(problem.public.templateVersion, 1);
      assert.equal(problem.public.id, generateProblem(id, `old:${i}`, 1).public.id);
      for (const pattern of banned)
        assert.equal(pattern.test(problem.public.prompt), false, problem.public.prompt);
    }
  }
});

test("a nonnegative reciprocal branch: only the key levels off at the shifted height", () => {
  const counts = [0, 0, 0, 0];
  let seen = 0;
  for (const problem of problems("graph-after-shift")) {
    if (!problem.public.prompt.includes("for $x \\ge 0$")) continue;
    seen++;
    const response = problem.public.response as FigureChoiceResponse;
    assert.equal(response.options.length, 4);
    const at = response.options.findIndex((o) => o.id === problem.answer);
    counts[at]!++;
    assert.equal(gradeAnswer(problem, problem.answer), true);
    const curves = response.options.map((o) => {
      const match =
        /y = (-?\d+(?:\.\d+)?) and passing through \(4, (-?\d+(?:\.\d+)?)\)/.exec(
          o.label.replaceAll("−", "-"),
        );
      assert.ok(match, o.label);
      const level = Number(match[1]);
      return { level, top: (Number(match[2]) - level) * 4 };
    });
    assert.equal(
      new Set(curves.map((c) => `${c.top}:${c.level}`)).size,
      4,
      "four different curves",
    );
    const prompt = /f\(x\) ([+-]) (\d+)/.exec(problem.public.prompt)!;
    const k = Number(prompt[2]) * (prompt[1] === "+" ? 1 : -1);
    const correct = curves[at]!;
    const start = { top: correct.top, level: correct.level - k };
    const has = (top: number, level: number) =>
      curves.some((c) => c.top === top && c.level === level);
    // Moved the wrong way, left unchanged, and the shift put on the numerator.
    assert.ok(has(start.top, start.level - k), "moved the wrong way");
    assert.ok(has(start.top, start.level), "left unchanged");
    assert.ok(has(start.top + k, start.level), "shift inside the fraction");
    assert.equal(
      curves.filter((c) => c.level === correct.level).length,
      1,
      "only the key levels off at the shifted height",
    );
    for (const text of [
      problem.public.prompt,
      problem.hint,
      ...problem.explanation,
      ...Object.values(problem.choiceFeedback ?? {}),
      ...response.options.map((o) => o.label),
    ])
      checkTex(text, "reciprocal");
    assert.match(problem.explanation.at(-1)!, /^Graph [A-D] /);
  }
  positionsOk(counts, "reciprocal");
  assert.ok(seen >= 30, `reciprocal draws ${seen}`);
});

test("an exponential constant is recovered from the graph level minus the shift", () => {
  const counts = [0, 0, 0, 0];
  const ranks = [0, 0, 0, 0];
  let seen = 0;
  for (const problem of problems("transform-equation")) {
    if (!problem.public.prompt.startsWith("The graph of $y = f(x)")) continue;
    seen++;
    const { correct, index, labels } = choiceLabels(problem);
    counts[index]!++;
    const shift = /f\(x\) ([+-]) (\d+)/.exec(problem.public.prompt)!;
    const d = Number(shift[2]) * (shift[1] === "+" ? 1 : -1);
    const figure = problem.public.figure;
    assert.equal(figure?.kind, "scene");
    if (figure?.kind !== "scene") continue;
    const curve = figure.scene.elements[0] as {
      curves: { fn: { a: number; b: number; k: number } }[];
    };
    const fn = curve.curves[0]!.fn;
    const c = fn.k - d;
    const constants = labels.map((label) => {
      const tail = / ([+-]) (\d+)\$$/.exec(label);
      assert.ok(tail, label);
      return Number(tail[2]) * (tail[1] === "+" ? 1 : -1);
    });
    assert.equal(constants[index], c);
    assert.equal(new Set(constants).size, 4);
    const sorted = [...constants].sort((a, b) => a - b);
    ranks[sorted.indexOf(c)]!++;
    for (const text of [problem.public.prompt, problem.hint, ...problem.explanation, ...labels])
      checkTex(text, "exponential");
  }
  positionsOk(counts, "exponential");
  assert.ok(seen >= 30, `exponential draws ${seen}`);
  for (const count of ranks)
    assert.ok(count / seen > 0.1 && count / seen < 0.4, `constant ranks ${ranks.join("/")}`);
});

test("a shifted polynomial table is k at every zero", () => {
  const counts = [0, 0, 0, 0];
  let seen = 0;
  for (const problem of problems("transform-point")) {
    if (!problem.public.prompt.includes("Which table shows")) continue;
    seen++;
    const { correct, index } = choiceLabels(problem);
    counts[index]!++;
    const poly = /f\(x\) = ([^$]+)\$/.exec(problem.public.prompt)![1]!;
    const shift = /f\(x\) ([+-]) (\d+)\$/.exec(problem.public.prompt)!;
    const k = Number(shift[2]) * (shift[1] === "+" ? 1 : -1);
    const rows = [...correct.matchAll(/(-?\d+) & (-?\d+)/g)];
    assert.ok(rows.length >= 3);
    const fAt = (x: number) => {
      const value = Function(`x`, `"use strict"; return (${polyToJs(poly)});`)(x) as number;
      return value;
    };
    for (const row of rows) {
      const x = Number(row[1]);
      assert.ok(fAt(x) === 0, poly);
      assert.equal(Number(row[2]), k);
    }
    checkTex(problem.public.prompt, "table prompt");
    checkTex(correct, "table");
    checkTex(problem.hint, "table hint");
    for (const step of problem.explanation) checkTex(step, "table explanation");
  }
  positionsOk(counts, "table");
  assert.ok(seen >= 30, `table draws ${seen}`);
});

function polyToJs(tex: string): string {
  return tex
    .replaceAll("\\cdot", "*")
    .replaceAll("\\left", "")
    .replaceAll("\\right", "")
    .replace(/(\d)x/g, "$1*x")
    .replace(/(\d)\(/g, "$1*(")
    .replace(/\)\(/g, ")*(")
    .replace(/\)x/g, ")*x")
    .replace(/x\(/g, "x*(");
}

test("geometric lists and nth-term expressions match the ratio", () => {
  const listCounts = [0, 0, 0, 0];
  const ruleCounts = [0, 0, 0, 0];
  let lists = 0;
  let rules = 0;
  let ratio11 = 0;
  for (const problem of problems("geometric-rule-forms", "seq")) {
    const prompt = problem.public.prompt;
    if (prompt.includes("Which list gives the first four terms")) {
      lists++;
      const { correct, index } = choiceLabels(problem);
      listCounts[index]!++;
      const first = numberIn(/a_1 = ([^$]+)\$/.exec(prompt)![1]!);
      const ratio = numberIn(/a_n = ([^$]+)a_\{n-1\}/.exec(prompt)![1]!);
      if (Math.abs(ratio - 1.1) < 1e-9) ratio11++;
      const terms = correct
        .replaceAll("$", "")
        .split(",")
        .map((part) => (part.includes("frac") ? frac(part) : Number(part)));
      assert.equal(terms[0], first);
      for (let i = 1; i < 4; i++)
        assert.ok(Math.abs(terms[i]! - terms[i - 1]! * ratio) < 1e-6, correct);
      checkTex(prompt, "list prompt");
      checkTex(correct, "list");
    } else if (prompt.includes("Which expression gives term")) {
      rules++;
      const { correct, index, labels } = choiceLabels(problem);
      ruleCounts[index]!++;
      const shown = [...prompt.matchAll(/\$([^$]+)\$/g)]
        .map((m) => m[1]!)
        .filter((part) => part !== "n" && !part.startsWith("n "))
        .map((part) => (part.includes("frac") ? frac(part) : Number(part)));
      assert.equal(shown.length, 4);
      const ratio = shown[1]! / shown[0]!;
      const powers = labels.filter((label) => label.includes("^{n-1}"));
      assert.equal(powers.length, 2, labels.join(" | "));
      const value = evalExpr(correct, 3);
      assert.ok(Math.abs(value - shown[0]! * ratio ** 2) < 1e-6, correct);
      checkTex(prompt, "rule prompt");
      for (const label of labels) checkTex(label, "rule choice");
    }
  }
  positionsOk(listCounts, "first four terms");
  positionsOk(ruleCounts, "nth term");
  assert.ok(lists >= 30 && rules >= 30, `lists ${lists}, rules ${rules}`);
  assert.ok(ratio11 >= 5, `ratio 1.1 appeared ${ratio11} times`);
});

function numberIn(text: string): number {
  const trimmed = text.trim();
  const match = /\\frac\{(\d+)\}\{(\d+)\}/.exec(trimmed);
  if (!match) return Number(trimmed);
  const sign = trimmed.startsWith("-") ? -1 : 1;
  return (sign * Number(match[1])) / Number(match[2]);
}

function frac(text: string): number {
  return numberIn(text);
}

function evalExpr(label: string, n: number): number {
  const tex = label.replaceAll("$", "");
  const js = tex
    .replace(/\\left|\\right/g, "")
    .replace(/\\frac\{(-?\d+)\}\{(\d+)\}/g, "($1/$2)")
    .replaceAll("\\cdot", "*")
    .replace(/(\d)\(/g, "$1*(")
    .replace(/\)\(/g, ")*(")
    .replace(/\^\{([^}]+)\}/g, "**($1)");
  return Function("n", `"use strict"; return (${js});`)(n) as number;
}
