import { test } from "node:test";
import assert from "node:assert/strict";
import { generatedProblemSchema } from "../src/math/contracts";
import { gradeAnswer } from "../src/math/engine";
import { chooseOption } from "../src/math/multi-part-choice";
import { num, ratio, view } from "./fixtures/multi-part-view";

const SEEDS = 150;
const seeds = (p: string) =>
  Array.from({ length: SEEDS }, (_, i) => `${p}:${i}`);

test("expense rows are decided by their amounts or kind", () => {
  const fixedKinds = [
    "Rent",
    "Car payment",
    "Insurance",
    "Internet service",
    "Phone plan",
  ];
  for (const seed of seeds("exp")) {
    const { response, chosen } = view("fixed-variable-expense-table", seed);
    for (const b of response.blanks) {
      const amounts = [...b.label.matchAll(/(?:Jan|Feb|Mar) (\d+)/g)].map((m) =>
        Number(m[1]),
      );
      const varies = amounts.length
        ? new Set(amounts).size > 1
        : !fixedKinds.includes(b.label);
      assert.equal(chosen[b.id], varies ? "Varies" : "Stays the same", b.label);
    }
  }
});

test("right triangles satisfy the converse and congruence rules keep distance", () => {
  for (const seed of seeds("py")) {
    const { response, chosen } = view("pythagorean-sort-table", seed);
    const verdicts = new Set<string>();
    for (const b of response.blanks) {
      const [x, y, z] = b.label.split(", ").map(Number);
      const c = Math.max(x!, y!, z!);
      const others = [x!, y!, z!].filter((v) => v !== c);
      const right = others[0]! ** 2 + others[1]! ** 2 === c ** 2;
      assert.equal(
        chosen[b.id],
        right ? "Right triangle" : "Not a right triangle",
      );
      verdicts.add(chosen[b.id]!);
    }
    assert.equal(verdicts.size, 2);
  }
  for (const seed of seeds("cong")) {
    const { response, chosen } = view("congruence-claims-table", seed);
    for (const b of response.blanks) {
      const m = b.label.match(/\\to \((.+), (.+)\)\$$/)!;
      const image = (x: number, y: number) => {
        const f = (e: string) =>
          Function(
            "x",
            "y",
            `return ${e.replace(/(\d)([xy])/g, "$1*$2").replace(/\s+/g, "")}`,
          )(x, y) as number;
        return [f(m[1]!), f(m[2]!)] as const;
      };
      const [p, q] = [image(0, 0), image(1, 0)];
      const [r2, s2] = [image(0, 1), image(1, 1)];
      const d = (u: readonly number[], v: readonly number[]) =>
        Math.hypot(u[0]! - v[0]!, u[1]! - v[1]!);
      const rigid =
        Math.abs(d(p, q) - 1) < 1e-9 &&
        Math.abs(d(p, r2) - 1) < 1e-9 &&
        Math.abs(d(p, s2) - Math.SQRT2) < 1e-9;
      assert.equal(
        chosen[b.id],
        rigid ? "Preserves congruence" : "Does not preserve",
        b.label,
      );
    }
  }
});

test("equivalent rows have the same value as the given expression", () => {
  const value = (tex: string, v: number) => {
    const js = tex
      .replace(/\\cdot/g, "*")
      .replace(/\\div/g, "/")
      .replace(/\^/g, "**")
      .replace(/\s+/g, "")
      .replace(/(\d|x|\))(?=[x(\d])(?!\*)/g, (m, c, offset, str) =>
        /\d/.test(c) && /\d/.test(str[offset + 1] ?? "") ? c : `${c}*`,
      );
    try {
      return Function("x", `return ${js}`)(v) as number;
    } catch (e) {
      throw new Error(`${tex} -> ${js}`);
    }
  };
  for (const seed of seeds("eq")) {
    const { prompt, response, chosen } = view(
      "equivalent-expressions-table",
      seed,
    );
    const letter = prompt
      .replace(/\\[a-z]+/g, "")
      .match(/to \$.*?([a-z])/)![1]!;
    const norm = (t: string) => t.replaceAll("$", "").replaceAll(letter, "x");
    const base = norm(prompt.match(/to (\$.+\$)\./)![1]!);
    let yes = 0;
    for (const b of response.blanks) {
      const same = [2, 3, 5, -1].every(
        (t) => Math.abs(value(norm(b.label), t) - value(base, t)) < 1e-9,
      );
      assert.equal(
        chosen[b.id],
        same ? "Equivalent" : "Not equivalent",
        b.label,
      );
      yes += same ? 1 : 0;
    }
    assert.equal(yes, 2);
  }
});

test("pay, coordinates and counts follow the givens", () => {
  for (const seed of seeds("net")) {
    const { prompt, chosen, sentence } = view("gross-net-sentence", seed);
    if (!("out" in chosen)) {
      assert.equal(chosen.when, "before");
      assert.equal(chosen.op, "minus");
      continue;
    }
    const [gross, tax, other] = [...prompt.matchAll(/(\d+) dollars/g)].map(
      (m) => Number(m[1]),
    );
    assert.equal(num(chosen.out!), tax! + other!);
    assert.equal(num(chosen.net!), gross! - tax! - other!);
    assert.ok(sentence.includes("take-home pay"));
  }
  for (const seed of seeds("terms")) {
    const { problem, response, chosen } = view("coordinate-terms-slots", seed);
    generatedProblemSchema.parse(problem);
    assert.equal(gradeAnswer(problem, problem.answer), true, seed);
    for (const b of response.blanks) {
      assert.ok(b.label.trim(), seed);
      for (const option of b.options) {
        if (option.label !== chosen[b.id])
          assert.equal(
            gradeAnswer(
              problem,
              chooseOption(response, problem.answer, b.id, option.id),
            ),
            false,
            `${seed}: ${b.label} / ${option.label}`,
          );
      }
    }
  }
  for (const seed of seeds("axis")) {
    const { prompt, chosen } = view("point-on-axis-sentence", seed);
    const m = prompt.match(/\$\((\d+), (\d+)\)\$/)!;
    const [a, b] = [Number(m[1]), Number(m[2])];
    assert.ok(a === 0 || b === 0);
    assert.equal(chosen.axis, b === 0 ? "$x$-axis" : "$y$-axis");
    assert.equal(chosen.which, b === 0 ? "second" : "first");
    assert.equal(num(chosen.units!), Math.max(a, b));
    assert.equal(chosen.dir, b === 0 ? "right" : "up");
  }
  for (const seed of seeds("times")) {
    const { prompt, rows, chosen } = view("times-as-many-counts", seed);
    assert.equal(/likely/.test(prompt), false);
    const names = rows![0]!.slice(1);
    const counts = rows![1]!.slice(1).map(Number);
    const count = (n: string) => counts[names.indexOf(n)]!;
    assert.equal(count(chosen.big!), num(chosen.k!) * count(chosen.small!));
    assert.ok(num(chosen.k!) >= 2);
  }
});

test("fraction reasons and inequality numbers are decided by the values", () => {
  for (const seed of seeds("frac")) {
    const { prompt, chosen } = view("compare-fractions-reason-blanks", seed);
    const matches = [...prompt.matchAll(/\\frac\{(\d+)\}\{(\d+)\}/g)];
    if (chosen.why === "can't tell from the fractions") {
      assert.equal(chosen.bigger, "you cannot tell which is greater");
      assert.ok(matches.length >= 2);
      continue;
    }
    if (
      chosen.why !== "the pieces are larger when the denominator is smaller" &&
      chosen.why !== "it has more pieces of the same size"
    )
      continue;
    const [f1, f2] = matches.map((m) => [Number(m[1]), Number(m[2])] as const);
    const greater = f1![0] * f2![1] > f2![0] * f1![1] ? f1! : f2!;
    assert.deepEqual(ratio(chosen.bigger!), [greater[0], greater[1]]);
    const sameNumerator = f1![0] === f2![0];
    assert.equal(
      chosen.why,
      sameNumerator
        ? "the pieces are larger when the denominator is smaller"
        : "it has more pieces of the same size",
    );
  }
  for (const seed of seeds("ineq")) {
    const { response, sentence, chosen } = view(
      "inequality-number-blanks",
      seed,
    );
    const value = (t: string) => {
      const [n, d] = ratio(t);
      return n / d;
    };
    const bank = response.blanks[0]!.options.map((o) => value(o.label));
    assert.equal(new Set(bank).size, bank.length);
    const chains = [
      ...sentence.matchAll(
        /\$([^$]+)\$ < \[(less|more)\] < \$([^$]+)\$/g,
      ),
    ];
    if (chains.length === 2) {
      for (const chain of chains) {
        const lo = value(chain[1]!),
          hi = value(chain[3]!),
          id = chain[2] as "less" | "more";
        const fits = bank.filter((v) => v > lo && v < hi);
        assert.equal(fits.length, 1, sentence);
        assert.equal(value(chosen[id]!), fits[0]);
      }
      continue;
    }
    const [lt, gt] = [...sentence.matchAll(/\$([<>])(.+?)\$/g)].map(
      (m) => [m[1], value(m[2]!)] as const,
    );
    const fitsLess = bank.filter((v) => v < lt![1]);
    const fitsMore = bank.filter((v) => v > gt![1]);
    assert.equal(fitsLess.length, 1);
    assert.equal(fitsMore.length, 1);
    assert.equal(value(chosen.less!), fitsLess[0]);
    assert.equal(value(chosen.more!), fitsMore[0]);
  }
});

test("chained inequalities keep one bank number in each chain", () => {
  let chains = 0;
  for (let i = 0; i < 200; i++) {
    const { response, sentence, chosen, problem } = view(
      "inequality-number-blanks",
      `chain:${i}`,
    );
    if (problem.variant?.axes?.task !== "chain") continue;
    chains++;
    const value = (t: string) => {
      const [n, d] = ratio(t);
      return n / d;
    };
    const labels = response.blanks[0]!.options.map((o) => o.label);
    assert.deepEqual(
      labels,
      response.blanks[1]!.options.map((o) => o.label),
    );
    assert.equal(new Set(labels).size, 4);
    const found = [
      ...sentence.matchAll(
        /\$([^$]+)\$ < \[(less|more)\] < \$([^$]+)\$/g,
      ),
    ];
    assert.equal(found.length, 2, sentence);
    const fitted = new Set<number>();
    for (const chain of found) {
      const lo = value(chain[1]!),
        hi = value(chain[3]!),
        id = chain[2] as "less" | "more";
      const hits = labels.filter((label) => {
        const v = value(label);
        return v > lo && v < hi;
      });
      assert.equal(hits.length, 1, sentence);
      assert.equal(chosen[id], hits[0]);
      fitted.add(value(hits[0]!));
    }
    assert.equal(fitted.size, 2);
    assert.equal(gradeAnswer(problem, problem.answer), true);
  }
  assert.ok(chains >= 40, `chain draws ${chains}`);
});

test("the signed chain bank resolves uniquely", () => {
  // −1 < x < 0 and 1 < x < 2, bank −1.6, −3/4, 0.2, 5/4.
  const value = (t: string) => {
    const [n, d] = ratio(t);
    return n / d;
  };
  const bank = [-1.6, -0.75, 0.2, 1.25];
  const left = bank.filter((v) => v > -1 && v < 0);
  const right = bank.filter((v) => v > 1 && v < 2);
  assert.deepEqual(left, [-0.75]);
  assert.deepEqual(right, [1.25]);
  assert.equal(value("$-\\frac{3}{4}$"), -0.75);
  assert.equal(value("$\\frac{5}{4}$"), 1.25);
  assert.equal(value("$-1.6$"), -1.6);
  assert.equal(value("$0.2$"), 0.2);
  assert.equal(Math.abs(-1.6) > 1 && Math.abs(-1.6) < 2, true);
  assert.equal(-1.6 > 1 && -1.6 < 2, false);
  assert.equal(0.2 > -1 && 0.2 < 0, false);
  assert.equal(-0.2 > -1 && -0.2 < 0, true);
});
