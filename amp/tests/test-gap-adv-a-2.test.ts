import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import test from "node:test";
import katex from "katex";
import { clauseProblem } from "../src/math/clause-extensions";
import { expandPair } from "../src/math/fractional-expression-pair-clauses";
import {
  initialValueRules,
  areaFactorMeaning,
} from "../src/math/structure-test-clauses";
import {
  exponentialPeriodRate,
  exponentialPeriodTasks,
} from "../src/math/exponential-period-rate-clauses";
import {
  generateProblem,
  generateProblemFor,
  gradeAnswer,
  templates,
} from "../src/math/engine";
import { generatedProblemSchema } from "../src/math/contracts";
import { problemLesson } from "../src/content/problem-lessons";
import type { ClauseSurface } from "../src/math/clause-kit";

const historical = [
  [
    "exponential-time-scale",
    "276e25a223d647de9d71421b6b561a915047c3126898be3310dbcdcea0e175bd",
  ],
  [
    "equivalent-expressions-check",
    "2d6ad80deed94f659e4ab9e284ab163e019e6abd95a511621deb2622696446c6",
  ],
  [
    "structure-meaning",
    "e4a2fc33a34596bd6d1c7a9d8dad4ced2dd8ad593a3570a845ebefc71525f055",
  ],
] as const;

test("all old seeds retain their complete content and stored ids", () => {
  for (const [id, expected] of historical) {
    const hash = createHash("sha256");
    for (let i = 0; i < 200; i++)
      hash.update(JSON.stringify(generateProblem(id, `adv-replay-${i}`, 1)));
    assert.equal(hash.digest("hex"), expected, id);
  }
});

const keyed = (s: ClauseSurface) =>
  s.response.kind === "choice"
    ? s.response.options.find((o) => o.id === s.answer)!.label
    : s.answer;

test("period/rate acceptance cases compute the interval before the percent", () => {
  const fixtures: [string, number[], string][] = [
    ["interval-percent", [900, 1, 1, 86], "$14\\%$"],
    ["base-period", [80, 3, 2, 125], "$8$"],
    ["exact-unit-percent", [120, 3, 2], "$20\\%$"],
    ["doubling-period", [700, 0, 65, 0], "65"],
    ["monthly-base", [700, 600], "$F(t)=700(1.004868)^{12t}$"],
    ["approximate-unit-percent", [250, 170, 3], "$19\\%$"],
  ];
  for (const [task, draws, answer] of fixtures) {
    let i = 0;
    const s = exponentialPeriodRate((lo, hi) => {
      const n = draws[i++] ?? lo;
      assert.ok(n >= lo && n <= hi, `${task}: ${n} outside ${lo}..${hi}`);
      return n;
    }, task);
    assert.equal(keyed(s), answer, task);
  }
});

test("fractional pair acceptance distributes and collects exact coefficients", () => {
  const expanded = expandPair({
    numerator: 3,
    denominator: 4,
    xCoefficient: 8,
    constant: 12,
    likeTerms: [1],
  });
  assert.equal(expanded.simplified, "7x + 9");
});

test("initial-value acceptance compares equivalent shifted rules", () => {
  assert.deepEqual(
    initialValueRules(40, 2, 1, [-1, 0, 1, 2]).map((r) => r.coefficient),
    ["20", "40", "80", "160"],
  );
});

test("area acceptance names the other positive dimension", () => {
  const draws = [1, 3, 4, 1, 6, 1, 1];
  let index = 0;
  const s = areaFactorMeaning((lo, hi) => {
    const n = draws[index++] ?? lo;
    assert.ok(n >= lo && n <= hi);
    return n;
  });
  assert.equal(keyed(s), "$3t+4$");
  assert.ok(s.prompt.includes("t\\ge 2"));
});

test("the key's rank among numeric choices varies and percents stay whole", () => {
  const cases: [string, string, RegExp][] = [
    ["structure-meaning", "initial-value-visible", /=([\d.]+)\(/],
    ["exponential-time-scale", "interval-percent", /^\$(\d+)\\%\$$/],
    ["exponential-time-scale", "exact-unit-percent", /^\$(\d+)\\%\$$/],
    ["exponential-time-scale", "approximate-unit-percent", /^\$(\d+)\\%\$$/],
  ];
  for (const [id, task, pattern] of cases) {
    const meta = templates.find((t) => t.id === id)!;
    const ranks = new Map<number, number>();
    for (let i = 0; i < 200; i++) {
      const p = clauseProblem(meta, `adv-rank-${i}`, task)!;
      if (p.public.response.kind !== "choice") throw new Error(task);
      const options = p.public.response.options;
      const values = options.map((o) =>
        Number(o.label.replaceAll("{,}", "").match(pattern)![1]),
      );
      const key = values[options.findIndex((o) => o.id === p.answer)]!;
      const rank = [...values].sort((a, b) => a - b).indexOf(key);
      ranks.set(rank, (ranks.get(rank) ?? 0) + 1);
    }
    assert.ok(ranks.size >= 3, `${task}: key ranks ${[...ranks]}`);
    assert.ok(Math.max(...ranks.values()) < 130, `${task}: one rank dominates`);
  }
});

const suites = [
  {
    id: "structure-meaning",
    tasks: ["initial-value-visible", "area-factor-meaning"],
    oracle: "structure_test_oracle",
  },
  {
    id: "equivalent-expressions-check",
    tasks: ["fractional-expression-pairs"],
    oracle: "fractional_expression_pair_oracle",
  },
  {
    id: "exponential-time-scale",
    tasks: exponentialPeriodTasks,
    oracle: "exponential_period_rate_oracle",
  },
];

for (const { id, tasks, oracle } of suites) {
  test(`${id}: 200 seeds per task, independent solutions, unique choices, varied slots and TeX`, () => {
    const records = [];
    const meta = templates.find((t) => t.id === id)!;
    for (const task of tasks) {
      const slots = new Set<string>();
      for (let i = 0; i < 200; i++) {
        const p = clauseProblem(meta, `adv-seed-${i}`, task)!;
        generatedProblemSchema.parse(p);
        assert.deepEqual(p, clauseProblem(meta, `adv-seed-${i}`, task));
        assert.ok(gradeAnswer(p, p.answer));
        if (p.public.response.kind === "choice") {
          assert.equal(p.public.response.options.length, 4);
          assert.equal(
            new Set(p.public.response.options.map((o) => o.label)).size,
            4,
          );
          for (const o of p.public.response.options) {
            assert.equal(gradeAnswer(p, o.id), o.id === p.answer);
            if (o.id !== p.answer) assert.ok(p.choiceFeedback?.[o.id]);
          }
          const labels = p.public.response.options.map((o) =>
            o.label.replaceAll("{,}", ""),
          );
          const answerLabel = p.public.response.options.find(
            (o) => o.id === p.answer,
          )!.label;
          if (task === "base-period")
            assert.ok(
              labels.every((s) => /^\$\d+\$$/.test(s)),
              "all period choices are whole numbers",
            );
          if (task === "area-factor-meaning" && /^\$\d*t\$$/.test(answerLabel))
            assert.ok(
              labels.filter((s) => /^\$\d*t\$$/.test(s)).length >= 2,
              "a monomial key needs a monomial distractor",
            );
          slots.add(p.answer);
        } else {
          const [n, d = "1"] = p.answer.split("/");
          assert.ok(gradeAnswer(p, `${2 * Number(n)}/${2 * Number(d)}`));
          let decimalDenominator = Number(d);
          for (const factor of [2, 5])
            while (decimalDenominator % factor === 0)
              decimalDenominator /= factor;
          if (decimalDenominator === 1)
            assert.ok(
              gradeAnswer(p, String(Number(n) / Number(d))),
              "terminating decimal form",
            );
          assert.ok(!gradeAnswer(p, String(Number(n) / Number(d) + 1)));
          if (Number(n) !== Number(d))
            assert.ok(
              !gradeAnswer(p, `${d}/${n}`),
              "reciprocal is not the period",
            );
          if (task === "base-period") {
            const match = p.public.prompt.match(/\\frac\{(\d+)t\}\{(\d+)\}/);
            const numerator = Number(
              match?.[1] ?? p.public.prompt.match(/\^\{(\d+)t\}/)![1],
            );
            const denominator = Number(match?.[2] ?? 1);
            for (const wrong of [
              `${denominator}/${numerator}`,
              `${12 * numerator}/${denominator}`,
              `${denominator}/${12 * numerator}`,
              String(numerator * denominator),
            ])
              assert.ok(
                !gradeAnswer(p, wrong),
                `wrong period method: ${wrong}`,
              );
          }
        }
        // All learner text, including choices, feedback and the generated lesson.
        const lesson =
          i < 3
            ? problemLesson(
                id,
                p.public.seed,
                p.public.prompt,
                p.public.response,
                p,
              )
            : undefined;
        if (i < 3) assert.ok(lesson);
        const text = JSON.stringify([
          p.public,
          p.hint,
          p.explanation,
          p.choiceFeedback,
          lesson,
        ]);
        for (const match of JSON.parse(JSON.stringify(text)).matchAll(
          /\$([^$]+)\$/g,
        )) {
          // JSON escaping is undone before TeX is passed to KaTeX.
          const tex = JSON.parse(`"${match[1]}"`);
          katex.renderToString(tex, { throwOnError: true });
        }
        records.push(p);
      }
      if (slots.size) assert.equal(slots.size, 4, `${task}: correct slots`);
    }
    for (let i = 0; i < 200; i++) {
      const p = generateProblem(id, `adv-live-${i}`);
      if (p.variant && (tasks as readonly string[]).includes(p.variant.id))
        records.push(p);
      const oldClient = generateProblemFor(id, `adv-live-${i}`, [], undefined, [
        "single-choice-v1",
      ]);
      assert.equal(oldClient.public.response.kind, "choice");
    }
    const input = records.map((p) => JSON.stringify(p)).join("\n");
    const result = spawnSync("python3", [`scripts/${oracle}.py`], {
      input,
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024,
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const routed = spawnSync(
      "python3",
      [
        "-c",
        "import sys,json,importlib.util; sys.path.insert(0,'scripts'); s=importlib.util.spec_from_file_location('review','scripts/independent-math-review.py'); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); records=[json.loads(l) for l in sys.stdin]; [m.clause_coverage_oracle.review_problem(p) for p in records]; assert all(str(m.solve_family(p['public']))==str(m.clause_coverage_oracle.solve(p['public'])) for p in records)",
      ],
      { input, encoding: "utf8", maxBuffer: 4 * 1024 * 1024 },
    );
    assert.equal(routed.status, 0, routed.stderr || routed.stdout);
    const mutant = { ...records[0]!, answer: "99999" };
    assert.notEqual(
      spawnSync("python3", [`scripts/${oracle}.py`], {
        input: JSON.stringify(mutant),
        encoding: "utf8",
      }).status,
      0,
    );
  });
}
