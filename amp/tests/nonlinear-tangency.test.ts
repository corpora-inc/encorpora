import assert from "node:assert/strict";
import test from "node:test";
import katex from "katex";
import { generateProblem, gradeAnswer, normalizeAnswer } from "../src/math/engine";
import { nonlinearSystemCase } from "../src/math/nonlinear-system-practice";
import {
  fixedHint,
  revealsAnswer,
  sample,
  unnamedGivens,
} from "./fixtures/hint-rules";

/** Independent arithmetic, not the generator's helpers. */
function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
}
function rat(n: number, d = 1) {
  if (d < 0) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}
const key = (v: { n: number; d: number }) => (v.d === 1 ? `${v.n}` : `${v.n}/${v.d}`);
const add = (a: { n: number; d: number }, b: { n: number; d: number }) =>
  rat(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: { n: number; d: number }, b: { n: number; d: number }) =>
  rat(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a: { n: number; d: number }, b: { n: number; d: number }) =>
  rat(a.n * b.n, a.d * b.d);
const div = (a: { n: number; d: number }, b: { n: number; d: number }) =>
  rat(a.n * b.d, a.d * b.n);
function leastAbove(v: { n: number; d: number }) {
  const floor =
    v.n >= 0 ? Math.floor(v.n / v.d) : -Math.ceil(-v.n / v.d);
  return rat(floor + 1);
}

function parsePoly(raw: string) {
  const text = raw.replaceAll("−", "-").replaceAll(" ", "");
  const parts = text.match(/[+-]?(?:\d*x(?:\^2)?|\d+)/g) ?? [];
  assert.equal(parts.join(""), text, raw);
  let a = 0,
    b = 0,
    c = 0;
  for (const term of parts) {
    const power = term.endsWith("x^2") ? 2 : term.endsWith("x") ? 1 : 0;
    const coef = power ? term.slice(0, term.indexOf("x")) : term;
    const n = coef === "" || coef === "+" ? 1 : coef === "-" ? -1 : Number(coef);
    if (power === 2) a += n;
    else if (power === 1) b += n;
    else c += n;
  }
  return { a, b, c };
}
function parseConst(raw: string) {
  const t = raw.replaceAll("−", "-").replaceAll(" ", "");
  if (!t.includes(".")) return rat(Number(t));
  const neg = t.startsWith("-");
  const [whole, frac] = t.replace("-", "").split(".");
  return rat((neg ? -1 : 1) * Number(whole + frac), 10 ** frac!.length);
}

function expected(prompt: string) {
  const text = prompt.replaceAll("−", "-");
  const leastK = text.match(
    /^The system is \$y = ([^$]+)\$ and \$y = ([^$]+) \+ k\$, where \$k\$ is a positive integer\. The system has no real solution\. What is the least possible value of \$k\$\?$/,
  );
  if (leastK) {
    const h = parseConst(leastK[1]!);
    const { a, b, c } = parsePoly(leastK[2]!);
    assert.ok(a > 0 && c === 0);
    return leastAbove(add(h, rat(b * b, 4 * a)));
  }
  const sloped = text.match(
    /^The system is \$y = ([^$]+)\$ and \$y = ([^$]+) \+ k\$, where \$k\$ is a constant\. The graphs meet at exactly one point\. What is (the \$x\$-coordinate of that point|the value of \$k\$)\?$/,
  );
  if (sloped) {
    const quad = parsePoly(sloped[1]!);
    const line = parsePoly(sloped[2]!);
    const x = div(rat(-(quad.b - line.b)), rat(2 * quad.a));
    return sloped[3]!.startsWith("the $x$")
      ? x
      : sub(rat(quad.c), mul(rat(quad.a), mul(x, x)));
  }
  const horizontal = text.match(
    /^The system is \$y = ([^$]+)\$ and \$y = k\$, where \$k\$ is (a constant|an integer)\. (The graphs meet at exactly one point|The system has no real solution)\. What is the (?:least possible )?value of \$k\$\?$/,
  );
  assert.ok(horizontal, prompt);
  const { a, b, c } = parsePoly(horizontal[1]!);
  const height = sub(rat(c), rat(b * b, 4 * a));
  return horizontal[3]!.startsWith("The system") ? leastAbove(height) : height;
}

function shownTokens(prompt: string) {
  const plain = prompt.replaceAll("−", "-").replace(/\$/g, "");
  return [...plain.matchAll(/(?<![\w.])[-+]?\d+(?:\.\d+)?(?:\s*\/\s*[-+]?\d+)?(?![\w.])/g)].map(
    (m) => m[0].replace(/\s/g, ""),
  );
}

const TASKS = [
  "tangent-x",
  "tangent-k",
  "tangent-height",
  "least-height",
  "least-k",
] as const;

test("version 1 count problems keep the original question and id", () => {
  for (let i = 0; i < 40; i++) {
    const p = generateProblem("nonlinear-system-count", `replay-snap:${i}`, 1);
    assert.equal(p.public.templateVersion, 1);
    assert.equal(p.variant, undefined);
    assert.match(
      p.public.prompt,
      /How many distinct real ordered-pair solutions does the system have\?$/,
    );
    assert.equal(p.public.response.kind, "number");
    assert.equal(gradeAnswer(p, p.answer), true);
  }
});

test("each tangency task is exact, and the common wrong methods are not the key", () => {
  const got = Object.fromEntries(TASKS.map((t) => [t, 0])) as Record<
    (typeof TASKS)[number],
    number
  >;
  let wide = 0;
  let fractionalX = 0;
  let integerHeight = 0;
  let decimalLine = 0;
  let negativeAnswer = 0;
  let positiveAnswer = 0;
  for (let i = 0; i < 4000 && TASKS.some((t) => got[t] < 200); i++) {
    const built = nonlinearSystemCase("nonlinear-system-count", `tangency:${i}`);
    const task = built.problem.variant?.axes?.task;
    if (!task || task === "count" || got[task as (typeof TASKS)[number]] >= 200)
      continue;
    got[task as (typeof TASKS)[number]]++;
    assert.equal(built.tags.includes("fallback"), false, task);
    const p = generateProblem("nonlinear-system-count", `tangency:${i}`);
    assert.equal(p.answer, built.problem.answer);
    const answer = expected(p.public.prompt);
    assert.equal(normalizeAnswer(p.answer), key(answer), p.public.prompt);
    assert.equal(gradeAnswer(p, p.answer), true);
    assert.equal(gradeAnswer(p, `${answer.n * 2}/${answer.d * 2}`), true);
    if (answer.d === 1) assert.equal(gradeAnswer(p, `${answer.n}.0`), true);
    const text = p.public.prompt.replaceAll("−", "-");
    const quad = text.match(/\$y = ([^$]+)\$/);
    assert.ok(quad);
    const coeffs = parsePoly(
      task === "least-k" ? text.match(/\$y = ([^$]+) \+ k\$/)![1]! : quad[1]!,
    );
    if (Math.abs(coeffs.b) > 30 || Math.abs(coeffs.c) > 30) wide++;
    if (answer.n < 0) negativeAnswer++;
    if (answer.n > 0) positiveAnswer++;
    for (const token of shownTokens(p.public.prompt))
      assert.equal(gradeAnswer(p, token), false, `${task} echo ${token}`);
    if (task === "tangent-x" || task === "tangent-k") {
      const line = parsePoly(text.match(/\$y = ([^$]+) \+ k\$/)![1]!);
      const axis = div(rat(-coeffs.b), rat(2 * coeffs.a));
      const contact = div(rat(-(coeffs.b - line.b)), rat(2 * coeffs.a));
      assert.notEqual(key(axis), key(contact));
      assert.notEqual(contact.n, 0);
      if (contact.d !== 1) fractionalX++;
    }
    if (task === "tangent-height" || task === "least-height") {
      const height = sub(rat(coeffs.c), rat(coeffs.b * coeffs.b, 4 * coeffs.a));
      const axis = div(rat(-coeffs.b), rat(2 * coeffs.a));
      if (task === "tangent-height") assert.notEqual(key(height), key(axis));
      if (task === "least-height") {
        assert.ok(coeffs.a < 0);
        assert.notEqual(key(leastAbove(height)), key(height));
        assert.notEqual(key(leastAbove(height)), key(axis));
        if (height.d === 1) integerHeight++;
      }
    }
    if (task === "least-k") {
      if (text.includes(".")) decimalLine++;
      const h = parseConst(text.match(/\$y = ([^$]+)\$/)![1]!);
      const piece = rat(coeffs.b * coeffs.b, 4 * coeffs.a);
      assert.notEqual(key(leastAbove(piece)), key(answer));
      assert.notEqual(key(leastAbove(sub(piece, h))), key(answer));
    }
    for (const line of [p.public.prompt, p.hint, ...p.explanation]) {
      assert.equal((line.match(/\$/g) ?? []).length % 2, 0, line);
      for (const m of line.matchAll(/\$([^$]+)\$/g))
        katex.renderToString(m[1]!, { throwOnError: true });
    }
  }
  for (const task of TASKS) assert.equal(got[task], 200, task);
  assert.ok(wide > 10, `wide coefficients ${wide}`);
  assert.ok(fractionalX > 20, `fractional contact ${fractionalX}`);
  assert.ok(integerHeight > 20, `integer vertex boundary ${integerHeight}`);
  assert.ok(decimalLine > 40, `decimal lines ${decimalLine}`);
  assert.ok(negativeAnswer > 30 && positiveAnswer > 30);
});

test("spec acceptance values for tangency", () => {
  assert.equal(key(div(rat(-( -14 - 4)), rat(6))), "3");
  const x = div(rat(-(-14 - 4)), rat(6));
  assert.equal(key(sub(rat(20), mul(rat(3), mul(x, x)))), "-7");
  const eighth = sub(rat(-6), rat(49, 4 * -2));
  assert.equal(key(eighth), "1/8");
  assert.equal(key(leastAbove(eighth)), "1");
  const boundary = sub(rat(0), rat(16, 4 * -1));
  assert.equal(key(boundary), "4");
  assert.equal(key(leastAbove(boundary)), "5");
  const threshold = add(rat(-3, 2), rat(36, 4));
  assert.equal(key(leastAbove(threshold)), "8");
});

test("count hints name a given and do not state the tangency answer", () => {
  assert.equal(fixedHint("nonlinear-system-count"), false);
  assert.equal(unnamedGivens("nonlinear-system-count"), false);
  const problems = sample("nonlinear-system-count");
  for (const p of problems) assert.equal(revealsAnswer(p, false), false);
});
