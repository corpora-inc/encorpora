import { test } from "node:test";
import assert from "node:assert/strict";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import type { StructuredWorkResponse } from "../src/math/structured-work";

/* The first step writes the model; a later step does the solving. So the
   step says "not simplified yet", and a simplified line is refused. */

const cases = [
  { id: "budget-items-steps" },
  { id: "show-work-rental-plans" },
] as const;

for (const { id } of cases)
  test(`${id}: the inequality step asks for the model, not a simplified line`, () => {
    let checked = 0;
    for (let i = 0; i < 60; i++) {
      const p = generateProblem(id, `setup-${i}`);
      const r = p.public.response as StructuredWorkResponse;
      const rows = JSON.parse(p.answer) as string[][];
      const at = r.rows.findIndex(
        (row, k) => rows[k]![0] !== "" && /[<>]/.test(rows[k]![0]!),
      );
      if (at < 0) continue;
      assert.match(r.rows[at]!.label!, /not simplified yet/);
      const grade = (line: string) =>
        gradeAnswer(
          p,
          JSON.stringify(rows.map((row, k) => (k === at ? [line] : row))),
        );
      const key = rows[at]![0]!;
      const m = /^([\d.]+)\+([\d.]+)([a-z])(<=|>=|<|>)(.+)$/.exec(key)!;
      const [, fee, rate, v, op, right] = m as unknown as string[];
      const flip = { "<=": ">=", ">=": "<=", "<": ">", ">": "<" }[op!]!;
      // The same model, written another way.
      for (const same of [
        key,
        `${rate}${v}+${fee}${op}${right}`,
        `${rate}×${v}+${fee}${op}${right}`,
        `${right}${flip}${fee}+${rate}${v}`,
      ])
        assert.ok(grade(same), `${same} is ${key}`);
      const b = /^([\d.]+)(?:\+([\d.]+)[a-z])?$/.exec(right!)!;
      const less = (x: string, y: string) =>
        String(+(Number(x) - Number(y)).toFixed(4));
      const slope = b[2] ? less(rate!, b[2]) : rate!;
      const rest = less(b[1]!, fee!);
      for (const wrong of [
        // Simplified: skips what a later step asks for.
        `${slope}${v}${op}${rest}`,
        `${v}${op}${Number(rest) / Number(slope)}`.slice(0, 20),
        // Wrong direction, strictness and fee.
        `${fee}+${rate}${v}${flip}${right}`,
        `${fee}+${rate}${v}${op!.length === 2 ? op![0] : `${op}=`}${right}`,
        `${rate}${v}${op}${right}`,
        `${rate}+${fee}${v}${op}${right}`,
      ])
        assert.equal(grade(wrong), false, `${wrong} for ${key}`);
      checked++;
    }
    assert.ok(checked >= 20);
  });

test("a stored version 1 keeps its words and its key", () => {
  for (const { id } of cases)
    for (let i = 0; i < 12; i++) {
      const old = generateProblem(id, `setup-${i}`, 1);
      const now = generateProblem(id, `setup-${i}`);
      assert.equal(old.public.templateVersion, 1);
      assert.equal(now.public.templateVersion, 2);
      assert.doesNotMatch(JSON.stringify(old.public), /not simplified yet/);
      assert.equal(
        JSON.stringify(now.public.response).replaceAll(
          ", not simplified yet",
          "",
        ),
        JSON.stringify(old.public.response),
      );
      assert.equal(old.answer, now.answer);
    }
});
