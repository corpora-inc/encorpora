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
  clientCanDraw,
  figureCapabilities,
  responseCapabilities,
} from "../src/math/contracts";
import {
  partsGapEntries,
  partsGapProblem,
} from "../src/math/parts-gap-variants";
import {
  fractionRectangleTiles,
  type TileModel,
} from "../src/math/fraction-rectangle-tiles";
import { random } from "../src/math/distribution-practice";
import { typographyIssues } from "./fixtures/math-typography";
import {
  faults,
  OWN,
  PHONE_PANEL,
  PHONE_CARD,
  DESKTOP_CARD,
  PRINT_CARD,
} from "./helpers/scene-geometry";
import { problemLesson } from "../src/content/problem-lessons";
import { fractionLineConstruction } from "../src/math/fraction-line-construction";
import { equalIntervalGrowthProof } from "../src/math/equal-interval-growth-proof";
import { actualFacetMappings } from "../src/content/facet-mappings";
import { partsGapMethods } from "../src/content/parts-gap-methods";

test("growth proof acceptance fixtures retain arbitrary starting inputs and exact factors", () => {
  for (const [model, difference, factor] of [
    [{ m: 3, c: 4, a: 2, bn: 3, bd: 1, h: 2 }, "6", "9"],
    [{ m: -2, c: 7, a: 5, bn: 1, bd: 2, h: 3 }, "-6", "\\frac{1}{8}"],
    [{ m: 0.5, c: -3, a: 4, bn: 3, bd: 2, h: 2 }, "1", "\\frac{9}{4}"],
  ] as const) {
    const p = equalIntervalGrowthProof(
      random("proof-fixture", String(model.m)),
      "fixed-interval-proof",
      model,
    );
    const index = "abcd".indexOf(p.answer.slice(-1));
    const argument = p.prompt.split(/\n\nArgument \d\n/)[index + 1]!;
    assert.ok(argument.includes(`\\\\&=${difference}\\end{aligned}`));
    assert.ok(argument.includes(`\\\\&=${factor}\\end{aligned}`));
    assert.ok(p.prompt.includes("starting input $x$ can be any real number"));
  }
});

test("each added task has its own teaching and an existing partial standard facet", () => {
  const facets: Record<string, string> = {
    "multiply-fractions": "fraction-multiplication.5.NF.B.4",
    "fraction-line-position": "fractions-number-line.3.NF.A.2",
    "linear-or-exponential": "growth-comparison.HSF.LE.A.1",
  };
  for (const [id, e] of Object.entries(partsGapEntries)) {
    assert.ok(
      actualFacetMappings.some(
        (m) =>
          m.templateId === id &&
          m.facetId === facets[id] &&
          m.extent === "partial",
      ),
    );
    for (const task of e.variants) {
      const p = forced(id, task, "teaching");
      const lesson = problemLesson(
        id,
        "parts-teaching",
        p.public.prompt,
        p.public.response,
        p,
      );
      assert.equal(lesson.goal, partsGapMethods[task]!.goal);
      for (const text of [
        partsGapMethods[task]!.goal,
        partsGapMethods[task]!.intuition!,
        ...partsGapMethods[task]!.method,
        partsGapMethods[task]!.watch!,
      ])
        assert.deepEqual(typographyIssues(text), [], text);
    }
  }
});

test("fraction construction fixtures include proper and improper lengths", () => {
  for (const b of [4, 3, 8]) {
    const s = fractionLineConstruction(
      random("unit-fixture", String(b)),
      "unit-partition-choice",
      { a: 1, b },
    );
    assert.equal(s.response.kind, "figure-choice");
    if (s.response.kind !== "figure-choice") continue;
    const elements = s.response.options.find((o) => o.id === s.answer)!.scene
      .elements;
    assert.equal(elements.filter((e) => e.type === "tick").length, b + 1);
    const point = elements.find((e) => e.type === "point");
    assert.equal(point?.type === "point" ? point.at[0] : null, 1 / b);
  }
  for (const [a, b] of [
    [3, 4],
    [5, 4],
    [8, 6],
  ]) {
    const s = fractionLineConstruction(
      random("hop-fixture", String(a)),
      "repeated-length-choice",
      { a: a!, b: b! },
    );
    if (s.response.kind !== "figure-choice") throw Error("Expected figures");
    const line = s.response.options.find((o) => o.id === s.answer)!.scene
      .elements[0]!;
    if (line.type !== "numberLine") throw Error("Expected line");
    assert.equal(line.hops!.length, a);
    assert.equal(line.marks![0]!.at, a! / b!);
  }
  const repeated = records.filter(
    (p) => p.variant?.id === "repeated-length-choice",
  );
  assert.ok(
    repeated.filter(
      (p) =>
        p.public.response.kind === "figure-choice" &&
        p.public.response.options.some((o) =>
          o.scene.elements.some((e) => e.type === "numberLine" && e.max === 2),
        ),
    ).length >=
      repeated.length / 3,
  );
});

const meta = (id: string) => templates.find((t) => t.id === id)!;
const forced = (id: string, task: string, seed: string) =>
  partsGapProblem(meta(id), seed, task)!;
const records = Object.entries(partsGapEntries).flatMap(([id, entry]) =>
  entry.variants.flatMap((task) =>
    Array.from({ length: 200 }, (_, i) => forced(id, task, `parts-new-${i}`)),
  ),
);

test("every new task has 200 exact, deterministic, independently verified seeds", () => {
  for (const p of records) {
    generatedProblemSchema.parse(p);
    assert.deepEqual(
      p,
      forced(p.public.templateId, p.variant!.id, p.public.seed),
    );
    assert.ok(gradeAnswer(p, p.answer));
    const response = p.public.response;
    const options =
      response.kind === "structured-work"
        ? response.banks[0]!.options
        : response.kind === "choice" || response.kind === "figure-choice"
          ? response.options
          : [];
    assert.equal(options.length, 4);
    assert.equal(new Set(options.map((o) => o.id)).size, 4);
    if (response.kind === "choice" || response.kind === "figure-choice")
      for (const option of response.options)
        assert.equal(gradeAnswer(p, option.id), option.id === p.answer);
    const strings = [
      p.public.prompt,
      p.hint,
      ...p.explanation,
      ...options.map((o) => o.label),
      ...Object.values(p.choiceFeedback ?? {}),
    ];
    for (const text of strings)
      assert.deepEqual(typographyIssues(text), [], text);
  }
  const oracle = spawnSync("python3", ["scripts/parts_gap_math_oracle.py"], {
    input: records.map((p) => JSON.stringify(p)).join("\n"),
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  assert.equal(oracle.status, 0, oracle.stderr + oracle.stdout);
  assert.ok(oracle.stdout.includes(`${records.length} problems passed`));
  for (const [id, entry] of Object.entries(partsGapEntries))
    for (const task of entry.variants) {
      const subset = records.filter(
        (p) => p.public.templateId === id && p.variant?.axes?.task === task,
      );
      assert.equal(subset.length, 200);
      const keys = new Set(
        subset.map((p) =>
          p.public.response.kind === "structured-work"
            ? JSON.parse(p.answer)[3][0]
            : p.answer,
        ),
      );
      assert.equal(keys.size, 4, `${task}: every correct slot occurs`);
    }
});

test("all 600 stored version-1 problems retain their complete bytes and IDs", () => {
  const digests: Record<string, string> = {
    "fraction-line-position":
      "4b5283a221dc31444eb1364b106e05ee8c993884b0d917cde58384183fb99fd8",
    "linear-or-exponential":
      "7bcb30b55e78609a61752138517d1b07c4eb74372de47c3ac601be54b0b3fc7f",
    "multiply-fractions":
      "94096c9cf0f478d880ea31a93b673bb32de5d387387448e96bbce5be94296791",
  };
  for (const [id, digest] of Object.entries(digests)) {
    const old = Array.from({ length: 200 }, (_, i) =>
      generateProblem(id, `parts-replay-${i}`, 1),
    );
    assert.equal(
      createHash("sha256").update(JSON.stringify(old)).digest("hex"),
      digest,
      id,
    );
  }
});

test("new tasks are reachable, taught and fall back for clients without their capabilities", () => {
  for (const [id, entry] of Object.entries(partsGapEntries)) {
    // Admission is strict (clientCanDraw): a client that declares every
    // format the template lists is admitted.
    assert.ok(
      clientCanDraw(meta(id), {
        responseCapabilities: [
          ...(meta(id).requiredResponseCapabilities ?? []),
          ...(meta(id).requiredResponseCapability
            ? [meta(id).requiredResponseCapability!]
            : []),
        ],
        figureCapabilities: figureCapabilities,
      }),
    );
    // Another branch's tasks may share the type below these (an earlier
    // version); only this layer's tasks are counted here.
    const version = meta(id).version;
    const reached = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const seed = `parts-client-${i}`,
        p = generateProblem(id, seed);
      const task = p.variant?.axes?.task;
      if (task && entry.variants.includes(task)) reached.add(task);
      if (id !== "linear-or-exponential") {
        const old = generateProblemFor(id, seed, [], version, []);
        assert.equal(old.variant?.axes?.task, undefined);
      }
      const noResponse = generateProblemFor(
        id,
        seed,
        figureCapabilities,
        version,
        [],
      );
      assert.equal(noResponse.variant?.axes?.task, undefined);
      assert.deepEqual(
        generateProblemFor(
          id,
          seed,
          figureCapabilities,
          version,
          responseCapabilities,
        ),
        p,
      );
    }
    assert.deepEqual([...reached].sort(), [...entry.variants].sort());
  }
});

test("a client without an added task's format is not sent the type", () => {
  for (const [id, entry] of Object.entries(partsGapEntries)) {
    const declared = meta(id).requiredResponseCapabilities ?? [];
    assert.ok(declared.includes(entry.capability!), id);
    // A fallback names a response and a figure format; a typed-entry
    // template has no response format to name, so it declares none.
    if (!meta(id).requiredResponseCapability)
      assert.equal(meta(id).fallbackCapabilities, undefined, id);
    assert.equal(
      clientCanDraw(meta(id), {
        responseCapabilities: responseCapabilities.filter(
          (c) => c !== entry.capability,
        ),
        figureCapabilities,
      }),
      false,
      id,
    );
  }
});

test("tile fixtures grade equivalent fractions and decimals and reject common wrong methods", () => {
  const cases: [TileModel, string[]][] = [
    [{ a: 2, b: 3, c: 3, d: 4 }, ["72", "1/144", "1/2"]],
    [{ a: 3, b: 2, c: 2, d: 3 }, ["36", "1/36", "1"]],
    [{ a: 2, b: 3, c: 3, d: 2 }, ["36", "1/36", "1"]],
    [{ a: 5, b: 4, c: 3, d: 2 }, ["30", "1/16", "15/8"]],
  ];
  for (const [model, expected] of cases) {
    const s = fractionRectangleTiles(
      random("tile-fixture", JSON.stringify(model)),
      "fraction-rectangle-tiles",
      model,
    );
    assert.deepEqual(JSON.parse(s.answer).slice(0, 3).flat(), expected);
  }
  for (const p of records.filter(
    (p) => p.public.templateId === "multiply-fractions",
  )) {
    const answer = JSON.parse(p.answer) as string[][];
    if (p.public.figure?.kind !== "scene") throw Error("Tile figure missing");
    const grid = p.public.figure.scene.elements.find((e) => e.type === "path");
    if (grid?.type !== "path") throw Error("Tile boundaries missing");
    const columns = Math.max(...grid.d.map((op) => op[1] ?? 0));
    const rows = Math.max(...grid.d.map((op) => op[2] ?? 0));
    const D = Number(p.hint.match(/\\frac\{1\}\{(\d+)\}/)![1]);
    for (const [row, wrong] of [
      [0, columns + rows],
      [1, 1 / D],
      [2, columns * rows],
      [2, (columns * rows) / D],
      [2, (2 * (columns + rows)) / D],
    ]) {
      const attempt = structuredClone(answer);
      attempt[row!] = [String(wrong)];
      assert.equal(gradeAnswer(p, JSON.stringify(attempt)), false);
    }
    for (let i = 0; i < 3; i++) {
      const equivalent = structuredClone(answer),
        [n, d = 1] = answer[i]![0]!.split("/").map(Number);
      equivalent[i] = [`${n! * 2}/${d * 2}`];
      assert.ok(gradeAnswer(p, JSON.stringify(equivalent)));
      let remainder = d;
      for (const prime of [2, 5]) while (remainder % prime === 0) remainder /= prime;
      if (remainder === 1) {
        equivalent[i] = [String(n! / d)];
        assert.ok(gradeAnswer(p, JSON.stringify(equivalent)));
      }
    }
    const response = p.public.response;
    assert.equal(response.kind, "structured-work");
    if (response.kind !== "structured-work") continue;
    for (const option of response.banks[0]!.options) {
      const attempt = structuredClone(answer);
      attempt[3] = [option.id];
      assert.equal(
        gradeAnswer(p, JSON.stringify(attempt)),
        option.id === answer[3]![0],
      );
    }
  }
});

test("new figures fit phone and print boxes without collisions", () => {
  for (const p of records) {
    if (p.public.figure?.kind === "scene")
      for (const box of [OWN, PHONE_PANEL])
        assert.deepEqual(
          faults(p.public.figure.scene, box).faults,
          [],
          `${p.public.seed}/${box.name}`,
        );
    if (p.public.response.kind === "figure-choice")
      for (const option of p.public.response.options)
        for (const box of [PHONE_CARD, DESKTOP_CARD, PRINT_CARD])
          assert.deepEqual(
            faults(option.scene, box).faults,
            [],
            `${p.public.seed}/${option.id}/${box.name}`,
          );
  }
});

test("production independent oracle dispatch reaches each new task", () => {
  const samples = Object.entries(partsGapEntries).flatMap(([id, e]) =>
    e.variants.map((task) => forced(id, task, "dispatch")),
  );
  const result = spawnSync(
    "python3",
    [
      "-c",
      "import sys,json,runpy; sys.path.insert(0,'scripts'); m=runpy.run_path('scripts/independent-math-review.py'); [m['review_clause_variant'](json.loads(line)) for line in sys.stdin if line.strip()]",
    ],
    {
      input: samples.map((p) => JSON.stringify(p)).join("\n"),
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 0, result.stderr);
});

test("proof oracle rejects an explanation that shows another argument's work", () => {
  const good = forced(
    "linear-or-exponential",
    "fixed-interval-proof",
    "explanation-mutation",
  );
  const arguments_ = good.public.prompt.split(/\n\nArgument \d\n/).slice(1);
  const keyed = "abcd".indexOf(good.answer.slice(-1));
  const other = arguments_[(keyed + 1) % 4]!.match(
    /\$\\begin\{aligned\}D.*?\\end\{aligned\}\$/s,
  )![0];
  const bad = structuredClone(good);
  bad.explanation[0] = `Distribute, then subtract both original terms: ${other}.`;
  const result = spawnSync("python3", ["scripts/parts_gap_math_oracle.py"], {
    input: JSON.stringify(bad),
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Explanation shows the keyed derivations/);
});

test("proof oracle rejects a corrupted intermediate equality even with unchanged final results", () => {
  const good = forced(
    "linear-or-exponential",
    "general-interval-proof",
    "mutation",
  );
  const bad = structuredClone(good);
  bad.public.prompt = bad.public.prompt.replace(
    "mx+m\\cdot h+c-mx-c",
    "mx+m\\cdot h+c-mx-c+1",
  );
  assert.notEqual(bad.public.prompt, good.public.prompt);
  const result = spawnSync("python3", ["scripts/parts_gap_math_oracle.py"], {
    input: JSON.stringify(bad),
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Exactly one complete algebraic identity/);
});
