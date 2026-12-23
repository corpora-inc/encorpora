import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  generateProblem,
  generateProblemFor,
  gradeAnswer,
  polishProblem,
  templates,
} from "../src/math/engine";
import { generateSatGeometryDataProblem } from "../src/math/sat-geometry-data-practice";
import {
  coordinateCircleTemplates,
  generateCoordinateCircleProblem,
} from "../src/math/coordinate-circle-practice";
import { extendProblem } from "../src/math/clause-kit";
import { circleClauseExtensions } from "../src/math/circle-clauses";
import { withTemplateVersion } from "../src/math/variation/axes";
import {
  generatedProblemSchema,
  responseCapabilities,
  figureCapabilities,
} from "../src/math/contracts";
import {
  arcCentralItem,
  circleCoordinateItem,
  circleCoordinateTasks,
  circleGapEntries,
  circleGapProblem,
  drawnRadiusItem,
  pointCircleItem,
  tangentPointItem,
  type CircleCoordinateFixture,
} from "../src/math/circle-gap-variants";
import { rng, finish } from "../src/math/number-geometry-clause-kit";
import { problemLesson } from "../src/content/problem-lessons";
import { layoutScene } from "../src/math/scene";
import { revealsAnswer } from "./fixtures/hint-rules";
import { typographyIssues } from "./fixtures/math-typography";
import { releasedItems } from "../src/curriculum/released-items";

const meta = (id: string) => templates.find((t) => t.id === id)!;
const forced = (id: string, task: string, seed: string) =>
  circleGapProblem(meta(id), seed, task)!;
const records = Object.entries(circleGapEntries).flatMap(([id, entry]) =>
  entry.tasks.flatMap((task) =>
    Array.from({ length: 200 }, (_, i) => forced(id, task, `circle-gap-${i}`)),
  ),
);

test("every circle task has 200 deterministic, independently checked seeds", () => {
  for (const p of records) {
    generatedProblemSchema.parse(p);
    assert.deepEqual(
      p,
      forced(p.public.templateId, p.variant!.id, p.public.seed),
    );
    assert.ok(gradeAnswer(p, p.answer));
    assert.equal(
      revealsAnswer(p, false),
      false,
      `${p.variant!.id}/${p.public.seed}: hint leaks`,
    );
    if (p.public.response.kind === "choice") {
      assert.equal(p.public.response.options.length, 4);
      assert.equal(
        new Set(p.public.response.options.map((o) => o.label)).size,
        4,
      );
      for (const option of p.public.response.options)
        assert.equal(gradeAnswer(p, option.id), option.id === p.answer);
    }
  }
  const oracle = spawnSync("python3", ["scripts/circle_gap_math_oracle.py"], {
    input: records.map((p) => JSON.stringify(p)).join("\n"),
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  assert.equal(oracle.status, 0, oracle.stderr + oracle.stdout);
  assert.ok(oracle.stdout.includes(`${records.length} problems passed`));
});

test("circle text typesets and the production oracle dispatch validates every task", () => {
  const examples = Object.entries(circleGapEntries).flatMap(([id, entry]) =>
    entry.tasks.map((task) => forced(id, task, "typesetting")),
  );
  for (const p of examples) {
    const strings = [
      p.public.prompt,
      p.hint,
      ...p.explanation,
      ...Object.values(p.choiceFeedback ?? {}),
      ...("label" in p.public.response && p.public.response.label
        ? [p.public.response.label]
        : []),
      ...(p.public.response.kind === "choice"
        ? p.public.response.options.map((o) => o.label)
        : []),
    ];
    for (const text of strings)
      assert.deepEqual(typographyIssues(text), [], `${p.variant!.id}: ${text}`);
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
    },
  );
  assert.equal(result.status, 0, result.stderr);
});

test("concentric numeric entry preserves exact grading and the SAT field policy", () => {
  const p = forced(
    "circle-equation",
    "concentric-radius-squared",
    "sat-policy",
  );
  assert.equal(p.entryPolicy, "sat-spr");
  const item = { ...p, answer: "729/4" };
  for (const input of ["729/4", "182.25", "182.2", "182.3"])
    assert.ok(gradeAnswer(item, input), input);
  for (const input of ["182", "182.4", "121.5"])
    assert.ok(!gradeAnswer(item, input), input);
});

test("existing circle problems keep lessons on their existing tasks", () => {
  const newTaskPrompts =
    /Translate it|could be the \$x\$-coordinate|every real value|exact radius\?|axis at exactly one point|second circle|correctly locates|Which other point|nonreflex central angle|Which drawn segment/;
  for (const id of Object.keys(circleGapEntries)) {
    const learner = generateProblem(id, "legacy-lesson-review", 1);
    for (let n = 0; n < 8; n++) {
      const lesson = problemLesson(
        id,
        `legacy-help-${n}`,
        learner.public.prompt,
        learner.public.response,
        learner,
      );
      assert.ok(
        !newTaskPrompts.test(lesson.example.prompt),
        `${id}: ${lesson.example.prompt}`,
      );
    }
  }
});

test("every covered question is attached to a reachable named task", () => {
  const rows = [
    [
      "circle-equation",
      "translated-equation",
      "sat-practice-4",
      "Math module 2",
      "25",
    ],
    [
      "circle-equation",
      "possible-coordinate",
      "sat-practice-5",
      "Math module 1",
      "22",
    ],
    [
      "circle-equation",
      "translated-resized-equation",
      "sat-practice-6",
      "Math module 1",
      "23",
    ],
    [
      "circle-equation",
      "symbolic-center-radius",
      "sat-practice-7",
      "Math module 1",
      "15",
    ],
    [
      "circle-equation",
      "expanded-radical-radius",
      "sat-practice-7",
      "Math module 2",
      "25",
    ],
    [
      "circle-equation",
      "axis-tangency-equation",
      "sat-practice-10",
      "Math module 1",
      "23",
    ],
    [
      "circle-equation",
      "concentric-radius-squared",
      "sat-practice-11",
      "Math module 1",
      "20",
    ],
    [
      "coordinate-distance-exact",
      "compare-to-circle",
      "mcas-2025-10",
      "Session 2",
      "26",
    ],
    [
      "circle-segment-lengths",
      "point-membership",
      "sat-practice-5",
      "Math module 2",
      "26",
    ],
    [
      "circle-angles",
      "arc-to-central",
      "sat-practice-4",
      "Math module 1",
      "20",
    ],
    ["circle-angles", "arc-to-central", "mcas-2025-10", "Session 2", "22"],
    [
      "mcas-circle-radius-distance",
      "identify-segment",
      "vasol-2014-5",
      "Test form",
      "27",
    ],
  ];
  for (const [id, task, source, section, number] of rows) {
    assert.ok(circleGapEntries[id!]!.tasks.includes(task!));
    const row = releasedItems.find(
      (item) =>
        item.sourceId === source &&
        item.section === section &&
        item.item.number === number,
    );
    assert.ok(row, `${source}/${section}/${number}`);
    assert.equal(row.status, "covered");
    assert.deepEqual(row.templateIds, [id]);
    assert.ok(
      records.some((p) => p.public.templateId === id && p.variant?.id === task),
    );
  }
});

test("point-circle fixtures include inside, boundary and exterior comparisons", () => {
  const where = (label: string) => label.split(" ")[2];
  for (const [P, expected] of [
    [[6, 2], "inside"],
    [[0, 7], "on"],
    [[8, 2], "outside"],
  ] as const) {
    const item = pointCircleItem(rng("point-fixture", expected), {
      C: [0, 0],
      R: [-7, 0],
      P: [...P],
    });
    assert.ok(item.response.kind === "choice");
    assert.equal(
      where(item.response.options.find((o) => o.id === item.answer)!.label),
      expected,
    );
    if (expected === "inside")
      assert.deepEqual(item.response.options.map((o) => o.label).sort(), [
        "$P$ lies inside the circle because $CP<CR$.",
        "$P$ lies on the circle because $CP=CR$.",
        "$P$ lies outside the circle because $CP<CR$.",
        "$P$ lies outside the circle because $CP>CR$.",
      ]);
  }
  const seen = new Set(
    records
      .filter((p) => p.variant?.id === "compare-to-circle")
      .map(
        (p) =>
          p.public.response.kind === "choice" &&
          where(
            p.public.response.options.find((o) => o.id === p.answer)!.label,
          ),
      ),
  );
  assert.deepEqual([...seen].sort(), ["inside", "on", "outside"]);
});

test("tangent membership includes exact halves and axis-aligned radii", () => {
  for (const [C, T] of [
    [
      [2, -3],
      [8, 5],
    ],
    [
      [-2, 3],
      [-2, 10],
    ],
    [
      [4, -1],
      [-5, -1],
    ],
  ] as const) {
    const item = tangentPointItem(rng("tangent-fixture", String(T)), {
      C: [...C],
      T: [...T],
      t: 0.5,
    });
    assert.ok(item.response.kind === "choice");
    const correct = item.response.options.find(
      (o) => o.id === item.answer,
    )!.label;
    if (T[0] === 8) assert.equal(correct, "$(12,2)$");
    const result = spawnSync("python3", ["scripts/circle_gap_math_oracle.py"], {
      input: JSON.stringify(
        finish(
          meta("circle-segment-lengths"),
          "fixture",
          "point-membership",
          item,
        ),
      ),
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
  }
  for (const [Q, residual] of [
    [[14, 13], 50],
    [[12, 8], 24],
    [[12, 3], 4],
  ] as const)
    assert.equal(3 * (Q[0] - 8) + 4 * (Q[1] - 5), residual);
});

test("major arcs use the long sweep while minor arcs accept exact half degrees", () => {
  const major = arcCentralItem(rng("arc-fixture", "major"), {
    theta: 112,
    arcGiven: "major",
    format: "choice",
  });
  assert.ok(major.response.kind === "choice");
  assert.deepEqual(
    major.response.options.map((o) => o.label).sort(),
    ["112°", "124°", "248°", "56°"].sort(),
  );
  const minor = arcCentralItem(rng("arc-fixture", "minor"), {
    theta: 73.5,
    arcGiven: "minor",
    format: "number",
  });
  assert.equal(minor.answer, "73.5");
  const result = spawnSync("python3", ["scripts/circle_gap_math_oracle.py"], {
    input: [major, minor]
      .map((item) =>
        JSON.stringify(
          finish(meta("circle-angles"), "fixture", "arc-to-central", item),
        ),
      )
      .join("\n"),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  const seen = new Set(
    records
      .filter((p) => p.variant?.id === "arc-to-central")
      .map((p) => `${p.variant!.axes!["arc-given"]}/${p.public.response.kind}`),
  );
  // A marked minor arc prints the answer. Version 3 drew it; version 4 does not.
  assert.deepEqual([...seen].sort(), ["major/choice", "major/number"]);
  const stored = Array.from({ length: 200 }, (_, i) =>
    generateProblem("circle-angles", `circle-gap-${i}`, 3),
  );
  assert.ok(stored.some((p) => p.variant?.axes?.["arc-given"] === "minor"));
});

test("drawn radius fixture offers a radius, proper chord, diameter and interior segment", () => {
  const item = drawnRadiusItem(rng("radius-fixture", "five"), {
    radius: 5,
    rotation: 0,
    interior: [0, 2],
    names: ["A", "B", "C", "D", "E"],
  });
  assert.ok(item.response.kind === "choice");
  assert.equal(
    item.response.options.find((o) => o.id === item.answer)!.label,
    "$\\overline{OA}$",
  );
  assert.deepEqual(
    item.response.options.map((o) => o.label).sort(),
    [
      "$\\overline{OA}$",
      "$\\overline{BC}$",
      "$\\overline{CD}$",
      "$\\overline{OE}$",
    ].sort(),
  );
  const result = spawnSync("python3", ["scripts/circle_gap_math_oracle.py"], {
    input: JSON.stringify(
      finish(
        meta("mcas-circle-radius-distance"),
        "fixture",
        "identify-segment",
        item,
      ),
    ),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
});

test("seven original acceptance models have exact answers", () => {
  const fixtures: [
    (typeof circleCoordinateTasks)[number],
    CircleCoordinateFixture,
    string,
  ][] = [
    [
      "translated-equation",
      { h: 3, k: -2, R: 49, u: 0, v: -5 },
      "$(x-3)^2+(y+7)^2=49$",
    ],
    ["possible-coordinate", { h: -6, k: 11, R: 64, possibleX: -13 }, "-13"],
    [
      "translated-resized-equation",
      { h: -3, k: 2, R: 16, u: 0, v: -7, scale: 3 },
      "$(x+3)^2+(y+5)^2=144$",
    ],
    [
      "symbolic-center-radius",
      { h: -9, k: 0, R: 100, parameterAxis: "y" },
      "Center $(-9,t)$ and radius 10",
    ],
    [
      "expanded-radical-radius",
      { h: 5, k: -2, R: 53, expandedMoved: false },
      "$\\sqrt{53}$",
    ],
    [
      "axis-tangency-equation",
      { h: 6, k: -2, R: 36, axis: "y" },
      "$(x-6)^2+(y+2)^2=36$",
    ],
    ["concentric-radius-squared", { h: 2, k: -5, R: 81, scale: 1.5 }, "729/4"],
  ];
  const corpus = fixtures.map(([task, fixed, expected]) => {
    const item = circleCoordinateItem(rng("fixture", task), task, fixed);
    const label =
      item.response.kind === "choice"
        ? item.response.options.find((o) => o.id === item.answer)!.label
        : item.answer;
    assert.equal(label, expected);
    const p = finish(meta("circle-equation"), `fixture-${task}`, task, item);
    if (task === "concentric-radius-squared") {
      assert.ok(gradeAnswer(p, "182.25"));
      assert.ok(gradeAnswer(p, "729/4"));
      assert.ok(!gradeAnswer(p, "121.5"));
    }
    return p;
  });
  const result = spawnSync("python3", ["scripts/circle_gap_math_oracle.py"], {
    input: corpus.map((p) => JSON.stringify(p)).join("\n"),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
});

test("old circle versions preserve their complete 200-seed payloads", () => {
  const digests: Record<string, string[]> = {
    "circle-equation": [
      "ff9e9828722182c9306cc1a465ebb54fa3b2dec155ea6efc9ecec68b1a236fca",
      "2ee46583276d2b1bbbe936d65f55652b9b157750c0c9525442451c6a8dee37a4",
    ],
    "coordinate-distance-exact": [
      "ebcf2d2abc898e668b759e9343d6c52bbc61628a2642e4806b185a4aabd42469",
    ],
    "circle-segment-lengths": [
      "4f1eb45b0eb3ea091b8b2bfb90b9db863496cb51a8e0707c579d5ccb7f3104cc",
    ],
    "circle-angles": [
      "1389ed945d6a341842277c55950a29dfb949759d2946e12e1f05cf921d65b28f",
      "40badb78298bfdfcdd6aed1404d1e1e6a182cc5e023e5e4f856967ed787915bb",
    ],
    "mcas-circle-radius-distance": [
      "5904f3cc89e372fa36768773b45bcd7fdbc6c23139a8f3b422dc214712669b25",
    ],
  };
  for (const [id, hashes] of Object.entries(digests))
    hashes.forEach((expected, i) => {
      const payloads = Array.from({ length: 200 }, (_, n) =>
        generateProblem(id, `circle-replay-${n}`, i + 1),
      );
      if (
        id === "circle-segment-lengths" ||
        (id === "circle-angles" && i === 1)
      ) {
        // These unchanged generators use implementation-approximated sin/cos
        // coordinates. Compare every byte on the same runtime; the captured
        // full-payload digest additionally applies on its original platform.
        const previous = payloads.map((p) => {
          if (id === "circle-segment-lengths")
            return withTemplateVersion(1, () =>
              polishProblem(generateSatGeometryDataProblem(id, p.public.seed)),
            );
          const base = coordinateCircleTemplates.find((t) => t.id === id)!;
          const original = withTemplateVersion(2, () =>
            polishProblem(
              extendProblem(
                { ...base, version: 2 },
                p.public.seed,
                circleClauseExtensions[id]!,
              ) ?? generateCoordinateCircleProblem(id, p.public.seed),
            ),
          );
          return {
            ...original,
            public: { ...original.public, templateVersion: 2 },
          };
        });
        assert.equal(JSON.stringify(payloads), JSON.stringify(previous));
        if (process.platform !== "darwin" || process.arch !== "arm64") return;
      }
      assert.equal(
        createHash("sha256").update(JSON.stringify(payloads)).digest("hex"),
        expected,
        `${id} v${i + 1}`,
      );
    });
});

test("new task values are reachable, capability gated and have matching lessons", () => {
  for (const [id, entry] of Object.entries(circleGapEntries)) {
    const found = new Map<string, ReturnType<typeof generateProblem>>();
    for (let i = 0; i < 600 && found.size < entry.tasks.length; i++) {
      const p = generateProblem(id, `reach-circle-${i}`);
      if (entry.tasks.includes(p.variant?.id ?? ""))
        found.set(p.variant!.id, p);
    }
    assert.equal(found.size, entry.tasks.length, id);
    assert.ok(
      meta(id).requiredResponseCapabilities?.includes("single-choice-v1"),
    );
    for (const [task, p] of found) {
      assert.deepEqual(
        generateProblem(id, p.public.seed, p.public.templateVersion),
        p,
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
      if (p.public.response.kind === "choice") {
        const old = generateProblemFor(
          id,
          p.public.seed,
          figureCapabilities,
          undefined,
          [],
        );
        assert.equal(
          old.public.response.kind === "number" ||
            old.public.response.kind === "fraction" ||
            meta(id).requiredResponseCapability === "single-choice-v1",
          true,
        );
      }
      const lesson = problemLesson(
        id,
        `lesson-${task}`,
        p.public.prompt,
        p.public.response,
        p,
      );
      assert.ok(lesson.method.length >= 2);
      assert.ok(lesson.watch);
      assert.ok(lesson.principle);
      if (p.public.figure?.kind === "scene") {
        const scene = p.public.figure.scene;
        for (const width of [320, 390, 612])
          assert.doesNotThrow(() => layoutScene({ ...scene, width }));
      }
    }
  }
});
