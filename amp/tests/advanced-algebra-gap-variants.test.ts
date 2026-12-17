import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  generateProblem,
  generateProblemFor,
  gradeAnswer,
  templates,
} from "../src/math/engine";
import {
  generatedProblemSchema,
  figureCapabilities,
  responseCapabilities,
} from "../src/math/contracts";
import {
  advancedAlgebraGapEntries,
  advancedAlgebraGapProblem,
  absoluteOutputItem,
} from "../src/math/advanced-algebra-gap-variants";
import { rng, type Item } from "../src/math/number-geometry-clause-kit";
import { q } from "../src/math/advanced-algebra-gap-kit";
import { clearSquareItem } from "../src/math/clear-square-gap";
import { negativePowerItem } from "../src/math/negative-power-gap";
import { monomialRuleItem, monomialTex } from "../src/math/monomial-rule-gap";
import { exponentialInterceptItem } from "../src/math/exponential-intercept-gap";
import { typographyIssues } from "./fixtures/math-typography";
import { revealsAnswer } from "./fixtures/hint-rules";
import { clauseMethods } from "../src/content/clause-methods";
import { problemLesson } from "../src/content/problem-lessons";
import { releasedItems } from "../src/curriculum/released-items";

const meta = (id: string) => templates.find((t) => t.id === id)!;
const forced = (id: string, task: string, seed: string) =>
  advancedAlgebraGapProblem(meta(id), seed, task)!;
const records = Object.entries(advancedAlgebraGapEntries).flatMap(([id, e]) =>
  e.tasks.flatMap((task) =>
    Array.from({ length: 200 }, (_, i) =>
      forced(id, task, `advanced-gap-${i}`),
    ),
  ),
);

test("each added algebra task has 200 exact independent checks and shuffled answers", () => {
  for (const [id, e] of Object.entries(advancedAlgebraGapEntries))
    for (const task of e.tasks) {
      const ps = records.filter(
        (p) => p.public.templateId === id && p.variant!.id === task,
      );
      assert.equal(ps.length, 200);
      assert.equal(
        new Set(ps.map((p) => p.answer)).size,
        4,
        `${task}: all answer positions`,
      );
      assert.ok(clauseMethods[task]?.watch);
      assert.ok(clauseMethods[task]!.method.length >= 2);
      for (const p of ps) {
        generatedProblemSchema.parse(p);
        assert.deepEqual(p, forced(id, task, p.public.seed));
        assert.ok(gradeAnswer(p, p.answer));
        assert.equal(revealsAnswer(p, false), false, `${task}: ${p.hint}`);
        assert.equal(p.public.response.kind, "choice");
        if (p.public.response.kind !== "choice")
          throw new Error("Choice expected");
        assert.equal(
          new Set(p.public.response.options.map((o) => o.label)).size,
          4,
        );
        for (const o of p.public.response.options)
          assert.equal(gradeAnswer(p, o.id), o.id === p.answer);
        for (const text of [
          p.public.prompt,
          p.hint,
          ...p.explanation,
          ...p.public.response.options.map((o) => o.label),
          ...Object.values(p.choiceFeedback ?? {}),
        ])
          assert.deepEqual(typographyIssues(text), [], text);
      }
    }
  const result = spawnSync(
    "python3",
    ["scripts/advanced_algebra_gap_math_oracle.py"],
    {
      input: records.map((p) => JSON.stringify(p)).join("\n"),
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.ok(result.stdout.includes(`${records.length} problems passed`));
});

test("production dispatch and capability fallback reach the added tasks", () => {
  const examples = [];
  for (const [id, e] of Object.entries(advancedAlgebraGapEntries)) {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = generateProblemFor(
        id,
        `reach-${i}`,
        figureCapabilities,
        undefined,
        responseCapabilities,
      );
      if (!e.tasks.includes(p.variant?.id ?? "")) continue;
      seen.add(p.variant!.id);
      examples.push(p);
      if (meta(id).hasNumericVariants) {
        const old = generateProblemFor(
          id,
          `reach-${i}`,
          figureCapabilities,
          undefined,
          [],
        );
        assert.ok(["number", "fraction"].includes(old.public.response.kind));
        assert.deepEqual(old, generateProblem(id, `reach-${i}`, 1));
      }
    }
    assert.deepEqual([...seen].sort(), [...e.tasks].sort());
  }
  const result = spawnSync(
    "python3",
    [
      "-c",
      "import sys,json,runpy; sys.path.insert(0,'scripts'); m=runpy.run_path('scripts/independent-math-review.py'); [m['review_clause_variant'](json.loads(line)) for line in sys.stdin if line.strip()]",
    ],
    {
      input: examples.map((p) => JSON.stringify(p)).join("\n"),
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("all historical algebra versions preserve complete bytes including problem ids", () => {
  // Captured from trunk before adding these tasks. Never replace to accept changed replay.
  const digests: [string, number, string][] = [
    [
      "absolute-value-transformed-equation",
      1,
      "479415ed3183290e47fda438273469528b988a400b98fe8eac97bcd55d0f4d52",
    ],
    [
      "solve-square-cube-equation",
      1,
      "5507811de413e60aa43c00c3bd0ca89568e5e391fac779c1d7a5c5835d58c5af",
    ],
    [
      "solve-square-cube-equation",
      2,
      "09be5fd42834528d6231d835b0c31aa2d321ab6bed590ca098dc9d9e97abc2e3",
    ],
    [
      "negative-integer-power",
      1,
      "3f99810e8eab768ff9b04abd39f016c84c92e3f1e085d6718adc7265a1ef0faf",
    ],
    [
      "rg-exponent-monomial-power",
      1,
      "c3b6a06c4e532ac8cabaa0313c46b8d31ee2a66597ad97ad4a9802f363a005ee",
    ],
    [
      "exponential-model-value",
      1,
      "8310a78de22043c60ae66499276f3b8bf78ff525cbb734febce908cfd3e6361b",
    ],
  ];
  for (const [id, version, expected] of digests) {
    const hash = createHash("sha256");
    for (let i = 0; i < 200; i++)
      hash.update(
        JSON.stringify(generateProblem(id, `adv-a-replay-${i}`, version)),
      );
    assert.equal(hash.digest("hex"), expected, `${id} v${version}`);
  }
});

test("absolute-output difference checks both branches and combines like terms", () => {
  const p = absoluteOutputItem(
    rng("acceptance", "absolute"),
    "like-terms",
    "integer",
    {
      a: 1,
      b: -5,
      c: 0,
      d: 0,
      p: 2,
      q: 7,
      t: q(3),
      u: q(7),
    },
  );
  assert.match(p.prompt, /f\(3\)-f\(u\)=-20/);
  assert.equal(p.response.kind, "choice");
  if (p.response.kind !== "choice") return;
  assert.equal(p.response.options.find((o) => o.id === p.answer)!.label, "$7$");
  assert.ok(!p.response.options.some((o) => o.label === "$-7$"));
});

test("new versions avoid checker notation and copied numeric answers", () => {
  for (const seed of [16, 64]) {
    const p = generateProblem("absolute-value-transformed-equation", `precheck:${seed}`, 2);
    assert.doesNotMatch(p.public.prompt, /(?<!\d)1x/);
  }
  for (const seed of [8, 525, 32, 204]) {
    const p = generateProblem("rg-exponent-monomial-power", `precheck:${seed}`, 2);
    assert.doesNotMatch(p.explanation.join(" "), /\+\(0\)/);
  }
  for (const seed of [17, 19]) {
    const p = generateProblem("rg-exponent-monomial-power", `precheck:${seed}`, 2);
    for (const text of [p.hint, ...p.explanation, ...Object.values(p.choiceFeedback ?? {})])
      assert.doesNotMatch(text.replace(/\$[^$]*\$/g, ""), /-\d/);
  }
  let symbolic = 0, halfLife = 0;
  for (let i = 0; i < 1200; i++) {
    const p = generateProblem("exponential-model-value", `precheck:${i}`, 2);
    if (p.public.response.kind !== "number") continue;
    const symbolicMatch = /^For \$f\(t\) = (\d+) .*?what is \$f\((\d+)\)/.exec(p.public.prompt);
    if (symbolicMatch) {
      symbolic++;
      const ratio = /\\frac\{(\d+)\}\{(\d+)\}/.exec(p.public.prompt);
      const base = ratio ? Number(ratio[1]) / Number(ratio[2]) :
        Number(/\\cdot (\d+)/.exec(p.public.prompt)![1]);
      assert.ok(Math.abs(Number(p.answer) - Number(symbolicMatch[1]) * base ** Number(symbolicMatch[2])) < 1e-9);
    } else if (p.public.prompt.includes("dose of a medicine")) {
      halfLife++;
      const values = p.public.prompt.match(/\d+/g)!.map(Number);
      assert.equal(Number(p.answer), values[0]! / 2 ** (values[2]! / values[1]!));
    } else continue;
    for (const token of p.public.prompt.match(/\d+/g) ?? [])
      assert.equal(gradeAnswer(p, token), false, `${p.public.prompt}: ${token}`);
  }
  assert.ok(symbolic > 40 && halfLife > 40);
});

test("current rational square and cube choices balance root counts and magnitudes", () => {
  let checked = 0;
  const value = (s: string) => {
    const fraction = /\\frac\{(\d+)\}\{(\d+)\}/.exec(s);
    return fraction ? Number(fraction[1]) / Number(fraction[2]) : Number(s);
  };
  for (let i = 0; i < 1200; i++) {
    const p = generateProblem("solve-square-cube-equation", `precheck:${i}`, 3);
    if (p.variant?.id !== "positive-rational-powers") continue;
    assert.equal(p.public.response.kind, "choice");
    if (p.public.response.kind !== "choice") continue;
    const options = p.public.response.options;
    assert.equal(options.filter((o) => o.label.includes("\\text{ or }")).length, 2);
    assert.equal(new Set(options.map((o) => o.label)).size, 4);
    const equation = /x\^\{([23])\}=(.*?)\$/.exec(p.public.prompt)!;
    const power = Number(equation[1]), target = value(equation[2]!);
    for (const option of options) {
      const roots = option.label.slice(1, -1).split("\\text{ or }").map((part) => {
        const text = part.slice(2), sign = text.startsWith("-") ? -1 : 1;
        const magnitude = sign < 0 ? text.slice(1) : text;
        const radical = /\\sqrt\[3\]\{(\d+)\}/.exec(magnitude);
        return sign * (radical ? Math.cbrt(Number(radical[1])) : value(magnitude));
      });
      const valid = roots.length === (power === 2 ? 2 : 1) &&
        roots.every((root) => Math.abs(root ** power - target) < 1e-8);
      assert.equal(option.id === p.answer, valid, `${p.public.prompt}: ${option.label}`);
    }
    checked++;
  }
  assert.ok(checked >= 200);
});

const correctLabel = (p: Item) => {
  assert.equal(p.response.kind, "choice");
  if (p.response.kind !== "choice") throw new Error("Choice required");
  return p.response.options.find((o) => o.id === p.answer)!.label;
};
const number = (label: string) => {
  const text = label.replaceAll("$", "").replaceAll("{,}", "");
  const f = /^(-?)\\frac\{(\d+)\}\{(\d+)\}$/.exec(text);
  return f ? ((f[1] ? -1 : 1) * Number(f[2])) / Number(f[3]) : Number(text);
};
const denominator = (label: string) =>
  /\\frac\{\d+\}\{(\d+)\}/.exec(label)?.[1] ?? "1";

test("scalar choices share the key's denominator and are not always largest", () => {
  for (const task of [
    "absolute-output-difference",
    "clear-square-denominator",
    "clear-square-coefficient",
    "clear-square-function",
  ]) {
    const ps = records.filter(
      (p) =>
        p.variant!.id === task &&
        (task === "absolute-output-difference" ||
          p.variant!.axes!["answer-format"] === "one-input"),
    );
    const ranks = new Set<number>();
    for (const p of ps) {
      if (p.public.response.kind !== "choice")
        throw new Error("Choice required");
      const key = p.public.response.options.find((o) => o.id === p.answer)!;
      assert.ok(
        p.public.response.options.some(
          (o) =>
            o.id !== p.answer &&
            denominator(o.label) === denominator(key.label),
        ),
        p.public.seed,
      );
      const ds = p.public.response.options.map((o) => denominator(o.label));
      assert.ok(
        ds.every((d) => ds.filter((other) => other === d).length >= 2),
        `${task}/${p.public.seed}: lone denominator`,
      );
      ranks.add(
        p.public.response.options.filter(
          (o) => number(o.label) < number(key.label),
        ).length,
      );
    }
    assert.ok(
      ranks.size > 1 && [...ranks].some((rank) => rank < 3),
      `${task}: numerical rank varies`,
    );
  }
  for (const seed of [
    "review-0",
    "review-1",
    "review-18",
    "review-19",
    "review-113",
    "review-524",
    "review-1224",
  ]) {
    const p = forced(
      "absolute-value-transformed-equation",
      "absolute-output-difference",
      seed,
    );
    if (p.public.response.kind !== "choice") throw new Error("Choice required");
    const key = p.public.response.options.find((o) => o.id === p.answer)!;
    assert.ok(
      p.public.response.options.some(
        (o) =>
          o.id !== p.answer && denominator(o.label) === denominator(key.label),
      ),
    );
    const ds = p.public.response.options.map((o) => denominator(o.label));
    assert.ok(ds.every((d) => ds.filter((other) => other === d).length >= 2));
  }
});

test("original acceptance models cover clearing, reciprocals, signed monomials and intercepts", () => {
  const r = rng("acceptance", "advanced-algebra");
  const roots = clearSquareItem(
    r,
    "clear-square-denominator",
    "all-roots",
    "integer",
    { scale: q(6), offset: q(0), root: q(12) },
  );
  assert.equal(correctLabel(roots), "$\\{-12,12\\}$");
  const input = clearSquareItem(
    r,
    "clear-square-function",
    "one-input",
    "integer",
    { scale: q(2), offset: q(-11), root: q(5) },
  );
  assert.match(input.prompt, /f\(x\)=39/);
  assert.equal(Math.abs(number(correctLabel(input))), 5);
  const reciprocal = negativePowerItem(r, "negative-power-reciprocal", {
    base: 7,
    exponent: 3,
  });
  assert.ok(
    ["$(\\frac{1}{7})^{3}$", "$\\frac{1}{7^{3}}$"].includes(
      correctLabel(reciprocal),
    ),
  );
  assert.equal(
    monomialTex({ c: q(3), e: [-2, -3, 0] }),
    "\\frac{3}{x^{2}y^{3}}",
  );
  const quotient = monomialRuleItem(
    r,
    "monomial-quotient",
    "two",
    "denominator-only",
    {
      left: { c: q(12), e: [3, -2, 0] },
      right: { c: q(4), e: [5, 1, 0] },
      power: 1,
    },
  );
  assert.equal(correctLabel(quotient), "$\\frac{3}{x^{2}y^{3}}$");
  const product = monomialRuleItem(r, "monomial-product", "three", "", {
    left: { c: q(2), e: [-1, 2, 1] },
    right: { c: q(-3), e: [4, -3, 2] },
    power: 1,
  });
  assert.equal(correctLabel(product), "$-\\frac{6x^{3}z^{3}}{y}$");
  const combined = monomialRuleItem(r, "monomial-power-product", "two", "", {
    left: { c: q(2), e: [-2, 0, 0] },
    right: { c: q(3), e: [-1, 0, 0] },
    power: -2,
  });
  assert.equal(correctLabel(combined), "$\\frac{3x^{3}}{4}$");
  assert.equal(
    correctLabel(exponentialInterceptItem(r, { a: -12, b: q(3), k: 31 })),
    "$(0,19)$",
  );
});

test("bare variable quotients and the separately multiplied denominator factor are reachable", () => {
  const r = rng("acceptance", "grouping");
  const quotient = monomialRuleItem(r, "monomial-quotient", "two", "", {
    left: { c: q(1), e: [8, 3, 0] },
    right: { c: q(1), e: [2, 11, 0] },
    power: 1,
  });
  assert.equal(correctLabel(quotient), "$\\frac{x^{6}}{y^{8}}$");
  for (const [representation, power] of [
    ["power-over-factor", -3],
    ["reciprocal-product", 3],
  ] as const) {
    const p = monomialRuleItem(
      r,
      "monomial-denominator-power",
      "",
      representation,
      {
        left: { c: q(4), e: [2, 0, 0] },
        right: { c: q(1), e: [1, 0, 0] },
        power,
      },
    );
    assert.equal(correctLabel(p), "$\\frac{1}{64x^{7}}$");
    assert.ok(
      !correctLabel(p).includes("x^{9}"),
      "Trailing factor was not raised to the power",
    );
  }
});

test("new tasks retain the specified ranges and record only applicable axes", () => {
  const productKeys = records
    .filter((p) => p.variant!.id === "negative-power-products")
    .map((p) => {
      if (p.public.response.kind !== "choice")
        throw new Error("Choice required");
      return p.public.response.options.find((o) => o.id === p.answer)!.label;
    });
  assert.equal(
    new Set(productKeys.map((s) => /^\$\d+\^\{-/.test(s))).size,
    2,
    "Product factor order varies",
  );
  const absolute = records.filter(
    (p) => p.variant!.id === "absolute-output-difference",
  );
  assert.deepEqual(
    new Set(absolute.map((p) => p.variant!.axes!.representation)),
    new Set(["like-terms", "affine"]),
  );
  // |px-qx| is even: a listed u and -u would share one output, so neither
  // could be the single answer. No such pair, and no zero or bracketed term.
  for (const p of absolute)
    if (
      p.variant!.axes!.representation === "like-terms" &&
      p.public.response.kind === "choice"
    ) {
      const labels = p.public.response.options.map((o) => o.label);
      assert.ok(!labels.some((l) => labels.includes(l.replace("$", "$-"))));
      const inside = /\|([^|]*)\|/.exec(p.public.prompt)![1]!;
      assert.ok(!/\(|\b0x/.test(inside), p.public.prompt);
    }
  for (const task of [
    "clear-square-denominator",
    "clear-square-coefficient",
    "clear-square-function",
  ]) {
    const ps = records.filter((p) => p.variant!.id === task);
    assert.equal(
      new Set(ps.map((p) => p.variant!.axes!["answer-format"])).size,
      2,
    );
    assert.equal(
      new Set(ps.map((p) => p.variant!.axes!["number-domain"])).size,
      2,
    );
    // Denominators under x^2 print as whole numbers; the other forms are signed.
    if (task === "clear-square-denominator")
      assert.ok(
        ps.every((p) => /\\frac\{x\^2\}\{\d+\}/.test(p.public.prompt)),
      );
    else assert.ok(ps.some((p) => p.public.prompt.includes("-")));
    // One listed input never offers both x and -x: both or neither would work.
    for (const p of ps)
      if (
        p.variant!.axes!["answer-format"] === "one-input" &&
        p.public.response.kind === "choice"
      ) {
        const labels = p.public.response.options.map((o) => o.label);
        assert.ok(
          !labels.some((l) => labels.includes(l.replace("$", "$-"))),
          p.public.prompt,
        );
      }
  }
  const powers = records.filter(
    (p) => p.public.templateId === "negative-integer-power",
  );
  assert.deepEqual(
    new Set(powers.map((p) => Number(/\$(\d+)\^/.exec(p.public.prompt)![1]))),
    new Set([2, 3, 4, 5, 6, 7, 8, 9]),
  );
  assert.deepEqual(
    new Set(
      powers.map((p) => Number(/\^\{-(\d+)\}/.exec(p.public.prompt)![1])),
    ),
    new Set([1, 2, 3, 4, 5, 6]),
  );
  const mono = records.filter(
    (p) => p.public.templateId === "rg-exponent-monomial-power",
  );
  assert.deepEqual(
    new Set(
      mono
        .filter((p) => p.variant!.id === "monomial-quotient")
        .map((p) => p.variant!.axes!["target-expression"]),
    ),
    new Set(["mixed-powers", "denominator-only"]),
  );
  for (const p of mono) {
    if (p.variant!.id === "monomial-denominator-power")
      assert.equal(p.variant!.axes!.variables, undefined);
    else assert.equal(p.variant!.axes!.representation, undefined);
  }
  assert.ok(mono.some((p) => p.public.prompt.includes("^{-12}")));
  assert.ok(mono.some((p) => p.public.prompt.includes("^{30}")));
  const exp = records.filter(
    (p) => p.variant!.id === "exponential-symbolic-intercept",
  );
  assert.ok(
    exp.some((p) => /f\(x\)=\(-([3-9]|[12]\d|30)\)\(/.test(p.public.prompt)),
  );
  assert.equal(
    new Set(exp.map((p) => /\)?\(([^()]*)\)\^x/.exec(p.public.prompt)![1]))
      .size,
    7,
  );
  // Every intercept choice sits on the y-axis; no swapped pair repeats the key.
  for (const p of exp)
    if (p.public.response.kind === "choice")
      assert.ok(p.public.response.options.every((o) => o.label.startsWith("$(0,")));
  const signedProducts = mono.filter(
    (p) => p.variant!.axes!["exponent-form"] === "signed",
  );
  assert.ok(signedProducts.length > 20, "Inline signed-exponent products");
  assert.ok(
    signedProducts.some(
      (p) =>
        p.public.response.kind === "choice" &&
        p.public.response.options.some((o) => o.label.includes("^{-")),
    ),
  );
});

test("new task help stays on its task and legacy help stays on its historical surface", () => {
  for (const [id, e] of Object.entries(advancedAlgebraGapEntries)) {
    for (const task of e.tasks) {
      const active = forced(id, task, "lesson-active");
      const lesson = problemLesson(
        id,
        "lesson-new",
        active.public.prompt,
        active.public.response,
        active,
      );
      assert.equal(lesson.goal, clauseMethods[task]!.goal);
      assert.notEqual(lesson.example.prompt, active.public.prompt);
      assert.ok(lesson.watch);
    }
    const old = generateProblem(id, "lesson-old-active", e.since - 1);
    for (let i = 0; i < 8; i++) {
      const lesson = problemLesson(
        id,
        `lesson-old-${i}`,
        old.public.prompt,
        old.public.response,
        old,
      );
      assert.ok(
        !lesson.example.prompt.startsWith("For nonzero real ") &&
          !lesson.example.prompt.startsWith("Let $f(x)=") &&
          !lesson.example.prompt.startsWith("The function is $f(x)=") &&
          !lesson.example.prompt.startsWith(
            "Which expression has the same value",
          ),
      );
    }
  }
});

test("only the eight closed released items are claimed by these tasks", () => {
  const closed = [
    [
      "sat-practice-7",
      "Math module 1",
      "16",
      "absolute-value-transformed-equation",
    ],
    ["sat-practice-4", "Math module 1", "3", "solve-square-cube-equation"],
    ["sat-practice-9", "Math module 1", "4", "solve-square-cube-equation"],
    ["mcas-2025-8", "Session 1", "3", "negative-integer-power"],
    ["sat-practice-7", "Math module 2", "17", "rg-exponent-monomial-power"],
    ["sat-practice-10", "Math module 1", "11", "rg-exponent-monomial-power"],
    ["staar-2025-alg1", "Test form", "48", "rg-exponent-monomial-power"],
    ["sat-practice-10", "Math module 2", "18", "exponential-model-value"],
  ];
  for (const [sourceId, section, item, template] of closed) {
    const row = releasedItems.find(
      (row) =>
        row.sourceId === sourceId &&
        row.section === section &&
        row.item.number === item,
    );
    assert.ok(row, `${sourceId}/${section}/${item}`);
    assert.equal(row.status, "covered");
    assert.deepEqual(row.templateIds, [template]);
    assert.equal(row.limitations, "");
  }
});
