import assert from "node:assert/strict";
import test from "node:test";
import katex from "katex";
import { generateProblem, gradeAnswer } from "../src/math/engine";

const texOf = (text: string) => {
  for (const match of text.matchAll(/\$([^$]+)\$/g))
    katex.renderToString(match[1]!, { throwOnError: true });
};

function ruleValue(prompt: string): number {
  const found = prompt.match(
    /\$f\(x\)=(.+?)\$\. What is \$f(?:\\left)?\((.+?)(?:\\right)?\)\$\?$/,
  );
  assert.ok(found, prompt);
  const at = (tex: string, x: number) => {
    let js = tex.replaceAll(" ", "").replace(/\\left/g, "").replace(/\\right/g, "");
    js = js.replace(/\^\{(\d+)\}/g, "**$1");
    for (let i = 0; i < 6; i++)
      js = js.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)");
    js = js
      .replace(/(\d)\\sqrt\{([^{}]+)\}/g, "$1*Math.sqrt($2)")
      .replace(/\\sqrt\{([^{}]+)\}/g, "Math.sqrt($1)")
      .replace(/\{,\}/g, "")
      .replace(/(\d)\(/g, "$1*(")
      .replace(/\)\(/g, ")*(")
      .replace(/(\d)x/g, "$1*x");
    while (js.includes("**")) {
      const atPow = js.lastIndexOf("**");
      const exp = /^\d+/.exec(js.slice(atPow + 2))![0];
      let i = atPow - 1;
      if (js[i] === ")") {
        let depth = 1;
        i--;
        while (depth) {
          if (js[i] === ")") depth++;
          else if (js[i] === "(") depth--;
          i--;
        }
        i++;
      } else {
        while (i >= 0 && /[a-z0-9.]/.test(js[i]!)) i--;
        i++;
      }
      const base = js.slice(i, atPow);
      js = `${js.slice(0, i)}Math.pow(${base},${exp})${js.slice(atPow + 2 + exp.length)}`;
    }
    return Function("x", `return ${js};`)(x) as number;
  };
  return at(found![1]!, at(found![2]!, 0));
}

function echoes(prompt: string, problem: ReturnType<typeof generateProblem>) {
  const tokens = new Set<string>();
  for (const match of prompt.matchAll(/\\frac\{([+-]?\d+)\}\{([+-]?\d+)\}/g)) {
    tokens.add(`${match[1]}/${match[2]}`);
    tokens.add(match[1]!);
    tokens.add(match[2]!);
  }
  const stripped = prompt.replace(/\\frac\{[+-]?\d+\}\{[+-]?\d+\}/g, " ");
  for (const match of stripped.matchAll(/-?\d+/g)) tokens.add(match[0]!);
  return [...tokens].some((token) => gradeAnswer(problem, token));
}

function terminatingDecimal(answer: string): string | null {
  const [rawN, rawD] = answer.split("/");
  const n = Number(rawN);
  let d = Number(rawD ?? 1);
  if (!Number.isInteger(n) || !Number.isInteger(d) || d === 1) return null;
  let num = n;
  let places = 0;
  while (d % 2 === 0) {
    d /= 2;
    num *= 5;
    places++;
  }
  while (d % 5 === 0) {
    d /= 5;
    num *= 2;
    places++;
  }
  if (d !== 1) return null;
  const sign = num < 0 ? "-" : "";
  const body = String(Math.abs(num)).padStart(places + 1, "0");
  return `${sign}${body.slice(0, body.length - places)}.${body.slice(body.length - places)}`;
}

test("nonlinear rules evaluate exactly over 200 draws of each task", () => {
  const tasks = ["vertex", "cubic", "rational", "radical"] as const;
  for (const task of tasks) {
    let seen = 0;
    const prompts = new Set<string>();
    let fractionalInputs = 0;
    let bothOrders = 0;
    let constantNumerators = 0;
    let nonintegral = 0;
    let noLinear = 0;
    let negativeInputs = 0;
    let unscaledLarge = 0;
    let shiftedRoot = 0;
    let vertexInputs = 0;
    for (let i = 0; seen < 200 && i < 1200; i++) {
      const problem = generateProblem("function-evaluation", `${task}:${i}`);
      if (problem.variant?.axes?.task !== task) continue;
      seen++;
      const prompt = problem.public.prompt;
      prompts.add(prompt);
      assert.equal(problem.public.response.kind, "fraction");
      assert.doesNotMatch(prompt, /(?<![0-9])[01]x|\^\{1\}|\\sqrt\{0(?!\d)|\+0(?!\d)/);
      texOf(prompt);
      texOf(problem.hint);
      texOf(problem.explanation.join(" "));
      const want = ruleValue(prompt);
      const [num, den] = problem.answer.split("/").map(Number);
      const got = num! / (den ?? 1);
      assert.ok(Math.abs(got - want) < 1e-6, `${prompt} -> ${problem.answer} vs ${want}`);
      assert.equal(gradeAnswer(problem, problem.answer), true);
      assert.equal(gradeAnswer(problem, `${num! * 2}/${(den ?? 1) * 2}`), true);
      assert.equal(gradeAnswer(problem, String(Math.round(want) + 3)), false);
      // At the vertex the value is the printed constant; that is the task.
      const constant = /\\right\)\^\{2\}([+-].+)\$\. What/.exec(prompt)?.[1];
      const atVertex =
        task === "vertex" &&
        constant !== undefined &&
        gradeAnswer(
          problem,
          constant.replace(/^\+/, "").replace(/\\frac\{(\d+)\}\{(\d+)\}/, "$1/$2"),
        );
      if (atVertex) vertexInputs++;
      else assert.equal(echoes(prompt, problem), false, prompt);
      const decimal = terminatingDecimal(problem.answer);
      if (decimal) assert.equal(gradeAnswer(problem, decimal), true, decimal);
      if (task === "vertex") {
        if (prompt.includes("\\frac")) fractionalInputs++;
        if (prompt.includes("-x\\right")) bothOrders++;
        assert.match(prompt, /\\left\(.+\\right\)\^\{2\}/);
      }
      if (task === "cubic") {
        if (!(prompt.split("x^{3}")[1] ?? "").includes("x")) noLinear++;
        if (prompt.includes("f(-")) negativeInputs++;
        assert.match(prompt, /x\^\{3\}/);
      }
      if (task === "rational") {
        if (/\\frac\{-?\d+\}\{/.test(prompt)) constantNumerators++;
        if (problem.answer.includes("/")) nonintegral++;
      }
      if (task === "radical") {
        if (/\\sqrt\{x\}[+-]/.test(prompt) && /\\sqrt\{x\}[+-]\d{3}/.test(prompt))
          unscaledLarge++;
        if (!/\\sqrt\{x\}/.test(prompt)) shiftedRoot++;
        assert.match(prompt, /\\sqrt\{/);
      }
    }
    assert.equal(seen, 200);
    assert.ok(prompts.size >= 150, `${task} prompts ${prompts.size}`);
    if (task === "vertex") {
      assert.ok(fractionalInputs >= 40, `fractions ${fractionalInputs}`);
      assert.ok(bothOrders >= 40, `h-x form ${bothOrders}`);
      assert.ok(vertexInputs >= 15 && vertexInputs <= 80, `at vertex ${vertexInputs}`);
    }
    if (task === "cubic") {
      assert.ok(noLinear >= 30, `no linear ${noLinear}`);
      assert.ok(negativeInputs >= 40, `negative ${negativeInputs}`);
    }
    if (task === "rational") {
      assert.ok(constantNumerators >= 20, `constant ${constantNumerators}`);
      assert.ok(nonintegral >= 40, `nonintegral ${nonintegral}`);
    }
    if (task === "radical") {
      assert.ok(unscaledLarge >= 20, `unscaled ${unscaledLarge}`);
      assert.ok(shiftedRoot >= 40, `shifted ${shiftedRoot}`);
    }
  }
});

test("version 1 still evaluates an integer quadratic", () => {
  for (let i = 0; i < 40; i++) {
    const problem = generateProblem("function-evaluation", `replay:${i}`, 1);
    assert.equal(problem.public.templateVersion, 1);
    assert.equal(problem.variant, undefined);
    assert.equal(problem.public.response.kind, "number");
    assert.match(
      problem.public.prompt,
      /^If f\(x\) = (?:[1-5])?x² \+ (?:[1-8])?x \+ \d+, what is \$f\(-?\d+\)\$\?$/,
    );
    const restored = problem.public.prompt.replace(
      /([=+−-]\s*)x(?=²|\s*[+−-]|,)/g,
      "$11x",
    );
    const n = restored.match(/-?\d+/g)!.map(Number);
    const [a, b, c, x] = n as [number, number, number, number];
    assert.equal(Number(problem.answer), a * x * x + b * x + c);
  }
});

test("acceptance values for nonlinear evaluation", () => {
  assert.equal((3 * 1 - 2) / (2 * 1 + 5), 1 / 7);
  const near = -1 / 2 - 3 / 2;
  assert.equal(2 * near * near - 5, 3);
  assert.equal(3 * (-1 - 2) ** 2 - 7, 20);
  assert.equal(2 * (-2) ** 3 - 3 * -2 + 4, -6);
  assert.equal(Math.sqrt(64) + 240, 248);
  assert.notEqual(240 + 64, 248);
  assert.notEqual(Math.sqrt(64 + 240), 248);
});
