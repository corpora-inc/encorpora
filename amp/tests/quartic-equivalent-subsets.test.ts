import assert from "node:assert/strict";
import test from "node:test";
import { generateProblem, gradeAnswer } from "../src/math/engine";

/** Value of a x^4 + b x^2 at an integer, from the printed TeX. */
function quarticAt(tex: string, x: number): number {
  const js = tex
    .replaceAll(" ", "")
    .replace(/\\frac\{(-?\d+)\}\{(\d+)\}/g, "($1/$2)")
    .replace(/(\d)x/g, "$1*x")
    .replace(/x\^\{(\d+)\}/g, "x**$1")
    .replace(/([0-9x)])\(/g, "$1*(");
  return new Function("x", `return ${js};`)(x) as number;
}

test("quartic subset choices match the polynomial over 200 draws", () => {
  const slot = [0, 0, 0, 0];
  const sizes = new Map<number, number>();
  let seen = 0;
  for (let i = 0; seen < 200 && i < 800; i++) {
    const problem = generateProblem("quartic-factored-form", `subset:${i}`);
    if (problem.variant?.axes?.task !== "subset") continue;
    seen++;
    const prompt = problem.public.prompt;
    const expr = prompt.match(/equivalent to \$([^$]+)\$/)![1]!;
    const rows = [...prompt.matchAll(/\n(IV|III|II|I)\. \$([^$]+)\$/g)];
    assert.equal(rows.length, 4);
    const truth = new Set<string>();
    for (const row of rows) {
      let same = true;
      for (const x of [2, 3, 5, 7])
        if (Math.abs(quarticAt(expr, x) - quarticAt(row[2]!, x)) > 1e-6)
          same = false;
      if (same) truth.add(row[1]!);
    }
    assert.ok(truth.size === 2 || truth.size === 3);
    const options =
      problem.public.response.kind === "choice"
        ? problem.public.response.options
        : [];
    assert.equal(new Set(options.map((o) => o.label)).size, 4);
    const key = options.find((o) => o.id === problem.answer)!.label;
    const picked = new Set(key.match(/IV|III|II|I/g));
    assert.deepEqual(picked, truth);
    assert.equal(gradeAnswer(problem, problem.answer), true);
    slot[options.findIndex((o) => o.id === problem.answer)]!++;
    sizes.set(truth.size, (sizes.get(truth.size) ?? 0) + 1);
    assert.ok(prompt.includes("\\frac"), "fractional factor");
  }
  assert.equal(seen, 200);
  assert.ok((sizes.get(2) ?? 0) > 40 && (sizes.get(3) ?? 0) > 40);
  for (const count of slot) assert.ok(count / 200 < 0.45 && count > 0);
});

test("version 1 quartic factoring keeps the single-expression task", () => {
  for (let i = 0; i < 20; i++) {
    const problem = generateProblem("quartic-factored-form", `legacy:${i}`, 1);
    assert.equal(problem.public.templateVersion, 1);
    assert.equal(problem.variant?.axes?.task, undefined);
    assert.match(
      problem.public.prompt,
      /^Which expression is equivalent to \$/,
    );
  }
});
