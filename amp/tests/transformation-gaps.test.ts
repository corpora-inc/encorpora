import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import test from "node:test";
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
  clientCanDraw,
} from "../src/math/contracts";
import { clauseProblem } from "../src/math/clause-extensions";
import {
  composeCoordinates,
  parameterCoordinateAngles,
  nonoriginDilation,
  transformationGapExtensions,
} from "../src/math/transformation-gap-clauses";
import { problemLesson } from "../src/content/problem-lessons";
import { layoutScene, type Graph } from "../src/math/scene";
import { withLegacySurfaces } from "../src/math/number-domain-axes";

// Captured before extending these templates; every previously released version.
const replay: [string, number, string][] = [
  [
    "dilation-measure",
    1,
    "2520431cdbe6fb576084eeacc38b8f91bd90c1744600f62da3e11f5cdc4dc2b2",
  ],
  [
    "dilation-measure",
    2,
    "8a7446796b2ef152ad0cae9458457392bdfdd5753e02266e65a371b2a128536d",
  ],
  [
    "transformation-image",
    1,
    "8225ef5895ad22f57e4edbd01bba5859c027342b02f719c18473cc929bb76f01",
  ],
  [
    "transformation-image",
    2,
    "f8b96b97be42f650ed3ea2dbac56f17b9f4f7235a3734d67f6bb2d677891ad5a",
  ],
  [
    "mcas-rotational-symmetry",
    1,
    "b7b0c4b1cdd77279e01166c8dd25a33036a1f26d5b308bd6046dc4b761516a1c",
  ],
  [
    "transformation-sequence-mapping",
    1,
    "c9f43c934ce8afb9f364432a4a9ec606c7b9c0a10298124a21c398d6d7fb8857",
  ],
  [
    "dilation-scale-factor",
    1,
    "10df31f616a30f0cd4444e518fac28ead95930611acc696da300e38368c76a3f",
  ],
];
test("transformation additions preserve every older version byte for byte", () => {
  for (const [id, version, digest] of replay) {
    const problems = Array.from({ length: 40 }, (_, i) =>
      generateProblem(id, `transform-replay:${i}`, version),
    );
    assert.equal(
      createHash("sha256").update(JSON.stringify(problems)).digest("hex"),
      digest,
      `${id} v${version}`,
    );
  }
});

for (const [id, extension] of Object.entries(transformationGapExtensions)) {
  for (const task of extension.variants)
    test(`${id}/${task}: 240 independently solved seeds, grading and fallback`, () => {
      const meta = templates.find((t) => t.id === id)!;
      // The checker reads the version a learner's problem carries.
      const cases = Array.from({ length: 240 }, (_, i) => {
        const p = clauseProblem(meta, `gap:${i}`, task)!;
        return {
          ...p,
          public: { ...p.public, templateVersion: meta.version },
        };
      });
      for (const p of cases) {
        const parsed = generatedProblemSchema.safeParse(p);
        assert.ok(
          parsed.success,
          parsed.success ? "" : JSON.stringify(parsed.error.issues),
        );
        assert.ok(gradeAnswer(p, p.answer));
        const response = p.public.response;
        if (response.kind === "choice" || response.kind === "figure-choice") {
          assert.equal(response.options.length, 4);
          assert.equal(new Set(response.options.map((o) => o.label)).size, 4);
          for (const o of response.options)
            assert.equal(gradeAnswer(p, o.id), o.id === p.answer);
        }
      }
      const result = spawnSync(
        "python3",
        [
          "-c",
          String.raw`
import copy, json, sys
sys.path.insert(0, 'scripts')
import transformation_gap_math_oracle as oracle
import importlib.util
spec = importlib.util.spec_from_file_location('review', 'scripts/independent-math-review.py')
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)
print(oracle.self_test())
cases = json.load(sys.stdin)
for p in cases:
    oracle.review_problem(p)
    assert review.solve(p['public']) == oracle.solve(p['public'])
    wrong = copy.deepcopy(p)
    if p['public']['response']['kind'] in ('choice', 'figure-choice'):
        wrong['answer'] = next(o['id'] for o in p['public']['response']['options'] if o['id'] != p['answer'])
    elif p['public']['response']['kind'] == 'structured-work':
        a = json.loads(p['answer']); a[-1][0] = str(int(a[-1][0]) + 1); wrong['answer'] = json.dumps(a)
    else:
        wrong['answer'] = str(oracle.F(p['answer']) + 1)
    try: oracle.review_problem(wrong)
    except ValueError: pass
    else: raise AssertionError('Wrong answer escaped')
print(len(cases), 'independent answers and rejected mutations')
`,
        ],
        {
          input: JSON.stringify(cases),
          encoding: "utf8",
          maxBuffer: 16 * 1024 * 1024,
        },
      );
      assert.equal(result.status, 0, result.stderr);
      let seen = false;
      for (let i = 0; i < 120; i++) {
        const p = generateProblem(id, `reachable:${i}`);
        if (p.variant?.id !== task) continue;
        seen = true;
        assert.deepEqual(
          generateProblem(id, p.public.seed, p.public.templateVersion),
          p,
        );
        const fallback = generateProblemFor(
          id,
          p.public.seed,
          figureCapabilities,
          undefined,
          ["single-choice-v1"],
        );
        assert.ok(
          ["number", "fraction", "choice"].includes(
            fallback.public.response.kind,
          ),
        );
        const full = generateProblemFor(
          id,
          p.public.seed,
          figureCapabilities,
          undefined,
          responseCapabilities,
        );
        assert.equal(full.variant?.id, task);
        const lesson = problemLesson(
          id,
          "gap-lesson",
          p.public.prompt,
          p.public.response,
          p,
        );
        assert.ok(lesson.method.length >= 2);
        break;
      }
      assert.ok(seen, `${task} must be reachable through the engine`);
    });
}

test("parameter coordinates give equal perpendicular legs before and after growth", () => {
  const draws = [-2, 1, 5, 0];
  const p = parameterCoordinateAngles((lo, hi) =>
    draws.length ? draws.shift()! : lo,
  );
  assert.match(p.prompt, /A\(-2,1\)/);
  assert.match(p.prompt, /D\(-2,6\+u\)/);
  assert.match(p.prompt, /E\(3\+u,1\)/);
  assert.equal(p.response.kind, "choice");
  if (p.response.kind === "choice")
    assert.equal(
      p.response.options.find((o) => o.id === p.answer)!.label,
      "$(90-t)^\\circ$",
    );
});

test("composed coordinates include the intermediate work and retain vertex labels", () => {
  const draws = [-4, 2, 1, 5, 3, -1, 1, -2, 3, 1];
  const s = composeCoordinates((lo) => (draws.length ? draws.shift()! : lo));
  assert.deepEqual(JSON.parse(s.answer), [
    ["4", "2"],
    ["-1", "5"],
    ["-3", "-1"],
    ["2", "5"],
    ["-3", "8"],
    ["-5", "2"],
  ]);
  const meta = templates.find((t) => t.id === "transformation-image")!;
  const p = clauseProblem(meta, "gap:4", "compose-all-vertices")!;
  const rows = JSON.parse(p.answer);
  [rows[rows.length - 3], rows[rows.length - 2]] = [
    rows[rows.length - 2],
    rows[rows.length - 3],
  ];
  assert.equal(gradeAnswer(p, JSON.stringify(rows)), false);
});

test("a client without a task's response format is never sent the type; generation still falls back", () => {
  const id = "mcas-rotational-symmetry",
    meta = templates.find((t) => t.id === id)!;
  // The drawn-outline task is a figure choice: a client that cannot show one
  // is not admitted (clientCanDraw), so it is never served that task.
  assert.equal(
    clientCanDraw(meta, {
      figureCapabilities,
      responseCapabilities: ["single-choice-v1"],
    }),
    false,
  );
  assert.ok(
    clientCanDraw(meta, {
      figureCapabilities,
      responseCapabilities: ["single-choice-v1", "figure-choice-v1"],
    }),
  );
  // Defense in depth: generation alone still keeps the original format.
  for (let i = 0; i < 100; i++) {
    assert.equal(
      generateProblemFor(id, `old-client:${i}`, [], undefined, [
        "single-choice-v1",
      ]).public.response.kind,
      "choice",
    );
  }
  for (const id of Object.keys(transformationGapExtensions)) {
    const meta = templates.find((t) => t.id === id)!;
    const needs = [
      ...new Set(
        [
          meta.requiredResponseCapability,
          ...(meta.requiredResponseCapabilities ?? []),
        ].filter((c) => c !== undefined),
      ),
    ];
    assert.ok(
      clientCanDraw(meta, { figureCapabilities, responseCapabilities: needs }),
      id,
    );
    for (const cap of needs)
      assert.equal(
        clientCanDraw(meta, {
          figureCapabilities,
          responseCapabilities: needs.filter((c) => c !== cap),
        }),
        false,
        `${id} admits a client without ${cap}`,
      );
    for (let i = 0; i < 30; i++) {
      const p = withLegacySurfaces(() => generateProblem(id, `legacy:${i}`));
      assert.ok(
        !transformationGapExtensions[id]!.variants.includes(
          p.variant?.id ?? "",
        ),
      );
    }
  }
});

test("required shape models, directions, factors and zero coordinates are reachable", () => {
  const factors = new Set<string>(),
    orders = new Set<number>(),
    mirrors = new Set<string>();
  let intermediate = 0,
    finalOnly = 0,
    zero = 0,
    zeroShift = 0,
    concave = 0;
  for (let i = 0; i < 240; i++) {
    for (const [id, extension] of Object.entries(transformationGapExtensions)) {
      const meta = templates.find((t) => t.id === id)!;
      for (const task of extension.variants) {
        const p = clauseProblem(meta, `gap:${i}`, task)!;
        if (task === "nonorigin-rectangle") factors.add(p.answer);
        if (
          task === "compose-all-vertices" &&
          p.public.response.kind === "structured-work"
        ) {
          if (p.public.response.rows.length === 6) intermediate++;
          else finalOnly++;
          if (p.answer.includes('"0"')) zero++;
          if (
            !/units? (?:right|left)/.test(p.public.prompt) ||
            !/units? (?:up|down)/.test(p.public.prompt)
          )
            zeroShift++;
          assert.doesNotMatch(p.public.prompt, /langle/);
        }
        if (p.public.response.kind === "figure-choice") {
          const correct = p.public.response.options.find(
            (o) => o.id === p.answer,
          )!;
          if (task === "ungridded-reflection")
            mirrors.add(correct.label.split(" ")[0]!);
          else {
            const polygon = correct.scene.elements.find(
              (e) => e.type === "polygon" && e.id === "original",
            )!;
            assert.equal(polygon.type, "polygon");
            if (polygon.type === "polygon") {
              orders.add(polygon.points.length);
              if (polygon.points.length === 8) concave++;
            }
          }
          for (const option of p.public.response.options) {
            for (const box of [
              { width: 280, maxHeight: 280 },
              { width: 288, maxHeight: 160 },
            ]) {
              const layout = layoutScene({ ...option.scene, ...box });
              assert.ok(
                layout.width <= box.width + 2 &&
                  layout.height <= box.maxHeight + 2,
              );
            }
          }
        }
      }
    }
  }
  assert.deepEqual([...factors].sort(), ["1/2", "1/4", "2", "3", "3/2", "4"]);
  assert.deepEqual([...orders].sort(), [3, 4, 5, 6, 8]);
  assert.deepEqual([...mirrors].sort(), ["Diagonal", "Horizontal", "Vertical"]);
  assert.ok(intermediate && finalOnly && zero && zeroShift && concave);
});

test("nonorigin dilation fixture uses center offsets and large factors stay readable", () => {
  const draws = [4, 2, -1, 2, 1, 1, 1];
  const fixture = nonoriginDilation((lo) =>
    draws.length ? draws.shift()! : lo,
  );
  assert.equal(fixture.answer, "3");
  assert.equal(fixture.figure?.kind, "scene");
  if (fixture.figure?.kind === "scene") {
    const g = fixture.figure.scene.elements[0] as Graph;
    assert.deepEqual(
      g.points!.map((p) => [p.x, p.y]),
      [
        [3, 0],
        [5, 0],
        [5, 2],
        [3, 2],
        [5, 2],
        [11, 2],
        [11, 8],
        [5, 8],
        [2, -1],
      ],
    );
  }
  const meta = templates.find((t) => t.id === "dilation-scale-factor")!;
  let large = 0;
  for (let i = 0; i < 240; i++) {
    const p = clauseProblem(meta, `gap:${i}`, "nonorigin-rectangle")!;
    if (p.public.figure?.kind !== "scene") throw new Error("Missing grid");
    const g = p.public.figure.scene.elements[0] as Graph;
    const layout = layoutScene({ ...p.public.figure.scene, width: 288 });
    const points = g.points!;
    for (const point of points) {
      assert.ok(
        point.x >= g.x[0] &&
          point.x <= g.x[1] &&
          point.y >= g.y[0] &&
          point.y <= g.y[1],
      );
    }
    for (const [i, a] of points.entries())
      for (const b of points.slice(i + 1)) {
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (distance)
          assert.ok(
            distance * layout.scale >= 10,
            `Overlapping point marks: ${p.public.seed}`,
          );
      }
    for (const [a, b] of [
      [0, 1],
      [1, 2],
      [4, 5],
      [5, 6],
    ]) {
      const side = Math.hypot(
        points[a!]!.x - points[b!]!.x,
        points[a!]!.y - points[b!]!.y,
      );
      assert.ok(
        side * layout.scale >= 10,
        `Unreadable side ${p.public.seed}: ${side * layout.scale}`,
      );
    }
    const [numerator, denominator = 1] = p.answer.split("/").map(Number);
    assert.equal(gradeAnswer(p, `${denominator}/${numerator}`), false);
    // The origin is in view and the grid stays countable.
    assert.ok(g.x[0] <= 0 && g.x[1] >= 0 && g.y[0] <= 0 && g.y[1] >= 0);
    assert.ok(Math.max(g.x[1] - g.x[0], g.y[1] - g.y[0]) <= 30);
    // Common wrong methods never give the key: dividing coordinates measured
    // from the origin, or subtracting a length from its image.
    const k = numerator! / denominator;
    const z = points[8]!;
    for (let v = 0; v < 4; v++) {
      const a = points[v]!,
        b = points[v + 4]!;
      if (a.x) assert.notEqual(b.x / a.x, k);
      if (a.y) assert.notEqual(b.y / a.y, k);
      assert.notEqual(Math.abs(Math.abs(b.x - z.x) - Math.abs(a.x - z.x)), k);
      assert.notEqual(Math.abs(Math.abs(b.y - z.y) - Math.abs(a.y - z.y)), k);
    }
    for (const [a, b] of [
      [0, 1],
      [1, 2],
    ]) {
      const side = Math.hypot(
        points[a!]!.x - points[b!]!.x,
        points[a!]!.y - points[b!]!.y,
      );
      const image = Math.hypot(
        points[a! + 4]!.x - points[b! + 4]!.x,
        points[a! + 4]!.y - points[b! + 4]!.y,
      );
      assert.notEqual(Math.abs(image - side), k);
    }
    if (p.answer === "4") large++;
  }
  assert.ok(large > 10);
});

test("sequence choices balance axis and order, and the wrong order never gives the key", () => {
  const sequence = templates.find(
    (t) => t.id === "transformation-sequence-mapping",
  )!;
  const image = templates.find((t) => t.id === "transformation-image")!;
  for (let i = 0; i < 240; i++) {
    const p = clauseProblem(sequence, `gap:${i}`, "graphed-pentagon")!;
    assert.equal(p.public.response.kind, "choice");
    if (p.public.response.kind !== "choice") continue;
    const labels = p.public.response.options.map((o) => o.label);
    assert.equal(labels.filter((l) => l.includes("$x$-axis")).length, 2);
    assert.equal(labels.filter((l) => l.startsWith("Translate")).length, 2);
    assert.ok(labels.every((l) => !l.includes("langle")));
    const c = clauseProblem(image, `gap:${i}`, "compose-all-vertices")!;
    const axis = /over the \$([xy])\$-axis/.exec(c.public.prompt)![1]!;
    assert.match(
      c.public.prompt,
      axis === "x" ? /units? (?:up|down)/ : /units? (?:right|left)/,
    );
  }
});
