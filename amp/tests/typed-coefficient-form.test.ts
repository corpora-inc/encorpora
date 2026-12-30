import { test } from "node:test";
import assert from "node:assert/strict";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import {
  checkMove,
  fieldMatches,
  type StructuredWorkResponse,
  type WorkField,
} from "../src/math/structured-work";
import { parseLine, type ParseOptions } from "../src/math/expression";

/* A coefficient times a letter is one term, with or without its sign. */

const field: WorkField = {
  kind: "expression",
  label: "Expression",
  variables: ["x"],
  powers: true,
  maxLength: 24,
};
const accepts = (typed: string, key: string) =>
  fieldMatches(
    field,
    { kind: "expression", match: "identity", expanded: true, value: key },
    typed,
  );

test("an expanded step reads 4×x² as 4x²", () => {
  for (const [typed, key] of [
    ["4×x²", "4x^2"],
    ["4*x^2", "4x^2"],
    ["4·x^2", "4x^2"],
    ["-6*x", "-6x"],
    ["−6 × x", "-6x"],
    ["9*x^2", "9x^2"],
    ["1*x", "x"],
    ["0.5*x", "0.5x"],
    [".5x", "0.5x"],
    ["2*x^3-3*x^2+4*x", "2x^3-3x^2+4x"],
    ["2x^3-3*x^2+4x", "2x^3-3x^2+4x"],
    ["8 + 3×x", "3x+8"],
  ] as const)
    assert.ok(accepts(typed, key), `${typed} is ${key}`);
});

test("a product still to be worked out is not an expanded step", () => {
  for (const [typed, key] of [
    ["2x*2x", "4x^2"],
    ["2*2*x^2", "4x^2"],
    ["2*2x^2", "4x^2"],
    ["4*x*x", "4x^2"],
    ["4x*x", "4x^2"],
    ["(2x)^2", "4x^2"],
    ["4(x^2)", "4x^2"],
    ["3*(x+2)", "3x+6"],
    ["3*x+3*2", "3x+6"],
    ["3*x+2+4", "3x+6"],
    ["2*x+x+6", "3x+6"],
    ["2*x+1*x+6", "3x+6"],
    ["3*x+6*1", "3x+6"],
    ["3*x+5+1*x^0", "3x+6"],
    ["8*x/2", "4x"],
    ["8/2*x", "4x"],
    ["4*x", "4x^2"],
    ["-4*x^2", "4x^2"],
    ["6*x", "-6x"],
    ["4*x^3", "4x^2"],
  ] as const)
    assert.equal(accepts(typed, key), false, `${typed} for ${key}`);
});

test("polynomial steps: every typed line may carry its multiplication signs", () => {
  let signed = 0;
  for (let i = 0; i < 40; i++) {
    const p = generateProblem("polynomial-product-steps", `times-sign-${i}`);
    const r = p.public.response as StructuredWorkResponse;
    const rows = JSON.parse(p.answer) as string[][];
    const typed = (sign: string) =>
      JSON.stringify(
        rows.map((row, k) =>
          row.map((v, j) =>
            r.rows[k]!.fields[j]!.kind === "expression"
              ? v.replace(
                  /(\d)x/g,
                  (_, d: string) => (signed++, `${d}${sign}x`),
                )
              : v,
          ),
        ),
      );
    for (const sign of ["*", "×", " · "])
      assert.ok(gradeAnswer(p, typed(sign)), `${sign} ${p.answer}`);
  }
  assert.ok(signed > 100);
});

test("reordering reads 3×x and 3x as the same piece", () => {
  const o: ParseOptions = { variables: ["x"], relations: true, powers: true };
  const line = (s: string) => {
    const parsed = parseLine(s, o);
    assert.ok(parsed.ok);
    return parsed.line;
  };
  const commute = (a: string, b: string) =>
    checkMove(line(a), line(b), "commute").ok;
  assert.ok(commute("3x+2=8", "2+3*x=8"));
  assert.ok(commute("3x+2=8", "2+3x=8"));
  assert.equal(commute("3x+2=8", "2+2*x+x=8"), false);
  assert.equal(commute("3x+2=8", "2+3*x=9"), false);
});
