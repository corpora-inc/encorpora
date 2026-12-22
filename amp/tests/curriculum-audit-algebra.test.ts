import { test } from "node:test";
import assert from "node:assert/strict";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import type { GeneratedProblem } from "../src/math/contracts";
import { parseLine } from "../src/math/expression";
import { checkMove, type Move } from "../src/math/structured-work";

const seeds = (n: number) => Array.from({ length: n }, (_, i) => `alg-${i}`);
const draws = (id: string, n = 200) =>
  seeds(n).map((seed) => generateProblem(id, seed));

/** Items that ask for every line, with their rows. */
const written = (id: string, n = 400) =>
  draws(id, n).flatMap((p) => {
    const r = p.public.response;
    if (
      r.kind !== "structured-work" ||
      r.mode !== "build" ||
      p.workGrading?.mode !== "derivation"
    )
      return [];
    return [{ p, rows: JSON.parse(p.answer) as string[][] }];
  });
const flip: Record<string, string> = {
  "<": ">",
  ">": "<",
  "<=": ">=",
  ">=": "<=",
  "=": "=",
};
const swapSides = (line: string) =>
  line
    .split(" or ")
    .map((part) => {
      const [, left, op, right] = /^(.+?)(<=|>=|<|>|=)(.+)$/.exec(part)!;
      return `${right}${flip[op!]}${left}`;
    })
    .join(" or ");
const right = (p: GeneratedProblem, rows: string[][]) =>
  gradeAnswer(p, JSON.stringify(rows));

/** The label of the right choice, without math marks. */
const key = (p: GeneratedProblem) => {
  const r = p.public.response;
  if (r.kind !== "choice" && r.kind !== "figure-choice")
    throw new Error(`${p.public.templateId}: a choice expected`);
  return r.options.find((o) => o.id === p.answer)!.label.replaceAll("$", "");
};
const wrongLabels = (p: GeneratedProblem) => {
  const r = p.public.response;
  return r.kind === "choice" || r.kind === "figure-choice"
    ? r.options.filter((o) => o.id !== p.answer).map((o) => o.label)
    : [];
};
/** Everything a learner can read or hear in one problem. */
const words = (p: GeneratedProblem): string[] => {
  const r = p.public.response;
  return [
    p.public.prompt,
    p.hint,
    ...p.explanation,
    ...Object.values(p.choiceFeedback ?? {}),
    ...("options" in r ? r.options.map((o) => o.label) : []),
  ];
};
/** Share of the draws for each value of `of`. */
const shares = (
  problems: GeneratedProblem[],
  of: (p: GeneratedProblem) => string,
) => {
  const counts: Record<string, number> = {};
  for (const p of problems) counts[of(p)] = (counts[of(p)] ?? 0) + 1;
  return Object.fromEntries(
    Object.entries(counts).map(([k, n]) => [k, n / problems.length]),
  );
};

test("a step is named for its operation in every step-reason type", () => {
  for (const p of draws("complete-square-step-property")) {
    const [before, after] = [...p.public.prompt.matchAll(/\$([^$]+)\$/g)].map(
      (m) => m[1]!,
    );
    const divided = /^\d+x\^2/.test(before!) && after!.startsWith("x^2");
    const moved = before!.endsWith("= 0");
    assert.equal(
      key(p),
      `${divided ? "Division" : moved ? "Subtraction" : "Addition"} property of equality`,
      p.public.prompt,
    );
    // The other name for the same step is not offered as a wrong answer.
    const twin = divided
      ? /Multiplication/
      : moved
        ? /Addition/
        : /Subtraction/;
    assert.ok(!wrongLabels(p).some((label) => twin.test(label)));
  }
});

test("two-radical coefficients are asked for in lowest terms", () => {
  const gcd = (a: number, b: number): number =>
    b ? gcd(b, a % b) : Math.abs(a);
  let reduced = 0;
  for (const p of draws("two-radical-steps", 300)) {
    assert.match(p.public.prompt, /divide by any common factor/);
    const response = p.public.response;
    if (response.kind !== "structured-work" || response.mode !== "build")
      continue;
    const rows = JSON.parse(p.answer) as string[][];
    const [a, b, c] = rows.map((row) => Number(row[0])) as [
      number,
      number,
      number,
    ];
    assert.equal(gcd(gcd(a, b), c), 1);
    assert.ok(a > 0);
    for (const x of rows.slice(3)) {
      const v = Number(x[0]);
      assert.equal(a * v * v + b * v + c, 0);
    }
    if (p.explanation.some((s) => s.includes("is a multiple of"))) reduced++;
  }
  assert.ok(reduced > 20);
});

test("the tide equation uses the letter the question gives the time", () => {
  for (const p of draws("tide-cosine-equation", 60)) {
    assert.match(key(p), /\}t\\right\)/);
    for (const text of words(p)) assert.doesNotMatch(text, /\}x\\right\)/);
  }
});

test("neither data set, neither survey and no number of roots is the usual answer", () => {
  const spread = shares(draws("standard-deviation-compare", 400), key);
  assert.equal(Object.keys(spread).length, 3);
  assert.ok(Object.values(spread).every((s) => s > 0.2 && s < 0.45));
  // Some sets share a range, so the range does not decide the comparison.
  const sameRange = draws("standard-deviation-compare", 400).filter((p) => {
    const [a, b] = [
      ...p.public.prompt.matchAll(/set [AB] is ([\d, ]+)\./g),
    ].map((m) => m[1]!.split(", ").map(Number));
    return a![0] === b![0] && a!.at(-1) === b!.at(-1) && !/equal/.test(key(p));
  });
  assert.ok(sameRange.length > 60);

  const margin = shares(draws("sample-size-margin", 400), key);
  assert.ok(
    margin["Survey A generally has a smaller margin of error."]! > 0.08,
  );
  assert.ok(
    margin["Survey B generally has a smaller margin of error."]! > 0.08,
  );
  assert.ok(
    margin["The two surveys have about the same margin of error."]! > 0.08,
  );
  assert.ok(Object.values(margin).every((s) => s < 0.35));

  const roots = shares(draws("rational-two-denominators", 400), (p) =>
    /only/.test(key(p)) ? "one" : /No/.test(key(p)) ? "none" : "both",
  );
  assert.ok(roots.one! < 0.55 && roots.both! > 0.25 && roots.none! > 0.1);

  const odd = shares(draws("odd-sine-parameters", 400), key);
  assert.ok(odd["C=0 and D=0"]! < 0.3);

  const count = shares(draws("rational-abs-solution-count", 400), key);
  for (const n of ["0", "1", "2", "3"]) assert.ok(count[n]! > 0.08, n);
  assert.ok(Object.values(count).every((s) => s < 0.45));
  const bare = draws("rational-abs-solution-count", 400).filter(
    (p) => !p.public.figure,
  );
  assert.ok(bare.length > 120 && bare.length < 280);
  for (const p of bare) assert.doesNotMatch(p.public.prompt, /graphs/);
});

test("four times the sample gives half the margin of error", () => {
  let numeric = 0;
  for (const p of draws("sample-size-margin", 300)) {
    const m =
      /Survey A samples (\d+) people and has a margin of error of about ([\d.]+) .* Survey B samples (\d+)/.exec(
        p.public.prompt,
      );
    if (!m) continue;
    numeric++;
    const expected = Number(m[2]) * Math.sqrt(Number(m[1]) / Number(m[3]));
    assert.ok(Math.abs(Number.parseFloat(key(p)) - expected) < 1e-3);
  }
  assert.ok(numeric > 60);
});

test("a system's description names each line and side, and the origin may be outside", () => {
  let outside = 0,
    total = 0;
  for (const p of draws("half-plane-inequality", 400)) {
    if (p.variant?.id !== "choose-system") continue;
    total++;
    assert.match(
      key(p),
      /both (below|above) the (dashed|solid) line y = .+ and (below|above) the (dashed|solid) line y = /,
    );
    if (/is not in the solution set/.test(p.explanation.join(" "))) outside++;
  }
  assert.ok(total > 80 && outside > total / 3);
});

test("a quadratic's extreme is not the last number of the question", () => {
  const items = draws("quadratic-vertex", 400);
  const last = items.filter(
    (p) =>
      p.answer ===
      /([+-]) (\d+)\$[^$]*$/
        .exec(p.public.prompt)
        ?.slice(1)
        .join("")
        .replace("+", ""),
  );
  assert.ok(last.length < items.length * 0.35);
  assert.equal(new Set(items.map((p) => p.variant!.id)).size, 8);
  for (const p of items) {
    assert.ok(gradeAnswer(p, p.answer));
    assert.ok(!gradeAnswer(p, String(Number(p.answer) + 1)));
  }
});

test("rational expressions are asked with letters, never as a fraction sum", () => {
  for (const p of draws("rational-expression-operation", 300)) {
    assert.doesNotMatch(p.public.prompt, /Which number equals/);
    for (const text of words(p)) assert.doesNotMatch(text, /twin|this draw/);
  }
});

test("no generator talk or plants with a will reach the learner", () => {
  for (const p of draws("nonlinear-system-solve", 300))
    for (const text of words(p)) {
      assert.doesNotMatch(text, /stored|Plot every|shown on the grid/);
    }
  let plants = 0;
  for (const p of draws("study-design-choice", 300)) {
    const text = words(p).join(" ");
    if (!text.includes("bean plants")) continue;
    plants++;
    assert.doesNotMatch(text, /plants themselves|plants who|chose themselves/);
  }
  assert.ok(plants > 20);
});

test("a graph's label says what is drawn, not which mistake it is", () => {
  for (const id of ["sinusoid-parameters", "piecewise-reading"]) {
    let figures = 0;
    for (const p of draws(id, 300)) {
      const r = p.public.response;
      if (r.kind !== "figure-choice") continue;
      figures++;
      assert.equal(new Set(r.options.map((o) => o.label)).size, 4);
      for (const { label } of r.options) {
        assert.doesNotMatch(
          label,
          /signed height|reversed|opposite sides|reverse height|\d\.\d{3}/,
        );
        assert.match(
          label,
          /^(Sine|Cosine) graph from |^Three steps |^Rises |^Falls /,
        );
      }
    }
    assert.ok(figures > 60, id);
  }
});

test("an equation can be chosen from the sum and product of its solutions", () => {
  const items = draws("quadratic-root-relations", 300).filter((p) =>
    p.public.prompt.includes("add to"),
  );
  assert.ok(items.length > 40);
});

test("a denominator with two terms is cleared by its conjugate", () => {
  const items = draws("rationalize-radical-denominator", 300).filter((p) =>
    /\\frac\{\d+\}\{\d+ [+-] /.test(p.public.prompt),
  );
  assert.ok(items.length > 60);
  const value = (tex: string) =>
    Number(
      new Function(
        `return ${tex
          .replace(/\\frac\{(\d+)\}\{(\d+)\}/g, "($1/$2)")
          .replace(/([\d)])\\sqrt/g, "$1*\\sqrt")
          .replace(/\\sqrt\{(\d+)\}/g, "Math.sqrt($1)")}`,
      )(),
    );
  for (const p of items) {
    const [, k, bottom] = /\\frac\{(\d+)\}\{(.+)\}\$/.exec(p.public.prompt)!;
    const expected = Number(k) / value(bottom!);
    assert.ok(Math.abs(value(key(p)) - expected) < 1e-9, p.public.prompt);
    for (const label of wrongLabels(p))
      assert.ok(
        Math.abs(value(label.replaceAll("$", "")) - expected) > 1e-6,
        label,
      );
  }
});

test("coefficients and signs are written as a book prints them", () => {
  const raw =
    /(?<![\d.^}{\\])1(?:x|i\^|a\b|b\b|\\pi|\(x)|-1x|\(x-0\)|[+-]\s*\(-\d+\)(?=[}&$)=]|\s*\/)|\+0(?![.\d])|\)\/-|x-\(-/;
  for (const id of [
    "quadratic-parameter-root",
    "quadratic-vertex",
    "quadratic-inequality-interval",
    "system-model-value",
    "degree-radian-conversion",
    "unit-circle-coordinate",
    "powers-of-i-sum",
    "rational-expression-operation",
    "graph-sqrt-points",
    "inverse-expression",
    "sinusoid-parameters",
  ])
    for (const p of draws(id, 300))
      for (const text of [p.public.prompt, p.hint, ...wrongLabels(p)])
        assert.doesNotMatch(text, raw, `${id} ${p.public.seed}`);
  for (const p of draws("piecewise-reading", 300))
    assert.doesNotMatch(p.public.prompt, raw, p.public.seed);
  for (const p of draws("unit-circle-coordinate", 100))
    for (const label of [key(p), ...wrongLabels(p)])
      assert.doesNotMatch(label, /\{-/);
});

test("the roots of a factored quadratic may be listed in either order", () => {
  const items = written("solve-justify-quadratic");
  assert.ok(items.length > 20);
  for (const { p, rows } of items) {
    const last = rows.at(-1)!;
    const turned = last[0]!.split(" or ").reverse().join(" or ");
    assert.ok(
      right(p, [...rows.slice(0, -1), [turned, last[1]!]]),
      `${p.public.seed}: ${turned}`,
    );
    // A wrong root is still wrong in either place.
    const [a, b] = last[0]!.split(" or ") as [string, string];
    for (const bad of [`${a} or x=99`, `x=99 or ${a}`, `x=99 or ${b}`, a])
      assert.ok(!right(p, [...rows.slice(0, -1), [bad, last[1]!]]), bad);
    // The reason must still name the move.
    assert.ok(!right(p, [...rows.slice(0, -1), [turned, "fa"]]));
  }
});

test("a line may be written with its sides swapped when the named property gives it", () => {
  for (const id of [
    "solve-justify-formula",
    "solve-justify-linear",
    "solve-justify-inequality",
    "solve-justify-quadratic",
  ]) {
    const items = written(id);
    assert.ok(items.length > 20, id);
    for (const { p, rows } of items) {
      const own = rows.filter(([, reason]) => reason !== "sy");
      for (let i = 0; i < own.length; i++) {
        const lines = own.map((row, j) =>
          j === i ? [swapSides(row[0]!), row[1]!] : row,
        );
        assert.ok(right(p, lines), `${id} ${p.public.seed}: ${lines[i]}`);
      }
    }
  }
});

test("a formula solved in one written line is right, and a wrong one is not", () => {
  const p = written("solve-justify-formula").find(({ p }) =>
    p.public.prompt.includes("d=rt"),
  )!.p;
  assert.ok(right(p, [["t=d/r", "di"]]));
  assert.ok(right(p, [["d/r=t", "di"]]));
  assert.ok(
    right(p, [
      ["d/r=t", "di"],
      ["t=d/r", "sy"],
    ]),
  );
  for (const row of [
    ["t=r/d", "di"],
    ["t=d/r", "mu"],
    ["t=d/r", "sy"],
    ["t=dr", "di"],
  ])
    assert.ok(!right(p, [row]), row.join(" "));
});

test("a swapped inequality keeps its meaning, never its printed sign", () => {
  const { p, rows } = written("solve-justify-inequality").find(({ rows }) =>
    /^x[<>]/.test(rows.at(-1)![0]!),
  )!;
  const last = rows.at(-1)!;
  const [, op, bound] = /^x([<>]=?)(.+)$/.exec(last[0]!)!;
  const end = (line: string) => [...rows.slice(0, -1), [line, last[1]!]];
  assert.ok(right(p, end(`${bound}${flip[op!]}x`)));
  assert.ok(!right(p, end(`${bound}${op}x`)));
});

test("reading a line from its other side never lets the wrong reason through", () => {
  const step = (a: string, b: string, move: Move) => {
    const read = (text: string) => {
      const parsed = parseLine(text, {
        variables: ["x"],
        relations: true,
        compound: true,
        powers: true,
      });
      assert.ok(parsed.ok);
      return parsed.line;
    };
    return checkMove(read(a), read(b), move).ok;
  };
  assert.ok(step("9=x", "x=9", "symmetric"));
  assert.ok(!step("2x+x=9", "3x=9", "symmetric"));
  for (const move of ["combine", "distribute", "commute", "factor"] as const)
    assert.ok(!step("x=9", "9=x", move), move);
  assert.ok(step("x+6=0 or x-1=0", "1=x or x=-6", "subtract"));
  assert.ok(!step("x+6=0 or x-1=0", "x=-1 or x=6", "subtract"));
  assert.ok(!step("x+6=0 or x-1=0", "x-1=0 or x+6=0", "subtract"));
  // Changing every sign is multiplying or dividing by -1. Read from the other
  // side it looks like adding both sides, but nobody made that move.
  for (const [a, b] of [
    ["-x<-4", "x>4"],
    ["-x>=2", "x<=-2"],
    ["-x=-4", "x=4"],
    ["-2x=6", "2x=-6"],
    ["1-x=0", "x-1=0"],
    ["-x=1 or -x=2", "x=-1 or x=-2"],
  ] as const) {
    for (const move of ["add", "subtract"] as const)
      assert.ok(!step(a, b, move), `${a} to ${b} by ${move}`);
    assert.ok(step(a, b, "divide"), `${a} to ${b}`);
    assert.ok(step(a, b, "multiply"), `${a} to ${b}`);
  }
  assert.ok(step("-x<-4", "4<x", "divide"));
  assert.ok(step("-x<-4", "4<x", "add"), "add x and 4 to both sides");
  assert.ok(step("x-4=9", "13=x", "add"));
  // One of the parts has to make the named move.
  assert.ok(!step("x+5=0 or x+4=0", "x=-5 or x=-4", "add"));
  assert.ok(step("x+5=0 or x+4=0", "x=-5 or x=-4", "subtract"));
  assert.ok(!step("x-5=0 or x-4=0", "x=5 or x=4", "subtract"));
  assert.ok(step("x-5=0 or x+4=0", "x=5 or x=-4", "add"));
  assert.ok(step("x-5=0 or x+4=0", "x=5 or x=-4", "subtract"));
  // The symmetric property only trades the sides.
  assert.ok(!step("6(x+3)+8=20", "20=6x+18+8", "symmetric"));
  assert.ok(!step("2x+3x=10", "10=5x", "symmetric"));
  assert.ok(!step("x^2+5x-6=0", "0=(x+6)(x-1)", "symmetric"));
  assert.ok(step("6(x+3)+8=20", "20=6(x+3)+8", "symmetric"));
  assert.ok(step("x+2=5", "5=2+x", "symmetric"));
});
