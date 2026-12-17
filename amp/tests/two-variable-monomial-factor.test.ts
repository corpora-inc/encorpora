import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import katex from "katex";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import {
  factorTex,
  productBag,
  termBag,
  twoVariableMonomialFactor,
} from "../src/math/two-variable-monomial-factor";

const texOf = (text: string) => {
  for (const match of text.matchAll(/\$([^$]+)\$/g))
    katex.renderToString(match[1]!, { throwOnError: true });
};

function mono(text: string) {
  const sign = text.startsWith("-") ? -1 : 1;
  const raw = text.replace(/^[+-]/, "");
  const coef = /^(\d+)/.exec(raw);
  const c = sign * Number(coef?.[1] ?? 1);
  const vars = raw.slice(coef?.[0].length ?? 0);
  const exp = (name: string) => {
    const found = new RegExp(`${name}(?:\\^\\{(\\d+)\\})?`).exec(vars);
    if (!found) return 0;
    return found[1] ? Number(found[1]) : 1;
  };
  return { c, x: exp("x"), y: exp("y") };
}

function promptBag(prompt: string): string {
  const body = prompt.match(/\$([^$]+)\$/)![1]!.replaceAll(" ", "");
  const parts = body.match(/[+-]?[^+-]+/g)!;
  return termBag(parts.map(mono));
}

function labelBag(label: string): string {
  const body = label.replaceAll("$", "").replaceAll(" ", "");
  const match = /^([^+-]+)\((.+)\)$/.exec(body);
  assert.ok(match, label);
  const outer = mono(match[1]!);
  const parts = match[2]!.match(/[+-]?[^+-]+/g)!;
  assert.equal(parts.length, 2);
  const inside = parts.map(mono);
  return termBag([
    {
      c: outer.c * inside[0]!.c,
      x: outer.x + inside[0]!.x,
      y: outer.y + inside[0]!.y,
    },
    {
      c: outer.c * inside[1]!.c,
      x: outer.x + inside[1]!.x,
      y: outer.y + inside[1]!.y,
    },
  ]);
}

test("two-variable factors stay exact across 200 seeds of each task", () => {
  for (const task of ["equivalent", "greatest"] as const) {
    const slot = [0, 0, 0, 0];
    const prompts = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const problem = twoVariableMonomialFactor(
        "greatest-monomial-factor",
        `${task}:${i}`,
        task,
      );
      prompts.add(problem.public.prompt);
      const options =
        problem.public.response.kind === "choice"
          ? problem.public.response.options
          : [];
      assert.equal(options.length, 4);
      assert.equal(new Set(options.map((o) => o.label)).size, 4);
      const target = promptBag(problem.public.prompt);
      const key = options.find((o) => o.id === problem.answer)!;
      const keyBag = labelBag(key.label);
      assert.equal(keyBag, target, problem.public.prompt);
      const matches = options.filter((o) => labelBag(o.label) === target);
      if (task === "equivalent") assert.equal(matches.length, 1);
      else assert.ok(matches.length >= 1);
      assert.equal(gradeAnswer(problem, problem.answer), true);
      assert.equal(
        gradeAnswer(
          problem,
          options.find((o) => o.id !== problem.answer)!.id,
        ),
        false,
      );
      slot[options.findIndex((o) => o.id === problem.answer)]!++;
      for (const text of [
        problem.public.prompt,
        problem.hint,
        ...problem.explanation,
        ...options.map((o) => o.label),
        ...Object.values(problem.choiceFeedback ?? {}),
      ])
        texOf(text);
      assert.ok(!problem.hint.includes(key.label.replaceAll("$", "")));
      assert.equal(problem.explanation.join(" ").includes(key.label), true);
    }
    assert.ok(prompts.size >= 150, `${task} repeated ${200 - prompts.size}`);
    for (const count of slot)
      assert.ok(count / 200 < 0.45, `${task} slot ${count}`);
    assert.ok(slot.every((count) => count > 0));
  }
});

test("the authored two-variable identity factors", () => {
  const original = termBag([
    { c: 42, x: 4, y: 2 },
    { c: -30, x: 2, y: 5 },
  ]);
  const factored = productBag({
    out: { c: 6, x: 2, y: 2 },
    a: { c: 7, x: 2, y: 0 },
    b: { c: -5, x: 0, y: 3 },
  });
  assert.equal(factored, original);
  assert.equal(
    factorTex({
      out: { c: 6, x: 2, y: 2 },
      a: { c: 7, x: 2, y: 0 },
      b: { c: -5, x: 0, y: 3 },
    }),
    "$6x^{2}y^{2}(7x^{2} - 5y^{3})$",
  );
});

test("version 1 monomial factoring is unchanged in shape", () => {
  for (let i = 0; i < 30; i++) {
    const problem = generateProblem("greatest-monomial-factor", `v1:${i}`, 1);
    assert.equal(problem.public.templateVersion, 1);
    assert.equal(problem.variant, undefined);
    assert.equal(problem.public.prompt.includes("$"), false);
    assert.equal(/(?<![A-Za-z])y(?![A-Za-z])/.test(problem.public.prompt), false);
    assert.equal(
      problem.public.id,
      createHash("sha256")
        .update(
          JSON.stringify(["greatest-monomial-factor", 1, `v1:${i}`]),
        )
        .digest("hex"),
    );
  }
});
