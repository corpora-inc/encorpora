import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { generateProblem } from "../src/math/engine";
import { random } from "../src/math/distribution-practice";
import { coarsePairProblem } from "../src/math/num-seven-gap";

const frac = (label: string) =>
  [...label.matchAll(/\\frac\{(\d+)\}\{(\d+)\}/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);
const value = (n: number, d: number) => n / d;

test("coarse pairs name the marked point, and only that pair does", () => {
  const lines: [number, number][] = [
    [3, 1],
    [3, 2],
    [4, 1],
    [4, 3],
    [5, 2],
    [5, 3],
  ];
  const slots = [0, 0, 0, 0];
  for (let i = 0; i < 200; i++) {
    const [d, p] = lines[i % lines.length]!;
    const problem = coarsePairProblem(
      random("coarse-check", `seed-${i}`),
      d,
      p,
      `coarse-${i}`,
    );
    const response = problem.public.response;
    assert.equal(response.kind, "choice");
    if (response.kind !== "choice") continue;
    const labels = response.options.map((o) => o.label);
    assert.equal(new Set(labels).size, 4);
    const keyed = response.options.find((o) => o.id === problem.answer)!;
    slots["abcd".indexOf(problem.answer.slice(-1))]!++;
    const parts = frac(keyed.label);
    assert.equal(parts.length, 2);
    for (const [n, den] of parts) assert.equal(value(n!, den!), p / d);
    const written = new Set(parts.map(([n, den]) => `${n}/${den}`));
    assert.ok(written.has(`${p}/${d}`));
    assert.ok(written.has(`${2 * p}/${2 * d}`));
    for (const option of response.options) {
      if (option.id === problem.answer) continue;
      const wrong = frac(option.label);
      assert.equal(wrong.length, 2);
      assert.ok(
        wrong.some(([n, den]) => value(n!, den!) !== p / d),
        option.label,
      );
      assert.ok(problem.choiceFeedback?.[option.id]?.length);
    }
  }
  for (const count of slots)
    assert.ok(count > 200 * 0.15 && count < 200 * 0.4, `${slots}`);
});

test("a line in thirds offers the doubled name and the three miscounts", () => {
  const problem = coarsePairProblem(
    random("coarse-fixed", "thirds"),
    3,
    2,
    "thirds",
  );
  const response = problem.public.response;
  assert.equal(response.kind, "choice");
  if (response.kind !== "choice") return;
  const labels = response.options.map((o) => o.label).sort();
  assert.deepEqual(labels, [
    "$\\frac{1}{3}$ and $\\frac{2}{3}$",
    "$\\frac{2}{3}$ and $\\frac{4}{6}$",
    "$\\frac{2}{4}$ and $\\frac{3}{4}$",
    "$\\frac{3}{4}$ and $\\frac{6}{8}$",
  ]);
  const keyed = response.options.find((o) => o.id === problem.answer)!;
  assert.equal(keyed.label, "$\\frac{2}{3}$ and $\\frac{4}{6}$");
});

test("stored fraction-line names reprint before the pair task", () => {
  const before = JSON.parse(readFileSync("/tmp/num7-before.json", "utf8")) as {
    "fraction-line-names-select": { rows: Record<string, string[]> };
  };
  for (const version of ["1", "2"]) {
    const rows = before["fraction-line-names-select"].rows[version]!;
    for (let i = 0; i < rows.length; i++) {
      const problem = generateProblem(
        "fraction-line-names-select",
        `replay-${i}`,
        Number(version),
      );
      assert.equal(problem.public.response.kind, "multi-select");
      assert.equal(
        createHash("sha256").update(JSON.stringify(problem)).digest("hex"),
        rows[i],
        `v${version} replay-${i}`,
      );
    }
  }
});
