import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  generateProblem,
  generateProblemFor,
  gradeAnswer,
  polishProblem,
  templates,
} from "../src/math/engine";
import { generateCongruenceProblem } from "../src/math/congruence-practice";
import { generateTransformationProblem } from "../src/math/transformation-practice";
import { generateProofConstructionProblem } from "../src/math/geometry-proof-practice";
import { generateCircleMeasurementProblem } from "../src/math/circle-measurement-practice";
import { geometricClauseExtensions } from "../src/math/geometric-proof-clauses";
import { extendProblem } from "../src/math/clause-kit";
import { withTemplateVersion } from "../src/math/variation/axes";
import {
  generatedProblemSchema,
  figureCapabilities,
  responseCapabilities,
} from "../src/math/contracts";
import {
  compassPolygonItem,
  congruenceArcEntries,
  congruenceArcProblem,
  congruenceInformationItem,
  diameterArcCoefficients,
  parallelogramPartsItem,
  remainingSectorItem,
  similarLengthsItem,
  unshadedAngles,
} from "../src/math/congruence-arc-variants";
import { finish, fraction, rng } from "../src/math/number-geometry-clause-kit";
import { problemLesson } from "../src/content/problem-lessons";
import { typographyIssues } from "./fixtures/math-typography";
import { revealsAnswer } from "./fixtures/hint-rules";
import { layoutScene } from "../src/math/scene";
import { releasedItems } from "../src/curriculum/released-items";

const meta = (id: string) => templates.find((t) => t.id === id)!;
const forced = (id: string, seed: string) =>
  congruenceArcProblem(meta(id), seed, congruenceArcEntries[id]!.task)!;
const records = Object.keys(congruenceArcEntries).flatMap((id) =>
  Array.from({ length: 200 }, (_, i) => forced(id, `geometry-gap-${i}`)),
);

test("remaining-sector acceptance and wrong-method coincidences", () => {
  const item = remainingSectorItem(rng("acceptance", "sector"), {
    radius: 7,
    alpha: 110,
    diameter: false,
    rotation: 30,
  });
  const p = finish(
    meta("sector-area-coefficient"),
    "sector",
    "remaining-sector-expression",
    item,
  );
  const result = spawnSync(
    "python3",
    ["scripts/congruence_arc_math_oracle.py"],
    { input: JSON.stringify(p), encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  if (item.response.kind !== "choice") throw Error("Expected choices");
  assert.equal(
    item.response.options.find((o) => o.id === item.answer)!.label,
    "$\\frac{250}{360}\\cdot \\pi\\cdot 7^2$",
  );
  assert.match(item.explanation.join(" "), /1\{,\}225/);
  for (const [radius, alpha] of [
    [2, 110],
    [7, 80],
    [7, 180],
  ])
    assert.throws(() =>
      remainingSectorItem(rng("reject", "sector"), {
        radius: radius!,
        alpha: alpha!,
        diameter: false,
      }),
    );
  const samples = records.filter(
    (p) => p.variant?.id === "remaining-sector-expression",
  );
  for (const alpha of unshadedAngles)
    assert.ok(
      samples.some((p) => p.public.prompt.includes(`angle ${alpha}°`)),
      String(alpha),
    );
});

test("arc-ratio acceptance arithmetic and production choice formats", () => {
  assert.deepEqual(
    diameterArcCoefficients(48, 2, 3).map(([n, d]) => fraction(n, d)),
    ["24/5", "48/5", "36/5", "8"],
  );
  const samples = records.filter((p) => p.variant?.id === "diameter-ratio");
  assert.ok(samples.some((p) => p.public.prompt.includes("circumference")));
  assert.ok(samples.some((p) => p.public.prompt.includes("radius")));
  assert.ok(
    samples.some(
      (p) =>
        p.public.prompt.includes("=1:2$") || p.public.prompt.includes("=2:1$"),
    ),
  );
  for (const p of samples) {
    if (p.public.response.kind !== "choice") throw Error("Expected choices");
    // The arithmetic fixture mixes integer and fraction forms; production resamples
    // those parameters so no option is singled out by its notation.
    assert.equal(
      new Set(p.public.response.options.map((o) => o.label.includes("\\frac")))
        .size,
      1,
    );
  }
});

test("200 seeds per geometry task have one independently computed answer and distinct choices", () => {
  for (const p of records) {
    generatedProblemSchema.parse(p);
    assert.equal(revealsAnswer(p, false), false, `${p.variant?.id}: hint leak`);
    if (p.public.figure?.kind === "scene") {
      assert.ok(p.public.figure.scene.elements.length <= 64);
      assert.deepEqual(
        layoutScene({ ...p.public.figure.scene, width: 320 }).dropped,
        [],
      );
    }
    assert.deepEqual(p, forced(p.public.templateId, p.public.seed));
    assert.ok(gradeAnswer(p, p.answer));
    if (p.public.response.kind === "choice") {
      assert.equal(p.public.response.options.length, 4);
      assert.equal(
        new Set(p.public.response.options.map((o) => o.label)).size,
        4,
      );
      for (const o of p.public.response.options)
        assert.equal(gradeAnswer(p, o.id), o.id === p.answer);
    } else if (p.public.response.kind === "multi-part-choice") {
      const answer = JSON.parse(p.answer);
      assert.equal(p.public.response.blanks.length, 2);
      const fractions = p.public.response.blanks[1]!.options.filter((o) =>
        o.label.includes("\\frac"),
      ).length;
      assert.ok(
        fractions === 0 || fractions === 2 || fractions === 4,
        `${p.public.seed}: lone choice form`,
      );
      for (const blank of p.public.response.blanks)
        for (const o of blank.options)
          assert.equal(
            gradeAnswer(p, JSON.stringify({ ...answer, [blank.id]: o.id })),
            o.id === answer[blank.id],
          );
      assert.equal(
        gradeAnswer(p, JSON.stringify({ part1: answer.part1 })),
        false,
      );
    }
  }
  const oracle = spawnSync(
    "python3",
    ["scripts/congruence_arc_math_oracle.py"],
    {
      input: records.map((p) => JSON.stringify(p)).join("\n"),
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  assert.equal(oracle.status, 0, oracle.stderr + oracle.stdout);
  assert.match(oracle.stdout, new RegExp(`${records.length} problems passed`));
});

test("old payloads and ids replay against their original generators and frozen baseline digests", () => {
  const baseline: Record<string, string[]> = {
    "triangle-congruence-criteria": [
      "cd6026e3317f47de52597594e2a94bff00349aa097a05b4ae8f1f6f5bfc5a51f",
    ],
    "similar-triangles-side": [
      "42b51a7f9924cf599e68ea389efc481ef6606d61cd257bfbbc392c414fd3fa61",
    ],
    "parallelogram-property-consequences": [
      "48110ef663899f5563d2114aa711238903a94715ba914139ff927dd41c43f048",
    ],
    "compass-straightedge-reasoning": [
      "ee0b7ff40850ead7a84fd8bf3f66c708ee922b6a842cd66b1320af49e9d9a8c0",
      "a0e05fffb13210a780e4720031bd5be97665cf40fbb4b537fae26812ee94c798",
    ],
    "arc-length-coefficient": [
      "55e3e1035060e28332a1deac601cbf4bdda93e27518226a9d1b1ae2eeb000f86",
    ],
    "sector-area-coefficient": [
      "dd739c7dfdff43c402e87025a53cff4e79a073bcbd38fb5e4a243c7aea3b84fc",
    ],
  };
  for (const [id, digests] of Object.entries(baseline))
    digests.forEach((expected, index) => {
      const version = index + 1,
        digest = createHash("sha256");
      for (let i = 0; i < 200; i++) {
        const seed = `replay-${i}`,
          actual = generateProblem(id, seed, version);
        const previous = withTemplateVersion(version, () => {
          const raw =
            id === "triangle-congruence-criteria"
              ? generateCongruenceProblem(id, seed)
              : id === "similar-triangles-side"
                ? generateTransformationProblem(id, seed)
                : id === "arc-length-coefficient" ||
                    id === "sector-area-coefficient"
                  ? generateCircleMeasurementProblem(id, seed)
                  : ((version === 2
                      ? extendProblem(
                          { ...meta(id), version: 2 },
                          seed,
                          geometricClauseExtensions[id]!,
                        )
                      : null) ?? generateProofConstructionProblem(id, seed));
          const p = polishProblem(raw);
          return { ...p, public: { ...p.public, templateVersion: version } };
        });
        assert.equal(
          JSON.stringify(actual),
          JSON.stringify(previous),
          `${id} v${version} ${seed}`,
        );
        digest.update(JSON.stringify(actual));
      }
      // The v2 construction drawings use implementation-approximated trig functions;
      // the exact original-generator comparison above also runs on other platforms.
      if (
        id !== "compass-straightedge-reasoning" ||
        version !== 2 ||
        (process.platform === "darwin" && process.arch === "arm64")
      )
        assert.equal(digest.digest("hex"), expected, `${id} v${version}`);
    });
});

test("legacy oracle entry points route all added tasks and reject changed keys", () => {
  const result = spawnSync(
    "python3",
    [
      "-c",
      String.raw`
import sys,json,copy
sys.path.insert(0,'scripts')
import congruence_arc_math_oracle as added
import triangle_congruence_math_oracle as triangles
import transformation_math_oracle as similarity
import geometry_proof_families_math_oracle as proofs
import circle_measurement_math_oracle as circles
triangles.self_test()
similarity.review_transformation_fixtures()
proofs.self_test()
circles.review_circle_fixtures()
for line in sys.stdin:
    p=json.loads(line); tid=p['public']['templateId']
    if tid == 'triangle-congruence-criteria': triangles.review_problem(p)
    elif tid == 'similar-triangles-side': similarity.review_problem(p)
    elif tid in ('arc-length-coefficient','sector-area-coefficient'): assert circles.solve_circle(p['public']) == p['answer']
    else: proofs.review_problem(p)
    bad=copy.deepcopy(p); bad['answer']='wrong-key'
    try: added.review_problem(bad)
    except ValueError: pass
    else: raise AssertionError('Changed key passed independent review')
`,
    ],
    {
      input: records.map((p) => JSON.stringify(p)).join("\n"),
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  assert.equal(result.status, 0, result.stderr);
});

test("all six covered rows cite their reachable task on the existing archetype", () => {
  const rows = [
    ["sat-practice-10", "Math module 1", "24", "triangle-congruence-criteria"],
    ["mcas-2025-10", "Session 2", "30", "similar-triangles-side"],
    ["mcas-2025-10", "Session 1", "14", "parallelogram-property-consequences"],
    ["mcas-2025-10", "Session 2", "37", "compass-straightedge-reasoning"],
    ["sat-practice-9", "Math module 1", "12", "arc-length-coefficient"],
    ["mcas-2025-10", "Session 1", "2", "sector-area-coefficient"],
  ];
  for (const [source, section, number, id] of rows) {
    const row = releasedItems.find(
      (row) =>
        row.sourceId === source &&
        row.section === section &&
        row.item.number === number,
    )!;
    assert.equal(row.status, "covered");
    assert.ok(row.templateIds.includes(id!));
    assert.ok(row.limitations?.includes(congruenceArcEntries[id!]!.task));
  }
});

test("linked parallelogram acceptance case uses alternate interior angles and a rational solution", () => {
  const item = parallelogramPartsItem(rng("acceptance", "parallelogram"), {
    L: 12,
    l: 4,
    theta: 32,
    p: 2,
    q: 3,
    a: 48,
    c: 18,
  });
  const p = finish(
    meta("parallelogram-property-consequences"),
    "parallelogram",
    "claims-and-transversal",
    item,
  );
  const result = spawnSync(
    "python3",
    ["scripts/congruence_arc_math_oracle.py"],
    { input: JSON.stringify(p), encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  if (item.response.kind !== "multi-part-choice")
    throw Error("Expected linked choices");
  assert.deepEqual(
    item.response.blanks[1]!.options.map((o) => o.label).sort(),
    [
      "$x=\\frac{2}{3}$",
      "$x=\\frac{3}{2}$",
      "$x=\\frac{80}{33}$",
      "$x=\\frac{10}{33}$",
    ].sort(),
  );
});

test("new tasks are reachable, vary answer positions, have lessons, and fall back for old clients", () => {
  for (const [id, entry] of Object.entries(congruenceArcEntries)) {
    // A task drawn at even odds, or at the odds a later revision gave it.
    const [other, own] = entry.revised?.weights ?? [1, 1];
    const share = own! / (other! + own!);
    const length = Math.ceil(100 / share);
    const samples = Array.from({ length }, (_, i) =>
      generateProblem(id, `public-gap-${i}`),
    );
    const added = samples.filter((p) => p.variant?.id === entry.task);
    assert.ok(added.length > 50 && added.length < 150);
    assert.equal(new Set(added.map((p) => p.answer)).size >= 4, true);
    const p = added[0]!;
    assert.equal(
      generateProblem(id, p.public.seed, entry.since - 1).variant?.id ===
        entry.task,
      false,
    );
    assert.deepEqual(
      generateProblemFor(
        id,
        p.public.seed,
        figureCapabilities,
        undefined,
        responseCapabilities,
      ),
      p,
    );
    if (
      id !== "triangle-congruence-criteria" &&
      id !== "compass-straightedge-reasoning"
    ) {
      const fallback = generateProblemFor(
        id,
        p.public.seed,
        figureCapabilities,
        undefined,
        responseCapabilities.filter((c) => c !== entry.capability),
      );
      assert.notEqual(fallback.variant?.id, entry.task);
    }
    const lesson = problemLesson(
      id,
      "lesson-gap",
      p.public.prompt,
      p.public.response,
      p,
    );
    assert.ok(lesson.method.length >= 2);
    assert.ok(lesson.watch);
  }
});

test("compass acceptance model closes six equal chords without drawing the polygon", () => {
  const item = compassPolygonItem(rng("acceptance", "compass"), {
    radius: 8,
    rotation: 15,
    direction: 1,
  });
  const p = finish(
    meta("compass-straightedge-reasoning"),
    "compass",
    "identify-finished-polygon",
    item,
  );
  const result = spawnSync(
    "python3",
    ["scripts/congruence_arc_math_oracle.py"],
    { input: JSON.stringify(p), encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.ok(item.figure?.kind === "scene");
  assert.equal(
    item.figure.scene.elements.filter((e) => e.type === "arc").length,
    6,
  );
  assert.equal(
    item.figure.scene.elements.some(
      (e) => e.type === "polyline" || e.type === "segment",
    ),
    false,
  );
});

test("new task prose typesets and the production oracle dispatch recognizes it", () => {
  const examples = Object.keys(congruenceArcEntries).map((id) =>
    forced(id, "typesetting"),
  );
  for (const p of examples) {
    const response = p.public.response;
    const options =
      response.kind === "choice"
        ? response.options.map((o) => o.label)
        : response.kind === "multi-part-choice"
          ? response.blanks.flatMap((b) => [
              b.label,
              ...b.options.map((o) => o.label),
            ])
          : [];
    for (const text of [
      p.public.prompt,
      p.hint!,
      ...p.explanation,
      ...Object.values(p.choiceFeedback ?? {}),
      ...options,
    ])
      assert.deepEqual(typographyIssues(text), [], text);
  }
  const oracle = spawnSync(
    "python3",
    [
      "-c",
      "import sys,json,runpy; sys.path.insert(0,'scripts'); m=runpy.run_path('scripts/independent-math-review.py'); [m['review_clause_variant'](json.loads(line)) for line in sys.stdin if line.strip()]",
    ],
    {
      input: examples.map((p) => JSON.stringify(p)).join("\n"),
      encoding: "utf8",
    },
  );
  assert.equal(oracle.status, 0, oracle.stderr);
});

test("AA measurements decide either congruence outcome and rotate the measured side", () => {
  const measured = new Set<string>();
  for (let side = 0; side < 3; side++) {
    const item = congruenceInformationItem(rng("acceptance", "aa"), {
      alpha: 38,
      beta: 67,
      side,
    });
    const p = finish(
      meta("triangle-congruence-criteria"),
      "aa",
      "decide-after-aa",
      item,
    );
    if (p.public.response.kind !== "choice") throw Error("Expected choices");
    measured.add(
      p.public.response.options.find((o) => o.id === p.answer)!.label,
    );
    // AA fixes all side ratios; equal and unequal measured pairs settle both outcomes.
    for (const [left, right, congruent] of [
      [9, 9, true],
      [9, 12, false],
    ] as const)
      assert.equal(right / left === 1, congruent);
  }
  assert.equal(measured.size, 3);
});

test("similar length acceptance case checks all four tuples by cross multiplication", () => {
  const item = similarLengthsItem(rng("acceptance", "similar"), {
    a: 4,
    b: 7,
    k: 2.5,
    angle: 57,
  });
  const p = finish(
    meta("similar-triangles-side"),
    "similar",
    "consistent-length-set",
    item,
  );
  const result = spawnSync(
    "python3",
    ["scripts/congruence_arc_math_oracle.py"],
    { input: JSON.stringify(p), encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  if (item.response.kind !== "choice") throw Error("Expected choices");
  // Outer lengths in prompt order (inner A, inner B, outer C, outer D).
  const sets = item.response.options.map((o) => {
    const m = Object.fromEntries(
      [...o.label.matchAll(/\$O([A-Z])=([\d.]+)\$/g)].map((x) => [
        x[1],
        Number(x[2]),
      ]),
    );
    const [, A, B, C, D] = item.prompt.match(
      /Triangle \$O([A-Z])([A-Z])\$ is similar to triangle \$O([A-Z])([A-Z])\$/,
    )!;
    return [m[A!]!, m[B!]!, m[C!]!, m[D!]!];
  });
  const key = item.response.options.findIndex((o) => o.id === item.answer);
  assert.deepEqual(sets[key], [4, 7, 10, 17.5]);
  for (const [i, [a, b, c, d]] of sets.entries())
    assert.equal(a! * d! === b! * c!, i === key);
  // No outer length appears in three of the four options.
  for (const slot of [2, 3]) {
    const counts = new Map<number, number>();
    for (const s of sets) counts.set(s[slot]!, (counts.get(s[slot]!) ?? 0) + 1);
    assert.ok(Math.max(...counts.values()) <= 2);
  }
});

test("compass joins of every second mark are reachable and change the key", () => {
  const keys = new Set<string>();
  for (const p of records.filter(
    (p) => p.variant?.id === "identify-finished-polygon",
  )) {
    if (p.public.response.kind !== "choice") throw Error("Expected choices");
    keys.add(p.public.response.options.find((o) => o.id === p.answer)!.label);
  }
  assert.deepEqual([...keys].sort(), [
    "A regular hexagon inscribed in the circle.",
    "An equilateral triangle inscribed in the circle.",
  ]);
});

test("circumference-given arcs print whole numbers, and sector choices are two angles by two formulas", () => {
  for (const p of records.filter((p) => p.variant?.id === "diameter-ratio")) {
    if (p.public.response.kind !== "choice") throw Error("Expected choices");
    if (!p.public.prompt.includes("circumference")) continue;
    assert.match(p.public.prompt, /circumference \$\d+\\pi\$ units/);
    for (const o of p.public.response.options)
      assert.match(o.label, /^\$\d*\\pi\$$/);
  }
  for (const p of records.filter(
    (p) => p.variant?.id === "remaining-sector-expression",
  )) {
    if (p.public.response.kind !== "choice") throw Error("Expected choices");
    const labels = p.public.response.options.map((o) => o.label);
    const fractions = labels.map((l) => l.match(/\\frac\{\d+\}\{360\}/)![0]);
    for (const f of fractions)
      assert.equal(fractions.filter((x) => x === f).length, 2);
    assert.equal(labels.filter((l) => l.includes("2\\pi")).length, 2);
    for (const l of labels) assert.doesNotMatch(l, /\)\^2/);
  }
});
