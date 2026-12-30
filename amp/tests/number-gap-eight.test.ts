import assert from "node:assert/strict";
import test from "node:test";
import katex from "katex";
import {
  generateProblem,
  generateProblemFor,
  gradeAnswer,
} from "../src/math/engine";
import { digitClue } from "../src/math/number-gap-eight";
import { random } from "../src/math/distribution-practice";

const math = (text: string) =>
  [...text.matchAll(/\$([^$]+)\$/g)].map((m) => m[1]!);

function typesets(text: string) {
  for (const bit of math(text))
    katex.renderToString(bit, { throwOnError: true });
}

test("place statements and select-every stay exact across 200 seeds", () => {
  const slots = [0, 0, 0, 0];
  let statements = 0;
  let selects = 0;
  let gap100 = 0;
  let decimals = 0;
  let down = 0;
  for (let i = 0; i < 800; i++) {
    const problem = generateProblem("digit-value-ratio", `ratio:${i}`);
    typesets(
      [
        problem.public.prompt,
        problem.hint,
        ...problem.explanation,
        ...(problem.public.response.kind === "choice"
          ? problem.public.response.options.map((o) => o.label)
          : []),
        ...(problem.public.response.kind === "multi-select"
          ? problem.public.response.options.map((o) => o.label)
          : []),
      ].join("\n"),
    );
    assert.equal(gradeAnswer(problem, problem.answer), true);
    if (problem.public.response.kind === "number") continue;
    if (problem.public.response.kind === "choice") {
      statements++;
      const options = problem.public.response.options;
      assert.equal(options.length, 4);
      assert.equal(new Set(options.map((o) => o.label)).size, 4);
      const key = options.findIndex((o) => o.id === problem.answer);
      slots[key]!++;
      // "has" is the shorter sentence for the two longest place names.
      const factors = options.map((o) => {
        assert.ok(o.label.length <= 120, o.label);
        const frac = o.label.match(
          /(?:is|has) \$\\frac\{1\}\{(\d+)\}\$ of the value/,
        );
        if (frac) return 1 / Number(frac[1]);
        return Number(
          o.label.match(/(?:is|has) \$(\d+)\$ times the value/)![1],
        );
      });
      // Independent: the power of ten of each named place, from the prompt.
      const power: Record<string, number> = {
        "hundred thousands": 5,
        "ten thousands": 4,
        thousands: 3,
        hundreds: 2,
        tens: 1,
        ones: 0,
        tenths: -1,
      };
      const prompt = problem.public.prompt;
      const inPlace = prompt.match(
        /compare the \$(\d)\$ in the ([a-z ]+) place with the \$\1\$ in the ([a-z ]+) place/,
      );
      const inDecimal = prompt.match(
        /Compare the \$(\d)\$ in \$([\d.]+)\$ with the \$\1\$ in \$([\d.]+)\$/,
      );
      const decimalPower = (token: string) =>
        token.includes(".") ? -token.split(".")[1]!.length : 0;
      const gap = inPlace
        ? power[inPlace[2]!]! - power[inPlace[3]!]!
        : decimalPower(inDecimal![2]!) - decimalPower(inDecimal![3]!);
      assert.ok([1, 2, -1, -2].includes(gap), prompt);
      if (Math.abs(gap) === 2) gap100++;
      if (gap < 0) down++;
      if (prompt.includes(".")) decimals++;
      const expected = 10 ** gap;
      assert.ok(Math.abs(factors[key]! - expected) < 1e-12, prompt);
      assert.equal(
        factors.filter((f) => Math.abs(f - expected) < 1e-12).length,
        1,
      );
      continue;
    }
    assert.equal(problem.public.response.kind, "multi-select");
    selects++;
    const response = problem.public.response;
    if (response.kind !== "multi-select") continue;
    const picked = new Set(JSON.parse(problem.answer) as string[]);
    assert.equal(picked.size, response.selectionCount);
    assert.ok(response.selectionCount === 2 || response.selectionCount === 3);
    for (const option of response.options) {
      const body = option.label.replaceAll("$", "").replaceAll("{,}", "");
      const marks = [...body.matchAll(/\\boxed\{(\d)\}|\\underline\{(\d)\}|(\d)/g)];
      let box = -1;
      let line = -1;
      const digits: number[] = [];
      for (const mark of marks) {
        if (mark[1]) {
          box = digits.length;
          digits.push(Number(mark[1]));
        } else if (mark[2]) {
          line = digits.length;
          digits.push(Number(mark[2]));
        } else digits.push(Number(mark[3]));
      }
      const n = digits.length;
      const ratio =
        (digits[box]! * 10 ** (n - 1 - box)) /
        (digits[line]! * 10 ** (n - 1 - line));
      assert.equal(picked.has(option.id), Math.abs(ratio - 10) < 1e-9);
    }
  }
  assert.ok(statements >= 20, `statements ${statements}`);
  assert.ok(selects >= 15, `selects ${selects}`);
  assert.ok(gap100 >= 8, `gap 100 ${gap100}`);
  assert.ok(decimals >= 8, `decimals ${decimals}`);
  // The one-tenth direction is a key as often as the ten-times direction.
  assert.ok(down >= statements * 0.3 && down <= statements * 0.7, `down ${down}`);
  const most = Math.max(...slots) / statements;
  assert.ok(most < 0.45, `choice slot ${most}`);
});

test("seven-digit rounding matches an independent half-up rule", () => {
  let seen = 0;
  let tenThousand = 0;
  let hundredThousand = 0;
  let halfway = 0;
  for (let i = 0; i < 240; i++) {
    const problem = generateProblem("round-large", `seven:${i}`);
    if (problem.variant?.id !== "seven-digit") continue;
    seen++;
    const found = problem.public.prompt.match(
      /Round ([\d,]+) to the nearest (ten thousand|hundred thousand)\./,
    )!;
    const n = Number(found[1]!.replaceAll(",", ""));
    const unit = found[2] === "ten thousand" ? 10_000 : 100_000;
    if (unit === 10_000) tenThousand++;
    else hundredThousand++;
    assert.ok(n >= 1_000_000 && n <= 9_999_999);
    const answer = Math.floor((n + unit / 2) / unit) * unit;
    assert.equal(Number(problem.answer), answer);
    assert.equal(gradeAnswer(problem, problem.answer), true);
    assert.equal(gradeAnswer(problem, String(answer + unit)), false);
    if (n % unit === unit / 2) halfway++;
    const other = unit === 10_000 ? 100_000 : 1_000_000;
    assert.notEqual(Math.floor((n + other / 2) / other) * other, answer);
    typesets([problem.public.prompt, problem.hint, ...problem.explanation].join("\n"));
  }
  assert.ok(seen >= 20, `seven-digit ${seen}`);
  assert.ok(tenThousand >= 8 && hundredThousand >= 8);
  assert.ok(halfway >= 1, "halfway digit");
});

test("a digit clue leaves exactly one five-digit choice", () => {
  const r = random("digit-clue-check", "fixed");
  let belowKey = 0;
  const places = new Set<string>();
  const relations = new Set<string>();
  let wide = 0;
  for (let i = 0; i < 200; i++) {
    const clue = digitClue(r);
    places.add(clue.place);
    relations.add(clue.relation);
    const unit = { ones: 1, tens: 10, hundreds: 100, thousands: 1000 }[
      clue.place
    ];
    const holds = (n: number) => {
      const got = Math.floor(n / unit) % 10;
      return clue.relation === "is"
        ? got === clue.digit
        : clue.relation === "greater"
          ? got > clue.digit
          : got < clue.digit;
    };
    const fits = clue.options.filter(
      (o) => o.n > clue.low && o.n < clue.high && holds(o.n),
    );
    assert.equal(fits.length, 1);
    assert.equal(fits[0]!.kind, "match");
    assert.equal(new Set(clue.options.map((o) => o.n)).size, 4);
    for (const o of clue.options) assert.ok(o.n >= 10_000 && o.n <= 99_999);
    // Every wrong choice fails exactly one of the three clues.
    for (const o of clue.options.filter((o) => o.kind !== "match"))
      assert.equal(
        [o.n > clue.low, o.n < clue.high, holds(o.n)].filter((ok) => !ok)
          .length,
        1,
      );
    const width = clue.high - clue.low;
    assert.ok(width >= 50 && width <= 3099);
    if (width >= 600) wide++;
    const inside = clue.options.find((o) => o.kind === "inside")!;
    if (inside.n < fits[0]!.n) belowKey++;
    const problem = generateProblem("number-between-bounds", `clue:${i}`);
    if (!problem.public.prompt.includes("digit is")) continue;
    assert.equal(problem.public.response.kind, "choice");
    assert.equal(gradeAnswer(problem, problem.answer), true);
    typesets(
      [problem.public.prompt, problem.hint, ...problem.explanation].join("\n"),
    );
  }
  assert.ok(belowKey > 60 && belowKey < 140, `below key ${belowKey}`);
  assert.equal(places.size, 4);
  assert.equal(relations.size, 3);
  assert.ok(wide > 60 && wide < 140, `wide ${wide}`);
});

test("three shaded groups and two bar models grade independently", () => {
  let grids = 0;
  let oneSum = 0;
  let twoSums = 0;
  let models = 0;
  for (let i = 0; i < 240; i++) {
    const grid = generateProblem("fraction-decompositions-select", `grid:${i}`);
    if (grid.variant?.id === "three-groups") {
      grids++;
      const scene = grid.public.figure;
      assert.equal(scene?.kind, "scene");
      if (scene?.kind !== "scene") continue;
      const rects = scene.scene.elements.filter((e) => e.type === "rect");
      const shaded = rects.filter(
        (e) => e.type === "rect" && e.fill && e.fill !== "paper",
      ).length;
      const total = rects.length;
      assert.ok(shaded > 0 && shaded < total);
      assert.ok(scene.scene.elements.length <= 64);
      const value = (label: string) =>
        [...label.matchAll(/\\frac\{(\d+)\}\{(\d+)\}/g)].reduce(
          (sum, m) => sum + Number(m[1]) / Number(m[2]),
          0,
        );
      const options =
        grid.public.response.kind === "choice" ||
        grid.public.response.kind === "multi-select"
          ? grid.public.response.options
          : [];
      const hits = options.filter(
        (o) => Math.abs(value(o.label) - shaded / total) < 1e-9,
      );
      if (grid.public.response.kind === "choice") {
        oneSum++;
        assert.equal(hits.length, 1);
        assert.equal(hits[0]!.id, grid.answer);
      } else {
        twoSums++;
        assert.equal(hits.length, 2);
        // Term count does not mark the keys: two two-term sums, one true.
        const terms = (label: string) => label.split("\\frac").length - 1;
        assert.equal(options.filter((o) => terms(o.label) === 2).length, 2);
        assert.deepEqual(
          hits.map((o) => o.id).sort(),
          JSON.parse(grid.answer).sort(),
        );
      }
      typesets([grid.public.prompt, grid.hint, ...grid.explanation].join("\n"));
    }
    const model = generateProblem("like-fraction-difference", `model:${i}`);
    if (!model.public.prompt.startsWith("How much more is shaded")) continue;
    models++;
    const scene = model.public.figure;
    assert.equal(scene?.kind, "scene");
    if (scene?.kind !== "scene") continue;
    const rows = new Map<number, { shaded: number; parts: number }>();
    for (const element of scene.scene.elements) {
      if (element.type !== "rect") continue;
      const y = Math.round(element.at[1]);
      const row = rows.get(y) ?? { shaded: 0, parts: 0 };
      row.parts++;
      if (element.fill === "accent-fill") row.shaded++;
      rows.set(y, row);
    }
    const ordered = [...rows.entries()].sort((a, b) => a[0] - b[0]);
    const second = ordered[0]![1];
    const first = ordered[1]![1];
    assert.equal(first.parts, second.parts);
    assert.ok(first.shaded > second.shaded);
    const diff = first.shaded - second.shaded;
    assert.equal(gradeAnswer(model, `${diff}/${first.parts}`), true);
    assert.equal(gradeAnswer(model, model.answer), true);
    assert.equal(gradeAnswer(model, `${diff}/${first.parts * 2}`), false);
    assert.equal(
      gradeAnswer(model, `${first.shaded + second.shaded}/${first.parts}`),
      false,
    );
    typesets([model.public.prompt, model.hint, ...model.explanation].join("\n"));
  }
  assert.ok(grids >= 15, `grids ${grids}`);
  assert.ok(oneSum >= 4 && twoSums >= 4, `${oneSum} one, ${twoSums} two`);
  assert.ok(models >= 15, `models ${models}`);
});

test("a client without the new choice surface still receives a number", () => {
  for (let i = 0; i < 40; i++) {
    const problem = generateProblemFor(
      "digit-value-ratio",
      `old:${i}`,
      [],
      undefined,
      [],
    );
    assert.equal(problem.public.response.kind, "number");
    if (problem.variant?.axes?.task) assert.equal(problem.public.templateVersion, 1);
  }
});
