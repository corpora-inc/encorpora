import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import test from "node:test";
import katex from "katex";
import { generateProblem, generateProblemFor, gradeAnswer } from "../src/math/engine";
import { rational } from "../src/math/distribution-practice";
import type { StructuredWorkResponse } from "../src/math/structured-work";

const storedId = (templateId: string, seed: string) =>
  createHash("sha256")
    .update(JSON.stringify([templateId, 1, seed]))
    .digest("hex");

const sentences = (text: string) =>
  text
    .replace(/\$[^$]*\$/g, " ")
    .split(/(?<=[.?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

const words = (sentence: string) =>
  sentence.replace(/[“”".,:;]/g, "").split(/\s+/).filter(Boolean);

function assertReadable(where: string, text: string) {
  katex.renderToString;
  for (const math of text.matchAll(/(?<!\\)\$([^$]+)\$/g))
    katex.renderToString(math[1]!, { throwOnError: true });
  for (const sentence of sentences(text)) {
    const count = words(sentence).length;
    assert.ok(count <= 35, `${where} has ${count} words: ${sentence}`);
  }
  const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
  for (const frac of text.matchAll(/\\frac\{(\d+)\}\{(\d+)\}/g))
    assert.equal(g(Number(frac[1]), Number(frac[2])), 1, `${where} ${frac[0]}`);
}

test("version 1 reprints the coupon story and the linear substitution", () => {
  for (let i = 0; i < 40; i++) {
    const seed = `precheck:${i}`;
    const box = generateProblem("show-work-box-cost", seed, 1);
    assert.equal(box.public.templateVersion, 1);
    assert.equal(box.public.id, storedId("show-work-box-cost", seed));
    assert.match(box.public.prompt, /sells .+ for .+ dollars? each/);
    assert.equal(box.variant?.axes?.task, undefined);
    const linear = generateProblem("substitute-linear-expression", seed, 1);
    assert.equal(linear.public.templateVersion, 1);
    assert.equal(linear.public.id, storedId("substitute-linear-expression", seed));
    assert.match(linear.public.prompt, /^Find the value of .+ when x = /);
    assert.equal(linear.variant, undefined);
    assert.equal(linear.public.response.kind, "fraction");
  }
});

const phraseValue = (label: string): { value: string; variable: string } => {
  const text = label.replace(/\$([a-z])\$/g, "$1");
  const letter = "[npxy]";
  const number = "(?:[2-9]|1[0-2])";
  const take = (pattern: RegExp, value: (...m: string[]) => string, variable: number) => {
    const found = pattern.exec(text);
    if (!found) return null;
    return { value: value(...found.slice(1)), variable: found[variable]! };
  };
  return (
    take(new RegExp(`^Subtract (${letter}) from (${number})$`), (v, n) => `${n}-${v}`, 1) ??
    take(new RegExp(`^(${number}) less than (${letter})$`), (n, v) => `${v}-${n}`, 2) ??
    take(new RegExp(`^The quotient of (${letter}) and (${number})$`), (v, n) => `${v}/${n}`, 1) ??
    take(new RegExp(`^The quotient of (${number}) and (${letter})$`), (n, v) => `${n}/${v}`, 2) ??
    take(new RegExp(`^The sum of (${letter}) and (${number})$`), (v, n) => `${v}+${n}`, 1) ??
    take(new RegExp(`^The product of (${number}) and (${letter})$`), (n, v) => `${n}${v}`, 2) ??
    take(new RegExp(`^Twice the sum of (${letter}) and (${number})$`), (v, n) => `2(${v}+${n})`, 1) ??
    take(new RegExp(`^Half the sum of (${letter}) and (${number})$`), (v, n) => `(${v}+${n})/2`, 1) ??
    take(
      new RegExp(`^(${number}) times the difference of (${letter}) and (${number})$`),
      (k, v, n) => `${k}(${v}-${n})`,
      2,
    ) ??
    take(
      new RegExp(`^(${number}) times the sum of (${letter}) and (${number})$`),
      (k, v, n) => `${k}(${v}+${n})`,
      2,
    ) ??
    take(
      new RegExp(`^Divide the difference of (${letter}) and (${number}) by (${number})$`),
      (v, n, k) => `(${v}-${n})/${k}`,
      1,
    ) ??
    take(
      new RegExp(`^(${number}) more than (${number}) times (${letter})$`),
      (n, k, v) => `${k}${v}+${n}`,
      3,
    ) ??
    assert.fail(`Unread phrase ${label}`)
  );
};

const isGrouped = (label: string) =>
  /^(Twice the sum|Half the sum|Divide the difference|\$?\d+\$? times the )/.test(
    label.replace(/\$([a-z])\$/g, "$1"),
  ) || /\d+ times the (sum|difference)/.test(label);
const isOrderSensitive = (label: string) =>
  /^(Subtract |The quotient|Divide the difference)/.test(
    label.replace(/\$([a-z])\$/g, "$1"),
  ) || / less than | more than /.test(label);

test("operation phrases translate three phrases and grade equivalent forms only", () => {
  const groupedAt = new Set<number>();
  const firstLetters = new Set<string>();
  let seen = 0;
  for (let i = 0; seen < 200 && i < 2000; i++) {
    const problem = generateProblem("show-work-box-cost", `phrase:${i}`);
    if (problem.variant?.axes?.task !== "operation-phrases") continue;
    seen++;
    const response = problem.public.response as StructuredWorkResponse;
    assert.equal(response.mode, "build");
    assert.equal(response.rows.length, 3);
    assert.match(problem.public.prompt, /^Write an expression for each phrase\. /);
    const quotient = response.rows.some((row) => row.label!.startsWith("The quotient"));
    assert.equal(/Quotient means the result of division/.test(problem.hint), quotient, problem.hint);
    const named = /In “(.+?)”/.exec(problem.hint)?.[1];
    assert.ok(named && isOrderSensitive(named), problem.hint);
    const rows = response.rows.map((row) => phraseValue(row.label!));
    assert.equal(new Set(rows.map((row) => row.variable)).size, 3);
    assert.ok(response.rows.some((row) => isGrouped(row.label!)));
    assert.ok(response.rows.some((row) => isOrderSensitive(row.label!)));
    groupedAt.add(response.rows.findIndex((row) => isGrouped(row.label!)));
    firstLetters.add(rows[0]!.variable);
    assert.equal(gradeAnswer(problem, problem.answer), true);
    const entered = JSON.parse(problem.answer) as string[][];
    rows.forEach((row, index) => {
      assert.equal(entered[index]![0], row.value);
      const field = response.rows[index]!.fields[0]!;
      assert.deepEqual(field.kind === "expression" ? field.variables : [], [row.variable]);
    });
    const swapped = entered.map((cell, index) => {
      if (index !== 0) return cell;
      const row = rows[0]!;
      if (row.value.includes("-") && !row.value.includes("(") && !row.value.includes("/")) {
        const [left, right] = row.value.split("-");
        return [`${right}-${left}`];
      }
      if (row.value.includes("/")) {
        const [left, right] = row.value.split("/");
        return [`${right}/${left}`];
      }
      return [`${row.variable}+1`];
    });
    assert.equal(gradeAnswer(problem, JSON.stringify(swapped)), false);
    const foreign = entered.map((cell, index) =>
      index === 0 ? [cell[0]!.replaceAll(rows[0]!.variable, "z")] : cell,
    );
    assert.equal(gradeAnswer(problem, JSON.stringify(foreign)), false);
    const equation = entered.map((cell, index) =>
      index === 0 ? [`${cell[0]}=0`] : cell,
    );
    assert.equal(gradeAnswer(problem, JSON.stringify(equation)), false);
    for (const text of [problem.public.prompt, problem.hint, ...problem.explanation, ...response.rows.map((row) => row.label!)])
      assertReadable(`phrase ${i}`, text);
  }
  assert.equal(seen, 200);
  assert.ok(groupedAt.size >= 2, `grouped phrase stayed in ${[...groupedAt]}`);
  assert.ok(firstLetters.size >= 2, `first letter stayed ${[...firstLetters]}`);
});

test("a phrase accepts a reordered sum and an expanded product, and rejects the reversed difference", () => {
  let checked = 0;
  for (let i = 0; checked < 30 && i < 400; i++) {
    const problem = generateProblem("show-work-box-cost", `equiv:${i}`);
    if (problem.variant?.axes?.task !== "operation-phrases") continue;
    const response = problem.public.response as StructuredWorkResponse;
    const entered = JSON.parse(problem.answer) as string[][];
    response.rows.forEach((row, index) => {
      const plain = row.label!.replace(/\$([a-z])\$/g, "$1");
      const twice = /^Twice the sum of ([npxy]) and (\d+)$/.exec(plain);
      if (twice) {
        const copy = entered.map((cell) => [...cell]);
        copy[index] = [`2*${twice[1]}+${2 * Number(twice[2])}`];
        assert.equal(gradeAnswer(problem, JSON.stringify(copy)), true, plain);
        copy[index] = [`2*${twice[1]}+${twice[2]}`];
        assert.equal(gradeAnswer(problem, JSON.stringify(copy)), false, plain);
        checked++;
      }
      const subtract = /^Subtract ([npxy]) from (\d+)$/.exec(plain);
      if (subtract) {
        const copy = entered.map((cell) => [...cell]);
        copy[index] = [`${subtract[2]}+(-${subtract[1]})`];
        assert.equal(gradeAnswer(problem, JSON.stringify(copy)), true, plain);
        checked++;
      }
    });
  }
  assert.ok(checked >= 8, `only ${checked} equivalent checks`);
});

const sideOf = (prompt: string) => {
  const fraction = /\$\\frac\{(\d+)\}\{(\d+)\}\$/.exec(prompt);
  if (fraction) return { n: Number(fraction[1]), d: Number(fraction[2]) };
  const decimal = /\$(\d+\.\d+)\$/.exec(prompt);
  if (decimal) {
    const value = decimal[1]!;
    if (value === "0.5") return { n: 1, d: 2 };
    if (value === "0.75") return { n: 3, d: 4 };
    if (value === "1.5") return { n: 3, d: 2 };
    assert.fail(value);
  }
  const whole = /side length \$(\d+)\$/.exec(prompt);
  assert.ok(whole, prompt);
  return { n: Number(whole![1]), d: 1 };
};

test("cube and pricing formulas evaluate the power before the other operations", () => {
  const tasks = ["cube-volume", "cube-surface-area", "power-formula-value"] as const;
  const counts = Object.fromEntries(tasks.map((task) => [task, 0])) as Record<
    (typeof tasks)[number],
    number
  >;
  const units = new Set<string>();
  const styles = new Set<string>();
  for (let i = 0; i < 4000 && tasks.some((task) => counts[task] < 200); i++) {
    const problem = generateProblem("substitute-linear-expression", `power:${i}`);
    const task = problem.variant?.axes?.task;
    if (task !== "cube-volume" && task !== "cube-surface-area" && task !== "power-formula-value")
      continue;
    if (counts[task] >= 200) continue;
    counts[task]++;
    assert.equal(problem.public.response.kind, "fraction");
    assert.equal(gradeAnswer(problem, problem.answer), true);
    assert.equal(gradeAnswer(problem, problem.public.prompt.match(/\$(\d+(?:\.\d+)?)\$/)?.[1] ?? "0"), false);
    if (task === "power-formula-value") {
      // Soil for a cube planter (C = ps^3) or paint for a cube box (C = 6ps^2).
      const prompt = problem.public.prompt;
      const found = /costs (\d+(?:\.\d\d)?) dollars per (cubic|square) foot/.exec(prompt);
      assert.ok(found, prompt);
      const cubic = found![2] === "cubic";
      assert.ok(prompt.includes(cubic ? "$C=ps^{3}$" : "$C=6ps^{2}$"), prompt);
      assert.ok(cubic ? /cube-shaped planter/.test(prompt) : /six faces of a cube-shaped box/.test(prompt));
      const priceCents = Math.round(Number(found![1]) * 100);
      const side = sideOf(prompt);
      assert.match(prompt, side.n > side.d ? /\$ feet\.$/ : /\$ foot\.$/);
      const top = cubic ? priceCents * side.n ** 3 : 6 * priceCents * side.n ** 2;
      const bottom = cubic ? side.d ** 3 : side.d ** 2;
      assert.equal(top % bottom, 0, `not whole cents: ${prompt}`);
      const cents = top / bottom;
      assert.ok(cents >= 100 && cents <= 20000, `${cents} cents: ${prompt}`);
      assert.equal(Number(problem.answer), cents / 100);
      assert.match(problem.answer, /^\d+(\.\d\d?)?$/);
      assert.equal(gradeAnswer(problem, (cents / 100).toFixed(2)), true);
      assert.equal(problem.public.response.label, "Cost in dollars");
      // The coefficient inside the power, or a missing power, gives another value.
      const s = side.n / side.d;
      const p = priceCents / 100;
      const wrong = cubic ? [(p * s) ** 3, 3 * p * s, p * s * s] : [p * (6 * s) ** 2, 6 * p * s, 6 * p * s ** 3];
      for (const value of wrong) assert.ok(Math.abs(value - cents / 100) > 1e-9, prompt);
      for (const shown of [found![1], cubic ? "3" : "6", "2"])
        assert.equal(gradeAnswer(problem, shown), false, `${shown} echoes ${problem.answer}`);
      assert.equal(gradeAnswer(problem, rational(side.n, side.d)), false);
      assert.match(
        problem.explanation.at(-1)!,
        new RegExp(`costs ${(cents / 100).toFixed(cents % 100 ? 2 : 0).replace(".", "\\.")} dollars?\\.$`),
      );
    } else {
      const side = sideOf(problem.public.prompt);
      const key = task === "cube-volume"
        ? rational(side.n ** 3, side.d ** 3)
        : rational(6 * side.n ** 2, side.d ** 2);
      assert.equal(problem.answer, key);
      if (task === "cube-volume") {
        assert.notEqual(rational(3 * side.n, side.d), key);
        assert.notEqual(rational(side.n ** 2, side.d ** 2), key);
        if (side.d !== 1) assert.notEqual(rational(side.n ** 3, side.d), key);
      }
      if (task === "cube-surface-area") {
        assert.notEqual(rational(36 * side.n ** 2, side.d ** 2), key);
        assert.notEqual(rational(6 * side.n, side.d), key);
        assert.notEqual(rational(6 * side.n ** 3, side.d ** 3), key);
        assert.equal(gradeAnswer(problem, "6"), false);
      }
      assert.equal(gradeAnswer(problem, rational(side.n, side.d)), false);
      assert.equal(gradeAnswer(problem, task === "cube-volume" ? "3" : "2"), false);
      units.add(problem.public.prompt.match(/cubic \w+|square \w+/)![0]);
      styles.add(side.d === 1 ? "whole" : problem.public.prompt.includes("\\frac") ? "fraction" : "decimal");
      const equivalent = key.includes("/") ? `0${key.replace("/", ".")}` : `${key}.0`;
      if (!key.includes("/")) assert.equal(gradeAnswer(problem, `${key}.0`), true);
      else {
        const [num, den] = key.split("/").map(Number) as [number, number];
        assert.equal(gradeAnswer(problem, `${num * 2}/${den * 2}`), true);
        const decimals = (num / den).toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
        if (/^\d+\.\d+$/.test(decimals))
          assert.equal(gradeAnswer(problem, decimals), true, decimals);
      }
      void equivalent;
    }
    for (const text of [problem.public.prompt, problem.hint, ...problem.explanation]) {
      assertReadable(`${task} ${i}`, text);
      for (const frac of text.matchAll(/\\frac\{(\d+)\}\{(\d+)\}/g)) {
        const n = Number(frac[1]);
        const d = Number(frac[2]);
        const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
        assert.equal(g(n, d), 1, `${task} unreduced ${frac[0]}`);
      }
    }
  }
  for (const task of tasks) assert.equal(counts[task], 200, task);
  assert.ok(units.size >= 2, [...units].join(","));
  assert.ok(styles.has("fraction") && styles.has("decimal") && styles.has("whole"));
});

test("a client without structured work still receives the coupon problem", () => {
  let seed = "";
  for (let i = 0; i < 40; i++) {
    const problem = generateProblem("show-work-box-cost", `fallback:${i}`);
    if (problem.variant?.axes?.task === "operation-phrases") {
      seed = `fallback:${i}`;
      break;
    }
  }
  assert.ok(seed);
  const served = generateProblemFor("show-work-box-cost", seed, [], undefined, []);
  assert.match(served.public.prompt, /sells .+ for /);
  assert.equal(served.public.templateVersion, 1);
});

test("the algebra and structured-work oracles agree on the new tasks", () => {
  const cases = [];
  const want = { "operation-phrases": 12, "cube-volume": 8, "cube-surface-area": 8, "power-formula-value": 8 };
  const got: Record<string, number> = {};
  for (let i = 0; i < 300 && Object.entries(want).some(([task, n]) => (got[task] ?? 0) < n); i++) {
    for (const [id, task] of [
      ["show-work-box-cost", "operation-phrases"],
      ["substitute-linear-expression", "cube-volume"],
      ["substitute-linear-expression", "cube-surface-area"],
      ["substitute-linear-expression", "power-formula-value"],
    ] as const) {
      if ((got[task] ?? 0) >= want[task]) continue;
      const problem = generateProblem(id, `oracle:${task}:${i}`);
      if (problem.variant?.axes?.task !== task) continue;
      got[task] = (got[task] ?? 0) + 1;
      cases.push(problem);
    }
  }
  const result = spawnSync(
    "python3",
    [
      "-c",
      `import json,sys
sys.path.insert(0,'scripts')
import algebra_math_oracle as algebra
import structured_work_math_oracle as work
algebra.review_algebra_fixtures()
for problem in json.load(sys.stdin):
    template = problem['public']['templateId']
    if template == 'show-work-box-cost':
        assert work.review_problem(problem) == problem['answer'], problem['public']['prompt']
    else:
        assert algebra.solve_algebra(problem['public']) == algebra.fraction(problem['answer'].replace('−','-'))
print('oracle-ok')
`,
    ],
    {
      input: JSON.stringify(cases),
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /oracle-ok/);
});
