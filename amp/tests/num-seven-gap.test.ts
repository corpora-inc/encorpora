import assert from "node:assert/strict";
import test from "node:test";
import { generateProblem, gradeAnswer } from "../src/math/engine";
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

test("a line in fourths offers the doubled name and the three miscounts", () => {
  const problem = coarsePairProblem(
    random("coarse-fixed", "fourths"),
    4,
    3,
    "fourths",
  );
  const response = problem.public.response;
  assert.equal(response.kind, "choice");
  if (response.kind !== "choice") return;
  const labels = response.options.map((o) => o.label).sort();
  assert.deepEqual(labels, [
    "$\\frac{1}{4}$ and $\\frac{3}{4}$",
    "$\\frac{2}{5}$ and $\\frac{4}{5}$",
    "$\\frac{3}{4}$ and $\\frac{6}{8}$",
    "$\\frac{4}{5}$ and $\\frac{8}{10}$",
  ]);
  const keyed = response.options.find((o) => o.id === problem.answer)!;
  assert.equal(keyed.label, "$\\frac{3}{4}$ and $\\frac{6}{8}$");
  // The prompt leaves the parts to be counted.
  assert.doesNotMatch(problem.public.prompt, /[2-9]|parts/);
});

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const reduced = (n: number, d: number) => {
  const g = gcd(n, d);
  return d / g === 1 ? `${n / g}` : `${n / g}/${d / g}`;
};
/** Tick gap, in px, when the line is drawn 288 px wide. */
const tickGap = (denominator: number, maxWhole: number) =>
  (312 * 288) / (360 * denominator * maxWhole);

test("fifths, tenths and twelfths read the marked step", () => {
  const seen = new Set<number>();
  let checked = 0;
  const numerators = new Set<number>();
  for (let i = 0; checked < 200 && i < 800; i++) {
    // Version 2 introduced these denominators; version 3 adds construction
    // tasks above them.
    const problem = generateProblem("fraction-line-position", `line-${i}`, 2);
    if (problem.variant?.id !== "expanded") continue;
    checked++;
    const figure = problem.public.figure;
    assert.equal(figure?.kind, "rational-line");
    if (figure?.kind !== "rational-line") continue;
    assert.ok([5, 10, 12].includes(figure.denominator));
    if (figure.denominator === 12) assert.ok(figure.maxWhole <= 2);
    else assert.equal(figure.maxWhole, 3);
    assert.ok(tickGap(figure.denominator, figure.maxWhole) >= 6);
    const n = figure.points[0]!.numerator;
    assert.notEqual(n % figure.denominator, 0, "a point between wholes");
    assert.equal(problem.public.prompt, "What number is at $P$?");
    numerators.add(n);
    seen.add(figure.denominator);
    const answer = reduced(n, figure.denominator);
    assert.equal(problem.answer, answer);
    assert.equal(gradeAnswer(problem, `${n}/${figure.denominator}`), true);
    assert.equal(gradeAnswer(problem, answer), true);
    assert.equal(gradeAnswer(problem, `${n}/${figure.denominator + 1}`), false);
    assert.equal(gradeAnswer(problem, `${n + 1}/${figure.denominator}`), false);
    const shown = problem.public.prompt.match(/\d+/g) ?? [];
    for (const token of shown)
      assert.equal(gradeAnswer(problem, token), false, token);
  }
  assert.equal(checked, 200);
  assert.deepEqual(
    [...seen].sort((a, b) => a - b),
    [5, 10, 12],
  );
  assert.ok(numerators.has(7) || numerators.size > 10);
});

test("a common factor of three numbers is the only choice that divides all three", () => {
  const ranks = [0, 0, 0, 0];
  let checked = 0;
  const prompts = new Set<string>();
  const triples = new Set<string>();
  const slots = [0, 0, 0, 0];
  for (let i = 0; checked < 200 && i < 2000; i++) {
    const problem = generateProblem("greatest-common-factor", `factor-${i}`);
    if (problem.variant?.id !== "common-of-three") continue;
    checked++;
    const response = problem.public.response;
    assert.equal(response.kind, "choice");
    if (response.kind !== "choice") continue;
    const nums = [...problem.public.prompt.matchAll(/\$(\d+)\$/g)].map((m) =>
      Number(m[1]),
    );
    assert.equal(nums.length, 3);
    assert.equal(new Set(nums).size, 3);
    for (const n of nums) assert.ok(n >= 12 && n <= 100, String(n));
    triples.add([...nums].sort((a, b) => a - b).join(","));
    const labels = response.options.map((o) => Number(o.label));
    assert.equal(new Set(labels).size, 4);
    for (const label of labels) assert.ok(!nums.includes(label));
    const keyed = response.options.find((o) => o.id === problem.answer)!;
    const key = Number(keyed.label);
    assert.ok(nums.every((n) => n % key === 0));
    const wrongs = labels.filter((n) => n !== key);
    for (const wrong of wrongs) {
      const hits = nums.filter((n) => n % wrong === 0).length;
      assert.ok(hits === 1 || hits === 2, `${wrong} of ${nums}`);
    }
    assert.ok(wrongs.some((n) => nums.filter((x) => x % n === 0).length === 1));
    assert.ok(wrongs.some((n) => nums.filter((x) => x % n === 0).length === 2));
    const below = wrongs.filter((n) => n < key).length;
    ranks[below]!++;
    prompts.add(problem.public.prompt.replace(/\$\d+\$/g, "#"));
    slots["abcd".indexOf(problem.answer.slice(-1))]!++;
    for (const step of problem.explanation)
      for (const note of Object.values(problem.choiceFeedback ?? {}))
        assert.notEqual(step, note);
    assert.equal(gradeAnswer(problem, problem.answer), true);
    for (const option of response.options)
      if (option.id !== problem.answer)
        assert.equal(gradeAnswer(problem, option.id), false);
  }
  assert.equal(checked, 200);
  assert.equal(prompts.size, 1);
  assert.ok(triples.size >= 15, `only ${triples.size} triples`);
  for (const count of slots)
    assert.ok(count < 200 * 0.45, `choice slot ${slots}`);
  const smallest = ranks[0]!;
  const middle = ranks[1]! + ranks[2]!;
  const largest = ranks[3]!;
  for (const count of [smallest, middle, largest])
    assert.ok(count > 200 * 0.2, `rank spread ${ranks}`);
});

test("twelfths at 7 steps and at 19 steps are 7/12 and 19/12", () => {
  let seven = false;
  let nineteen = false;
  for (let i = 0; i < 2000 && !(seven && nineteen); i++) {
    const problem = generateProblem("fraction-line-position", `twelfth-${i}`, 2);
    const figure = problem.public.figure;
    if (figure?.kind !== "rational-line" || figure.denominator !== 12) continue;
    const n = figure.points[0]!.numerator;
    if (n === 7) {
      assert.equal(problem.answer, "7/12");
      seven = true;
    }
    if (n === 19) {
      assert.equal(problem.answer, "19/12");
      assert.equal(figure.maxWhole, 2);
      nineteen = true;
    }
  }
  assert.ok(seven && nineteen);
});

const sentences = (text: string) => text.split(/(?<=[.!?])\s+/);

test("a unit-fraction claim is judged from the part sizes", () => {
  const verdicts = new Map<string, number>();
  const reasonSlots = [0, 0];
  const verdictSlots = [0, 0];
  let unequalSeven = false;
  let bentFour = false;
  let checked = 0;
  const shaded = new Set<number>();
  for (let i = 0; checked < 200 && i < 4000; i++) {
    const problem = generateProblem("find-equal-shares", `claim-${i}`);
    if (problem.variant?.id !== "claim") continue;
    checked++;
    const response = problem.public.response;
    assert.equal(response.kind, "multi-part-choice");
    if (response.kind !== "multi-part-choice") continue;
    const figure = problem.public.figure;
    assert.ok(figure);
    let parts = 0;
    let equal = false;
    if (figure?.kind === "area-partition") {
      const counts = new Map<number, number>();
      for (const region of figure.regions)
        counts.set(region, (counts.get(region) ?? 0) + 1);
      parts = counts.size;
      equal = new Set(counts.values()).size === 1;
      assert.equal(figure.shaded.length, 1);
      shaded.add(figure.shaded[0]!);
      if (parts === 4) bentFour = true;
    } else if (figure?.kind === "partitioned-shapes") {
      const shape = figure.shapes[0]!;
      parts = shape.sizes.length;
      equal = shape.sizes.every((size) => size === shape.sizes[0]);
      if (!equal)
        assert.ok(Math.max(...shape.sizes) >= 2 * Math.min(...shape.sizes));
      assert.equal(shape.shaded.length, 1);
      shaded.add(shape.shaded[0]!);
      if (!equal && parts === 7) unequalSeven = true;
    } else {
      assert.fail("claim figure");
    }
    assert.ok(parts >= 3 && parts <= 8);
    const blanks = Object.fromEntries(
      response.blanks.map((blank) => [blank.id, blank]),
    );
    const verdict = blanks.verdict!;
    const reason = blanks.reason!;
    assert.deepEqual(verdict.options.map((option) => option.label).sort(), [
      "correct",
      "incorrect",
    ]);
    assert.deepEqual(
      reason.options.map((option) => option.label).sort(),
      [
        `out of ${parts} equal parts`,
        `of ${parts} parts of any size`,
      ].sort(),
    );
    const key = JSON.parse(problem.answer) as Record<string, string>;
    const verdictLabel = verdict.options.find(
      (o) => o.id === key.verdict,
    )!.label;
    const reasonLabel = reason.options.find((o) => o.id === key.reason)!.label;
    assert.equal(verdictLabel, equal ? "correct" : "incorrect");
    assert.equal(reasonLabel, `out of ${parts} equal parts`);
    verdicts.set(verdictLabel, (verdicts.get(verdictLabel) ?? 0) + 1);
    verdictSlots["ab".indexOf(key.verdict)]!++;
    reasonSlots["ab".indexOf(key.reason)]!++;
    assert.equal(gradeAnswer(problem, problem.answer), true);
    const swapped = JSON.stringify({
      verdict: verdict.options.find((o) => o.id !== key.verdict)!.id,
      reason: key.reason,
    });
    assert.equal(gradeAnswer(problem, swapped), false);
    for (const step of problem.explanation)
      for (const sentence of sentences(step))
        assert.ok(sentence.split(/\s+/).length <= 35, sentence);
    if (!equal)
      assert.match(problem.explanation.join(" "), /claim is incorrect/);
    else assert.match(problem.explanation.join(" "), /claim is correct/);
  }
  assert.equal(checked, 200);
  assert.ok(unequalSeven, "seven unequal parts");
  assert.ok(bentFour, "four equal-area parts");
  assert.ok(shaded.size > 1);
  for (const count of verdicts.values())
    assert.ok(count > 200 * 0.3, JSON.stringify([...verdicts]));
  for (const count of [...verdictSlots, ...reasonSlots])
    assert.ok(count > 200 * 0.3, `${verdictSlots} ${reasonSlots}`);
});

test("thousands cubes beside flats, rods and units name their value", () => {
  let checked = 0;
  let regrouped = 0;
  const cubeCounts = new Set<number>();
  for (let i = 0; checked < 200 && i < 4000; i++) {
    const problem = generateProblem("hundreds-model", `thou-${i}`);
    if (problem.variant?.id !== "thousands") continue;
    checked++;
    const figure = problem.public.figure;
    assert.equal(figure?.kind, "scene");
    if (figure?.kind !== "scene") continue;
    assert.ok(figure.scene.elements.length <= 64);
    const faces = new Map<string, number>();
    let blocks: { hundreds: number; tens: number; ones: number } | undefined;
    for (const element of figure.scene.elements) {
      if (element.type === "polygon" && element.id?.startsWith("thou")) {
        const cube = element.id.split("-")[0]!;
        faces.set(cube, (faces.get(cube) ?? 0) + 1);
      }
      if (element.type === "baseTen")
        blocks = {
          hundreds: element.hundreds,
          tens: element.tens,
          ones: element.ones,
        };
      if (element.type === "text") assert.equal(element.text, "Thousands");
    }
    assert.ok(blocks);
    assert.ok([...faces.values()].every((count) => count === 3));
    const cubes = faces.size;
    cubeCounts.add(cubes);
    assert.ok(cubes >= 1 && cubes <= 9);
    const value =
      cubes * 1000 + blocks!.hundreds * 100 + blocks!.tens * 10 + blocks!.ones;
    assert.equal(problem.answer, String(value));
    assert.equal(gradeAnswer(problem, problem.answer), true);
    assert.equal(gradeAnswer(problem, String(value + 10)), false);
    if (blocks!.ones >= 10) {
      regrouped++;
      const sideBySide = Number(
        `${cubes}${blocks!.hundreds}${blocks!.tens}${blocks!.ones}`,
      );
      const dropped = value - 10;
      assert.notEqual(sideBySide, value);
      assert.notEqual(dropped, value);
      assert.match(problem.explanation.join(" "), /ones make/);
    } else {
      assert.doesNotMatch(problem.explanation.join(" "), /ones make/);
    }
    for (const step of problem.explanation)
      for (const sentence of sentences(step))
        assert.ok(sentence.split(/\s+/).length <= 35, sentence);
    assert.equal(
      problem.public.prompt,
      "What number does this base-ten model show?",
    );
  }
  assert.equal(checked, 200);
  assert.ok(regrouped > 40 && regrouped < 100, `regrouped ${regrouped}`);
  assert.ok(cubeCounts.size >= 5);
});
