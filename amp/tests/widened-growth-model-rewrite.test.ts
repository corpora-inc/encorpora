import assert from "node:assert/strict";
import test from "node:test";
import {
  SEEDS,
  assertReprints,
  checkTex,
  choice,
  draws,
  formOf,
  spread,
} from "./helpers/widened-draws";

const ID = "growth-model-rewrite";

test("growth-model-rewrite: version 1 reprints exactly under version 2", () => {
  // Digest of seeds replay:0 … replay:39, taken before the type was widened.
  assertReprints(ID, 2, { 1: "b82ff8eb48631e6c" }, 0.6);
  const kinds = new Set(
    draws(ID)
      .filter((p) => formOf(p) === "legacy")
      .map((p) => p.variant?.axes?.kind),
  );
  assert.deepEqual([...kinds].sort(), ["half-life", "monthly-from-annual"]);
});

/** The power of the factor that one small unit of time applies, as a
 * fraction [numerator, denominator]: A(b^{p/q})^{ct/d} gives pc/(qd). */
function ratePerUnit(label: string): [number, number] {
  const m =
    /^\$g\(t\)=\d+(?:\(([\d.]+)\)|\\left\(([\d.]+)\^\{(\d+)(?:\/(\d+))?\}\\right\))\^\{(\d+)?t(?:\/(\d+))?\}\$$/.exec(
      label,
    );
  assert.ok(m, label);
  const p = Number(m[3] ?? 1),
    q = Number(m[4] ?? 1),
    c = Number(m[5] ?? 1),
    d = Number(m[6] ?? 1);
  return [p * c, q * d];
}

test("growth-model-rewrite: a model rewritten with one factor per smaller unit", () => {
  const units: Record<string, number> = {
    "day hour": 24,
    "hour minute": 60,
    "week day": 7,
    "year month": 12,
  };
  const positions = [0, 0, 0, 0];
  const settings = new Set<string>();
  let seen = 0,
    singleWrong = 0;
  for (const problem of draws(ID)) {
    if (formOf(problem) !== "new-unit") continue;
    seen++;
    checkTex(problem);
    assert.deepEqual(problem.variant, {
      id: "new-unit",
      axes: { form: "new-unit" },
    });
    const { labels, index, key, wrong } = choice(problem);
    positions[index]!++;
    const prompt = problem.public.prompt;
    const m =
      /(halves|doubles|triples)\b.* every (\d+) (\w+)s\. After \$(\w)\$ (\w+)s, .+ is \$f\(\4\)=(\d+)\(([\d.]+)\)\^\{\4\/(\d+)\}\$\. One (\w+) is (\d+) (\w+)s\. Which function gives .+ after \$t\$ (\w+)s\?$/.exec(
        prompt,
      );
    assert.ok(m, prompt);
    const [, verb, every, everyUnit, , large, start, factor, period, one, per] =
      m;
    const small = m[11]!;
    assert.equal(m[12], small);
    assert.equal(everyUnit, large);
    assert.equal(one, large);
    assert.equal(every, period);
    assert.equal(
      factor,
      { halves: "0.5", doubles: "2", triples: "3" }[verb!],
      prompt,
    );
    assert.equal(units[`${large} ${small}`], Number(per), prompt);
    const H = Number(period);
    assert.ok(H >= 3 && H <= 12 && H !== Number(per), prompt);
    settings.add(`${verb} ${large}`);
    // One small unit applies the factor to the power 1 / (per × period).
    const total = Number(per) * H;
    const rates = labels.map(ratePerUnit);
    for (const label of labels)
      assert.ok(label.startsWith(`$g(t)=${start}`), label);
    const right = rates.filter(([n, d]) => n * total === d);
    assert.equal(right.length, 1, labels.join(" | "));
    assert.deepEqual(rates[index], right[0]);
    // No two choices are one function, written two ways.
    const values = rates.map(([n, d]) => n / d);
    for (let i = 0; i < 4; i++)
      for (let j = i + 1; j < 4; j++)
        assert.ok(
          Math.abs(values[i]! - values[j]!) > 1e-12,
          `${labels[i]} equals ${labels[j]}`,
        );
    assert.equal(key, `$g(t)=${start}\\left(${factor}^{1/${total}}\\right)^{t}$`);
    // The key's shape, one factor to the power t, does not mark it.
    if (wrong.some((label) => label.endsWith("\\right)^{t}$"))) singleWrong++;
    assert.ok(!problem.hint.includes(String(total)), problem.hint);
    assert.ok(problem.explanation.at(-1)!.includes(key));
    assert.ok(
      problem.explanation.some((step) =>
        step.includes(`$${H}\\times${per}=${total}$`),
      ),
    );
  }
  assert.ok(seen >= SEEDS * 0.12, `new-unit: ${seen} of ${SEEDS}`);
  assert.equal(singleWrong, seen, "a wrong choice shares the key's shape");
  assert.deepEqual([...settings].sort(), [
    "doubles hour",
    "doubles year",
    "halves day",
    "halves hour",
    "triples week",
  ]);
  spread(positions, "new-unit");
});

test("growth-model-rewrite: the hourly factor of a decimal half-life", () => {
  const positions = [0, 0, 0, 0];
  let seen = 0;
  for (const problem of draws(ID)) {
    if (formOf(problem) !== "half-life-decimal") continue;
    seen++;
    checkTex(problem);
    assert.deepEqual(problem.variant, {
      id: "half-life-decimal",
      axes: { form: "half-life-decimal" },
    });
    const { labels, index } = choice(problem);
    positions[index]!++;
    const prompt = problem.public.prompt;
    const m =
      /^A sample of (\d+) grams of a substance has a half-life of (\d+\.[1-9]) hours\. .+ rounded to four decimal places\.$/.exec(
        prompt,
      );
    assert.ok(m, prompt);
    const h = Number(m[2]);
    assert.ok(h >= 2.5 && h < 18, prompt);
    const bases = labels.map((label) => {
      const read = /^\$A\(t\)=(\d+)\((\d\.\d{4})\)\^\{t\}\$$/.exec(label);
      assert.ok(read, label);
      assert.equal(read[1], m[1]);
      return Number(read[2]);
    });
    // The right base, used for one half-life, leaves half.
    const right = 0.5 ** (1 / h);
    assert.ok(Math.abs(bases[index]! - right) <= 0.00005 + 1e-9, prompt);
    assert.ok(Math.abs(bases[index]! ** h - 0.5) < 0.002);
    // The bases can be told apart, and the straight-line factor is not the key.
    for (let i = 0; i < 4; i++)
      for (let j = i + 1; j < 4; j++)
        assert.ok(
          Math.abs(bases[i]! - bases[j]!) >= 0.01 - 5e-5,
          labels.join(" | "),
        );
    assert.ok(Math.abs(bases[index]! - (1 - 0.5 / h)) >= 0.01 - 5e-5);
    assert.ok(!problem.hint.includes(bases[index]!.toFixed(4)), problem.hint);
    assert.ok(problem.explanation.at(-1)!.includes(labels[index]!));
  }
  assert.ok(seen >= SEEDS * 0.12, `half-life-decimal: ${seen} of ${SEEDS}`);
  spread(positions, "half-life-decimal");
});
