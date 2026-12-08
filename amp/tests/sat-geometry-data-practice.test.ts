import { satGeometryDataTemplates } from "../src/math/sat-geometry-data-practice";
import { skills } from "../src/curriculum/catalog";
import { reportEditorialLimit } from "./fixtures/editorial";
import test from "node:test";
import assert from "node:assert/strict";
import { generateProblem, templates } from "../src/math/engine";
import { satGeometryDataCase } from "../src/math/sat-geometry-data-practice";
import { lessons } from "../src/content/lessons";
import { methods } from "../src/content/problem-methods";
import { principles } from "../src/content/problem-principles";
import { buildSatCoverage } from "../src/curriculum/sat-coverage";

// Fixed witnesses keep the independent mathematical cases below exercised.
// They are not a complete inventory; new types come from the registry.
const regressionCases: Record<string, string[]> = {
  "trig-context-triangle": [
    "elevation-height",
    "elevation-eye-height",
    "depression-distance",
    "depression-height",
    "ladder-reach",
    "ladder-foot",
    "ladder-length",
    "ramp-angle",
    "shadow-length",
    "shadow-angle",
    "depression-alternate",
    "depression-top",
  ],
  "midpoint-endpoint": [
    "midpoint",
    "missing-endpoint",
    "endpoint-sum",
    "circle-center",
    "circle-equation",
  ],
  "space-diagonal": [
    "box-diagonal",
    "longest-rod",
    "box-edge",
    "cube-diagonal",
    "radical-diagonal",
  ],
  "circle-segment-lengths": [
    "chords-segment",
    "chords-whole",
    "secants-whole",
    "secants-internal",
    "tangent-secant-whole",
    "tangent-secant-tangent",
    "tangent-secant-chord",
    "tangent-slope",
    "tangent-slope-axis",
  ],
  "frequency-table-center": [
    "freq-mean",
    "freq-median",
    "weighted-mean",
    "combine-groups",
    "add-value-mean",
    "remove-value-mean",
    "add-value-effect",
  ],
  "independence-test": [
    "independent-group",
    "relation-2x2",
    "expected-both",
    "conditional-meaning",
    "both-directions",
  ],
};
const ids = satGeometryDataTemplates.map((t) => t.id);
const metadata = new Map(satGeometryDataTemplates.map((t) => [t.id, t]));
const seeds = Array.from({ length: 400 }, (_, i) => `sgd:${i}`);
const numbers = (text: string) => new Set(text.match(/\d+(?:\.\d+)?/g) ?? []);

test("each family is deterministic, reaches every variant, and has one correct distinct choice", () => {
  for (const id of ids) {
    const seen = new Set<string>();
    for (const seed of seeds) {
      const direct = satGeometryDataCase(id, seed);
      // The direct case is the published base surface; added tasks have their own revision.
      const version = metadata.get(id)!.version;
      const generated = generateProblem(id, seed, version);
      assert.deepEqual(generateProblem(id, seed, version), generated);
      assert.equal(direct.problem.answer, generated.answer);
      const response = generated.public.response;
      assert.equal(response.kind, "choice");
      if (response.kind !== "choice") throw new Error("choice expected");
      assert.equal(generated.public.skillId, metadata.get(id)!.skillId);
      const labels = response.options.map((o) => o.label);
      assert.equal(labels.length, 4, `${id} ${seed}`);
      assert.equal(new Set(labels).size, 4, `${id} ${seed} ${labels}`);
      assert.equal(
        response.options.filter((o) => o.id === generated.answer).length,
        1,
      );
      const correct = response.options.find(
        (o) => o.id === generated.answer,
      )!.label;
      assert.ok(
        generated.hint.length > 40 && generated.explanation.length >= 3,
      );
      // Neither the prompt nor the hint states the correct choice: a wordy
      // label must not appear verbatim, and a numeric label must not be a
      // number that the hint introduces beyond the prompt's givens.
      assert.ok(
        !generated.public.prompt.includes(correct) || correct.length < 4,
        `${id} ${seed}: prompt contains ${correct}`,
      );
      assert.ok(!generated.hint.includes(correct) || correct.length < 4);
      // A numeric answer must not be written as "= answer" in the hint.
      const bare = /^\$?(-?\d+(?:\.\d+)?)\b/.exec(correct)?.[1];
      if (
        bare !== undefined &&
        !numbers(generated.public.prompt).has(bare.replace("-", ""))
      )
        assert.ok(
          !new RegExp(`=\\s*${bare.replace(".", "\\.")}(?![\\d.])`).test(
            generated.hint,
          ),
          `${id}: hint states ${correct}`,
        );
      for (const option of response.options)
        if (option.id !== generated.answer)
          assert.ok(
            generated.choiceFeedback?.[option.id],
            `${id}: missing feedback`,
          );
      seen.add(direct.tag);
    }
    for (const tag of regressionCases[id] ?? [])
      assert.ok(
        seen.has(tag),
        `${id}: mathematical case ${tag} was not exercised`,
      );
  }
});

test("answers agree with an independent recomputation from the stated givens", () => {
  const label = (id: string, seed: string) => {
    const g = generateProblem(id, seed);
    const r = g.public.response;
    if (r.kind !== "choice") throw new Error("choice expected");
    return {
      g,
      correct: r.options.find((o) => o.id === g.answer)!.label,
    };
  };
  const rad = (d: number) => (d * Math.PI) / 180;
  let checked = 0;
  for (const seed of seeds) {
    // Trigonometry: recompute with the stated rounding from the prompt.
    const trig = label("trig-context-triangle", seed);
    const p = trig.g.public.prompt;
    let m;
    if (
      (m =
        /(\d+) feet from the base of a vertical flagpole, the angle of elevation to the top of the pole is (\d+)°/.exec(
          p,
        ))
    ) {
      const v = Number(m[1]) * Math.tan(rad(Number(m[2])));
      assert.equal(trig.correct, `${v.toFixed(1)} feet`);
      checked++;
    } else if (
      (m =
        /cliff (\d+) meters high, the angle of depression to a boat on the level sea is (\d+)°/.exec(
          p,
        ))
    ) {
      assert.equal(
        trig.correct,
        `${(Number(m[1]) / Math.tan(rad(Number(m[2])))).toFixed(1)} meters`,
      );
      checked++;
    } else if (
      (m =
        /An? (\d+)-foot ladder leans against a vertical wall and makes an? (\d+)° angle with the level ground. How high/.exec(
          p,
        ))
    ) {
      assert.equal(
        trig.correct,
        `${(Number(m[1]) * Math.sin(rad(Number(m[2])))).toFixed(1)} feet`,
      );
      checked++;
    } else if (
      (m = /rises (\d+) feet over a horizontal distance of (\d+) feet/.exec(p))
    ) {
      assert.equal(
        trig.correct,
        `${((Math.atan(Number(m[1]) / Number(m[2])) * 180) / Math.PI).toFixed(1)}°`,
      );
      checked++;
    }
    // Midpoint family: recompute from the two endpoints in the prompt.
    const mid = label("midpoint-endpoint", seed);
    if (
      (m =
        /A\((-?\d+),\\ (-?\d+)\)\$ and \$B\((-?\d+),\\ (-?\d+)\)\$\. What are the coordinates of the midpoint/.exec(
          mid.g.public.prompt,
        ))
    ) {
      const [a, b, c, d] = m.slice(1).map(Number) as [
        number,
        number,
        number,
        number,
      ];
      assert.equal(mid.correct, `$(${(a + c) / 2},\\ ${(b + d) / 2})$`);
      checked++;
    }
    // Box: recompute the diagonal by brute-force search over integers.
    const box = label("space-diagonal", seed);
    if (
      (m = /box is (\d+) (?:\w+) long, (\d+) \w+ wide and (\d+) \w+ tall/.exec(
        box.g.public.prompt,
      ))
    ) {
      const [l, w, h] = m.slice(1).map(Number) as [number, number, number];
      let d = 0;
      while (d * d < l * l + w * w + h * h) d++;
      assert.equal(d * d, l * l + w * w + h * h);
      assert.equal(box.correct, String(d));
      checked++;
    }
    // Chords: AE*EB = CE*ED.
    const circ = label("circle-segment-lengths", seed);
    if (
      (m =
        /AE=(\d+)\$, \$EB=(\d+)\$ and \$CE=(\d+)\$\. What is the length of \$\\overline\{ED\}/.exec(
          circ.g.public.prompt,
        ))
    ) {
      const [a, b, c] = m.slice(1).map(Number) as [number, number, number];
      const e = Array.from({ length: 1000 }, (_, i) => i + 1).find(
        (x) => c * x === a * b,
      )!;
      assert.equal(circ.correct, String(e));
      checked++;
    }
    // Frequency table mean: recompute from the table scene.
    const f = label("frequency-table-center", seed);
    const fig = f.g.public.figure;
    if (
      /What is the mean of the data/.test(f.g.public.prompt) &&
      fig?.kind === "scene"
    ) {
      const rows =
        (fig.scene as any).elements?.[0]?.rows ?? (fig.scene as any).root?.rows;
      if (rows) {
        const n = rows.reduce((a: number, r: any) => a + r.cells[0], 0);
        const t = rows.reduce(
          (a: number, r: any) => a + Number(r.label) * r.cells[0],
          0,
        );
        assert.equal(Number(f.correct), t / n);
        checked++;
      }
    }
  }
  // Independence: brute-force cross-multiplication on the table in the figure.
  for (const seed of seeds) {
    const t = label("independence-test", seed);
    const fig = t.g.public.figure;
    if (fig?.kind !== "scene") continue;
    const rows = (fig.scene as any).elements[0].rows as {
      label: string;
      cells: number[];
    }[];
    const body = rows.slice(0, -1),
      total = rows.at(-1)!.cells;
    if (body.length === 4) {
      const match = body.filter(
        (r) => r.cells[0]! * total[2]! === total[0]! * r.cells[2]!,
      );
      assert.equal(match.length, 1, seed);
      assert.equal(t.correct, match[0]!.label);
      checked++;
    } else if (!t.g.public.prompt.includes("Check both directions")) {
      const [a, b] = body as [any, any];
      const N = total[2]!,
        joint = a.cells[0],
        rowA = a.cells[2],
        colB = total[0]!;
      const sign = Math.sign(joint * N - rowA * colB);
      const expectedText =
        sign === 0
          ? "$P(A\\mid B)=P(A)$, so the events are independent."
          : `$P(A\\mid B)${sign > 0 ? ">" : "<"}P(A)$, so the events are not independent.`;
      assert.equal(t.correct, expectedText);
      assert.equal(b.cells[2] + rowA, N);
      checked++;
    }
  }
  // Frequency median and the effect of an added value, from the table.
  for (const seed of seeds) {
    const f = label("frequency-table-center", seed);
    const fig = f.g.public.figure;
    if (fig?.kind !== "scene") continue;
    const rows = (fig.scene as any).elements[0].rows as {
      label: string;
      cells: number[];
    }[];
    const xs = rows.flatMap((r) => Array(r.cells[0]).fill(Number(r.label)));
    const med = (v: number[]) => {
      const s = [...v].sort((p, q) => p - q);
      return s.length % 2
        ? s[(s.length - 1) / 2]!
        : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
    };
    const mean = (v: number[]) => v.reduce((p, q) => p + q, 0) / v.length;
    if (/median of the data/.test(f.g.public.prompt)) {
      assert.equal(Number(f.correct), med(xs));
      checked++;
    }
    const added = /new data value of (\d+) is added/.exec(f.g.public.prompt);
    if (added) {
      const ys = [...xs, Number(added[1])];
      const dir = (a: number, b: number) =>
        b > a + 1e-9
          ? "increases"
          : b < a - 1e-9
            ? "decreases"
            : "does not change";
      assert.equal(
        f.correct,
        `The mean ${dir(mean(xs), mean(ys))}; the median ${dir(med(xs), med(ys))}.`,
      );
      checked++;
    }
  }
  assert.ok(checked > 400, `only ${checked} independent checks ran`);
});

test("registration: templates, lessons, methods, principles and SAT rows", () => {
  for (const id of ids) {
    const template = templates.find((t) => t.id === id);
    assert.equal(template?.skillId, metadata.get(id)!.skillId);
    assert.ok(
      skills.some((s) => s.id === metadata.get(id)!.skillId),
      id,
    );
    assert.equal(template?.requiredResponseCapability, "single-choice-v1");
    assert.ok(
      lessons.some((l) => l.templateIds.includes(id)),
      `${id} lesson`,
    );
    assert.ok(methods[id]?.method.length, `${id} method`);
    assert.ok(principles[id], `${id} principle`);
    const sat = buildSatCoverage();
    assert.ok(
      sat.tasks.some((t) => t.templateIds.includes(id)),
      `${id} SAT row`,
    );
  }
  assert.equal(buildSatCoverage().valid, true);
});

test("expected-count surveys state whole numbers of people", () => {
  for (let i = 0; i < 600; i++) {
    const prompt = generateProblem("independence-test", `whole-count-${i}`)
      .public.prompt;
    const match = prompt.match(
      /A survey asked (\S+) people two questions\. (\S+) people answered Yes to question 1 and (\S+) answered Yes/,
    );
    if (match)
      for (const count of match.slice(1))
        assert.ok(Number.isInteger(Number(count)), prompt);
  }
});

test("both directions: the two equalities agree, and version 1 keeps the old prompt", () => {
  let seen = 0;
  const seeds = [
    "audit:54",
    ...Array.from({ length: 200 }, (_, i) => `both:${i}`),
  ];
  for (const seed of seeds) {
    const old = generateProblem("independence-test", seed, 1);
    assert.equal(old.public.prompt.includes("Check both directions"), false);
    const problem = generateProblem("independence-test", seed);
    if (!problem.public.prompt.includes("Check both directions")) continue;
    seen++;
    assert.equal(problem.variant?.id, "both-directions");
    assert.equal(problem.public.response.kind, "choice");
    const counts =
      /(\d+) are in both \$A\$ and \$B\$, (\d+) are in \$A\$ only, (\d+) are in \$B\$ only, and (\d+) are in neither/.exec(
        problem.public.prompt,
      )!;
    const n = Number(/group of (\d+)/.exec(problem.public.prompt)![1]);
    const both = Number(counts[1]);
    const aOnly = Number(counts[2]);
    const bOnly = Number(counts[3]);
    const neither = Number(counts[4]);
    for (const count of [both, aOnly, bOnly, neither])
      assert.ok(Number.isInteger(count) && count >= 2, seed);
    assert.equal(both + aOnly + bOnly + neither, n, seed);
    const row = both + aOnly;
    const col = both + bOnly;
    assert.notEqual(row, col);
    const independent = both * n === row * col;
    const response = problem.public.response;
    if (response.kind !== "choice") continue;
    const correct = response.options.find(
      (o) => o.id === problem.answer,
    )!.label;
    assert.equal(correct.includes("independent."), independent);
    assert.equal(correct.includes("Neither"), !independent);
    assert.equal(
      response.options.some((o) => o.label.includes("but $B$ depends")),
      true,
    );
    assert.equal(problem.hint.includes(correct), false);
    for (const text of [
      problem.public.prompt,
      problem.hint,
      ...problem.explanation,
      ...response.options.map((o) => o.label),
    ])
      for (const sentence of text.split(/(?<=[.!?])\s+/))
        reportEditorialLimit(
          sentence.split(/\s+/).length <= 35,
          `sentence exceeds 35 words: ${sentence}`,
        );
  }
  assert.ok(seen > 20);
});
