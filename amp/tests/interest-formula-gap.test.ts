import test from "node:test";
import assert from "node:assert/strict";
import { generateProblem } from "../src/math/engine";
import {
  interestCompareYearsCase,
  interestGrade8Case,
} from "../src/math/finance-credit-practice";
import {
  formulaBalanceCents,
  formulaExactDollars,
  yearlyBalances,
  simpleCents,
} from "../src/math/interest-formula-gap";

const money = (label: string) => {
  const m = /^(−?)([\d,]+)(?:\.(\d\d))? dollars?$/.exec(label);
  assert.ok(m, label);
  const cents = Number(m[2]!.replace(/,/g, "")) * 100 + Number(m[3] ?? "0");
  return m[1] ? -cents : cents;
};

test("formula rounding matches the stated examples and differs from yearly rounding", () => {
  assert.equal(formulaBalanceCents(80000, 5, 3), 86151);
  assert.equal(simpleCents(80000, 5, 3), 86000);
  assert.equal(formulaExactDollars(800, 5, 3), "861.5125");
  assert.equal(formulaBalanceCents(150000, 7, 4), 172128);
  assert.equal(simpleCents(150000, 7, 4), 171000);
  const yearly = yearlyBalances(150000, 7, 4);
  assert.ok(yearly);
  assert.deepEqual(yearly, [150000, 155250, 160684, 166308, 172129]);
  assert.notEqual(yearly[4]! - 171000, 172128 - 171000);
});

test("version 1 keeps whole-percent yearly interest and the old id stamp", () => {
  for (let i = 0; i < 40; i++) {
    const problem = generateProblem("interest-compare-years", `legacy:${i}`, 1);
    assert.equal(problem.public.templateVersion, 1);
    assert.equal(problem.variant, undefined);
    assert.equal(problem.public.prompt.includes("A = P"), false);
    assert.equal(/earn \d+\.\d+%/.test(problem.public.prompt), false);
  }
});

function checkGap(templateId: string, seed: string) {
  const problem = generateProblem(templateId, seed);
  const response = problem.public.response;
  assert.equal(response.kind, "choice");
  if (response.kind !== "choice") return problem;
  if (!/Two accounts each start with/.test(problem.public.prompt))
    return problem;
  const labels = response.options.map((o) => o.label);
  assert.equal(new Set(labels).size, 4, labels.join(" | "));
  const correct = response.options.find((o) => o.id === problem.answer)!;
  const cents = labels.map(money);
  assert.equal(new Set(cents).size, 4);
  const prompt = problem.public.prompt;
  const rate = Number(/earn ([\d.]+)%/.exec(prompt)![1]);
  const years = Number(/After (\d+) years/.exec(prompt)![1]);
  const principal = Number(
    /start with ([\d,]+) dollars/.exec(prompt)![1]!.replace(/,/g, ""),
  );
  const pctTimes2 = Math.round(rate * 2);
  const formula = prompt.includes("A = P(1 + r)");
  const compound = formula
    ? formulaBalanceCents(principal * 100, pctTimes2, years)
    : yearlyBalances(principal * 100, pctTimes2, years)![years]!;
  const simple = simpleCents(principal * 100, pctTimes2, years);
  assert.equal(money(correct.label), compound! - simple!);
  assert.ok(
    !prompt.includes(correct.label) && !problem.hint.includes(correct.label),
  );
  return problem;
}

test("new interest surfaces stay exact over at least 200 seeds each", () => {
  const seen = {
    half: 0,
    formula: 0,
    interest: 0,
    whole: 0,
    yearly: 0,
    balance: 0,
  };
  const slots = new Set<string>();
  const ranks = new Set<string>();
  for (let i = 0; i < 800; i++) {
    const problem = checkGap("interest-compare-years", `gap:${i}`)!;
    const response = problem.public.response;
    if (response.kind !== "choice") continue;
    const prompt = problem.public.prompt;
    if (!/Two accounts each start with/.test(prompt)) continue;
    const rate = Number(/earn ([\d.]+)%/.exec(prompt)![1]);
    if (Number.isInteger(rate)) seen.whole++;
    else seen.half++;
    if (prompt.includes("A = P(1 + r)")) seen.formula++;
    else seen.yearly++;
    if (prompt.includes("more interest")) seen.interest++;
    else if (prompt.includes("how much more does Account C hold"))
      seen.balance++;
    const values = response.options.map((o) => money(o.label));
    const correct = money(
      response.options.find((o) => o.id === problem.answer)!.label,
    );
    slots.add(problem.answer);
    if (correct === Math.max(...values)) ranks.add("max");
    else if (correct === Math.min(...values)) ranks.add("min");
    else ranks.add("mid");
    if (
      seen.half >= 200 &&
      seen.formula >= 200 &&
      seen.interest >= 200 &&
      seen.whole >= 30 &&
      seen.yearly >= 30 &&
      seen.balance >= 30
    )
      break;
  }
  assert.ok(seen.half >= 200, `half ${seen.half}`);
  assert.ok(seen.formula >= 200, `formula ${seen.formula}`);
  assert.ok(seen.interest >= 200, `interest ${seen.interest}`);
  assert.ok(slots.size > 1, "answer slot varies");
  assert.ok(ranks.has("min") && (ranks.has("max") || ranks.has("mid")));
});

test("version 2 money gaps are not the smallest choice", () => {
  let numeric = 0;
  let extreme = 0;
  for (let i = 0; i < 2500 && numeric < 40; i++) {
    const problem = generateProblem("interest-compare-years", `rank:${i}`, 2);
    if (problem.variant) continue;
    const response = problem.public.response;
    if (response.kind !== "choice") continue;
    const values = response.options.map((option) => {
      const parsed = /^(−?)([\d,]+)(?:\.(\d\d))? dollars?$/.exec(option.label);
      if (!parsed) return null;
      const cents =
        Number(parsed[2]!.replace(/,/g, "")) * 100 + Number(parsed[3] ?? "0");
      return parsed[1] ? -cents : cents;
    });
    if (values.some((value) => value === null)) continue;
    const amounts = values as number[];
    numeric++;
    const at = response.options.findIndex(
      (option) => option.id === problem.answer,
    );
    const correct = amounts[at]!;
    if (correct === Math.min(...amounts) || correct === Math.max(...amounts))
      extreme++;
  }
  assert.ok(numeric >= 40, `numeric ${numeric}`);
  assert.ok(extreme / numeric <= 0.7, `${extreme}/${numeric}`);
});

test("grade 8 route uses the same gap and reaches half rates and the formula", () => {
  let half = 0;
  let formula = 0;
  let interest = 0;
  for (let i = 0; i < 200; i++) {
    const c = interestGrade8Case(`g8:${i}`);
    const again = generateProblem("interest-compare-years-grade-8", `g8:${i}`);
    assert.equal(again.public.prompt, c.problem.public.prompt);
    assert.equal(again.public.skillId, "percent-change");
    checkGap("interest-compare-years-grade-8", `g8:${i}`);
    if (!Number.isInteger(c.given.pctTimes2! / 2)) half++;
    if (c.given.formula === 1) formula++;
    if (c.given.interestAsk === 1) interest++;
  }
  assert.ok(half > 40 && formula > 40 && interest > 40);
});

test("money gaps sit smallest, second or third about equally often", () => {
  // The year-2 ask is one variant in four of the rarer whole-percent path.
  const surfaces: [
    string,
    number | undefined,
    (p: string) => boolean,
    number,
  ][] = [
    [
      "interest-compare-years",
      2,
      (p) => /Two accounts each start with/.test(p),
      150,
    ],
    ["interest-compare-years", 2, (p) => /During year 2/.test(p), 90],
    ["interest-compare-years-grade-8", undefined, () => true, 150],
  ];
  for (const [id, version, match, want] of surfaces) {
    const ranks = [0, 0, 0, 0];
    let seen = 0;
    for (let i = 0; i < 12000 && seen < want; i++) {
      const problem = generateProblem(id, `spread:${i}`, version);
      const response = problem.public.response;
      if (response.kind !== "choice" || !match(problem.public.prompt)) continue;
      seen++;
      const values = response.options.map((o) => money(o.label));
      const correct = money(
        response.options.find((o) => o.id === problem.answer)!.label,
      );
      ranks[[...values].sort((a, b) => a - b).indexOf(correct)]!++;
    }
    assert.equal(seen, want, id);
    for (const rank of [0, 1, 2])
      assert.ok(ranks[rank]! >= want / 5, `${id} ranks ${ranks}`);
  }
});
