import assert from "node:assert/strict";
import test from "node:test";
import katex from "katex";
import { generateProblem, gradeAnswer } from "../src/math/engine";

const texOf = (text: string) => {
  for (const match of text.matchAll(/\$([^$]+)\$/g))
    katex.renderToString(match[1]!, { throwOnError: true });
};

function value(tex: string, env: Record<string, number>): number {
  let js = tex
    .replaceAll("$", "")
    .replaceAll(" ", "")
    .replace(/\\left/g, "")
    .replace(/\\right/g, "")
    .replace(/\^\{(\d+)\}/g, "**$1");
  for (let i = 0; i < 6; i++)
    js = js.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)");
  js = js
    .replace(/\\sqrt\{([^{}]+)\}/g, "Math.sqrt($1)")
    .replace(/([0-9a-z)])\(/g, "$1*(")
    .replace(/(\d)([a-z])/g, "$1*$2")
    .replace(/([uvwxytn])(?=[uvwxytn])/g, "$1*");
  const names = Object.keys(env);
  return new Function(...names, `return ${js};`)(
    ...names.map((name) => env[name]!),
  ) as number;
}

/** Solve the displayed equation. The choice labels are not used. */
function expected(prompt: string, env: Record<string, number>): number {
  const shifted = prompt.match(
    /\\frac\{(\d+)([xy])\}\{(\d+)([xy])\}=(\d+)\\sqrt\{w\+(\d+)\}/,
  );
  if (shifted) {
    const num = Number(shifted[1]);
    const top = shifted[2]!;
    const den = Number(shifted[3]);
    const bot = shifted[4]!;
    const coef = Number(shifted[5]);
    const added = Number(shifted[6]);
    assert.equal(num, den * coef);
    assert.notEqual(top, bot);
    return (env[top]! / env[bot]!) ** 2 - added;
  }
  const inside = prompt.match(/u=(\d+)\\sqrt\{\\frac\{v\}\{w\}\}/);
  if (inside) {
    const c = Number(inside[1]);
    return (env.w! * env.u! ** 2) / c ** 2;
  }
  const outside = prompt.match(/u=\\frac\{(\d+)\\sqrt\{v\}\}\{w\}/);
  if (outside) {
    const c = Number(outside[1]);
    return (env.u! ** 2 * env.w! ** 2) / c ** 2;
  }
  const coefIn = prompt.match(/u=\\frac\{\\sqrt\{(\d+)v\}\}\{w\}/);
  if (coefIn) {
    const c = Number(coefIn[1]);
    return (env.u! ** 2 * env.w! ** 2) / c;
  }
  const isolated = prompt.match(
    /\\frac\{(\d+)\}\{n\}=\\frac\{(\d+)\}\{t\}([+-])\\frac\{\2\}\{w\}/,
  );
  // C/n - A/t = -A/w is C/n = A/t - A/w; C/n - A/t = A/w is a sum.
  const moved = prompt.match(
    /\\frac\{(\d+)\}\{n\}-\\frac\{(\d+)\}\{t\}=(-?)\\frac\{\2\}\{w\}/,
  );
  const recip = isolated ?? moved;
  assert.ok(recip, prompt);
  const whole = Number(recip![1]);
  const part = Number(recip![2]);
  const plus = isolated ? isolated[3] === "+" : moved![3] === "";
  const denom = plus ? env.w! + env.t! : env.w! - env.t!;
  assert.equal(whole % part, 0);
  assert.ok(whole / part >= 2);
  return ((whole / part) * env.t! * env.w!) / denom;
}

test("radical and reciprocal formulas have one correct expression over 200 draws each", () => {
  for (const task of ["radical", "reciprocal"] as const) {
    const slot = [0, 0, 0, 0];
    let seen = 0;
    let shifted = 0;
    let pure = 0;
    let sums = 0;
    let products = 0;
    let binomials = 0;
    let movedTerms = 0;
    for (let i = 0; seen < 200 && i < 900; i++) {
      const problem = generateProblem(
        "nonlinear-formula-isolate",
        `${task}-seed:${i}`,
      );
      if (problem.variant?.axes?.task !== task) continue;
      seen++;
      const options =
        problem.public.response.kind === "choice"
          ? problem.public.response.options
          : [];
      assert.equal(new Set(options.map((o) => o.label)).size, 4);
      const prompt = problem.public.prompt;
      const asksW = prompt.includes("equals $w$");
      const env: Record<string, number> = task === "reciprocal"
        ? prompt.includes("w>t")
          ? { n: 1, t: 2, w: 7 }
          : { n: 1, t: 3, w: 4 }
        : asksW
          ? { w: 1, x: 9, y: 4 }
          : { u: 6, v: 5, w: 2 };
      if (task === "reciprocal") {
        if (!prompt.includes("w>t")) sums++;
        if (/\{n\}-\\frac/.test(prompt)) movedTerms++;
        assert.equal(options.filter((o) => o.label.includes("\\frac")).length, 3);
        const correct = options.find((o) => o.id === problem.answer)!;
        const denom = /\\frac\{[^{}]+\}\{([^{}]+)\}/.exec(correct.label)?.[1];
        assert.ok(denom);
        assert.equal(
          options.filter(
            (o) => o.id !== problem.answer && o.label.includes(`}{${denom}}`),
          ).length,
          1,
          correct.label,
        );
        if (options.some((o) => /\$\d+tw\$/.test(o.label))) products++;
        if (options.some((o) => /\$\d+\((?:t-w|w\+t)\)\$/.test(o.label)))
          binomials++;
      } else if (asksW) {
        shifted++;
        assert.equal(options.filter((o) => o.label.includes("\\sqrt")).length, 2);
        assert.equal(options.filter((o) => o.label.includes("^{2}")).length, 2);
      } else {
        pure++;
      }
      const want = expected(prompt, env);
      const vals = options.map((o) => value(o.label, env));
      const hits = vals
        .map((v, index) => ({ v, index }))
        .filter((row) => Math.abs(row.v - want) < 1e-6);
      assert.equal(hits.length, 1, prompt);
      assert.equal(options[hits[0]!.index]!.id, problem.answer);
      assert.equal(gradeAnswer(problem, problem.answer), true);
      texOf(prompt);
      texOf(problem.hint);
      texOf(problem.explanation.join(" "));
      for (const option of options) texOf(option.label);
      // A value and its opposite are not both offered.
      assert.equal(
        vals.filter((v) => Math.abs(v + want) < 1e-6 && Math.abs(v - want) > 1e-6)
          .length,
        0,
        prompt,
      );
      slot[hits[0]!.index]!++;
    }
    assert.equal(seen, 200);
    if (task === "radical") {
      assert.ok(shifted >= 40, `shifted ${shifted}`);
      assert.ok(pure >= 40, `pure ${pure}`);
    } else {
      assert.ok(sums >= 40, `sums ${sums}`);
      assert.ok(200 - sums >= 40);
      assert.ok(products >= 40, `products ${products}`);
      assert.ok(binomials >= 40, `binomials ${binomials}`);
      assert.ok(movedTerms >= 40 && movedTerms <= 160, `moved ${movedTerms}`);
    }
    for (const count of slot)
      assert.ok(count / 200 < 0.45 && count > 0, slot.join(","));
  }
});

test("version 1 still isolates a squared quantity", () => {
  for (let i = 0; i < 20; i++) {
    const problem = generateProblem("nonlinear-formula-isolate", `sq:${i}`, 1);
    assert.equal(problem.public.templateVersion, 1);
    assert.equal(problem.variant, undefined);
    assert.match(problem.public.prompt, /circle|cylinder|Kinetic energy/);
  }
});

test("acceptance formulas", () => {
  const n = ((15 / 3) * 2 * 7) / (7 - 2);
  assert.equal(n, 14);
  assert.ok(Math.abs(15 / n - (3 / 2 - 3 / 7)) < 1e-12);
  const sum = ((8 / 2) * 3 * 5) / (5 + 3);
  assert.ok(Math.abs(8 / sum - (2 / 3 + 2 / 5)) < 1e-12);
  const v = (2 * 6 * 6) / 25;
  assert.ok(Math.abs(5 * Math.sqrt(v / 2) - 6) < 1e-12);
  assert.notEqual((2 * 6) / 5, v);
  assert.notEqual(25 * 2 * 36, v);
  assert.notEqual(36 / (25 * 2), v);
});
