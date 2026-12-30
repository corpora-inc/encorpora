import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import type { GeneratedProblem } from "../src/math/contracts";
import {
  generateProblem,
  generateProblemFor,
  gradeAnswer,
  templates,
} from "../src/math/engine";
import {
  figureCapabilities,
  responseCapabilities,
} from "../src/math/contracts";

const draws = (id: string, n = 300) =>
  Array.from({ length: n }, (_, i) => generateProblem(id, `audit-68-${i}`));
const ints = (text: string) =>
  (text.replaceAll("−", "-").match(/-?\d+/g) ?? []).map(Number);
const keyLabel = (p: GeneratedProblem) =>
  p.public.response.kind === "choice"
    ? p.public.response.options.find((o) => o.id === p.answer)!.label
    : p.answer;
const offset = (id: string) =>
  templates.find((t) => t.id === id)!.difficultyOffset ?? 0;

/* 68-01 */
const PIS = [Math.PI, 3.14, 22 / 7];
const saysPi = (p: GeneratedProblem) =>
  p.public.prompt.includes("Use the $\\pi$ key on a calculator.");
const agrees = (value: (pi: number) => number, round = Math.round) =>
  new Set(PIS.map((pi) => round(value(pi)))).size === 1;
test("a walkway's area grades the same with 3.14, 22/7 and the pi key", () => {
  for (const p of draws("geo-ring-area")) {
    const [size, border] = ints(p.public.prompt) as [number, number];
    const inner = p.public.prompt.includes("diameter") ? size / 2 : size;
    const k = (inner + border) ** 2 - inner ** 2;
    for (const pi of PIS)
      assert.ok(gradeAnswer(p, `${Math.round(pi * k)}`), p.public.prompt);
    assert.ok(!gradeAnswer(p, `${Math.round(Math.PI * k) + 1}`));
  }
  for (const p of draws("ring-area-steps")) {
    const [size, border] = ints(p.public.prompt) as [number, number];
    const inner = p.public.prompt.includes("diameter") ? size / 2 : size;
    const k = (inner + border) ** 2 - inner ** 2;
    assert.ok(
      agrees((pi) => pi * k),
      p.public.prompt,
    );
  }
});
test("other answers rounded from pi either name the pi key or do not depend on it", () => {
  for (const p of [
    ...draws("geo-arc-length-rounded"),
    ...draws("geo-volume-context").filter((q) =>
      q.public.prompt.includes("bucket"),
    ),
    ...draws("density-volume-steps").filter((q) =>
      q.public.prompt.includes("bucket"),
    ),
  ])
    assert.ok(saysPi(p), p.public.prompt);
  for (const p of draws("geo-sphere-diameter")) {
    const volume = ints(p.public.prompt)[0]!;
    const twice = p.public.prompt.includes("diameter") ? 2 : 1;
    assert.ok(
      agrees((pi) => 10 * twice * Math.cbrt((3 * volume) / (4 * pi))),
      p.public.prompt,
    );
  }
  for (const p of draws("geo-volume-context").filter((q) =>
    q.public.prompt.includes("cone"),
  )) {
    const [r, h, load] = ints(p.public.prompt) as [number, number, number];
    assert.ok(
      agrees((pi) => (pi * r * r * h) / 3 / load, Math.ceil),
      p.public.prompt,
    );
  }
});

/* 68-02 */
test("scientific notation gives each animal and object a size it can have", () => {
  for (const p of draws("scientific-notation-work")) {
    const text = p.public.prompt;
    const plain = Number(
      /(?:weighs|mass of) ([\d,]+) /.exec(text)![1]!.replaceAll(",", ""),
    );
    const [first, second] = [
      ...text.matchAll(/\$([\d.]+)\\times10\^\{(\d+)\}\$/g),
    ].map((m) => Number(m[1]) * 10 ** Number(m[2])) as [number, number];
    const within = (v: number, lo: number, hi: number) =>
      assert.ok(v >= lo && v <= hi, `${v}: ${text}`);
    if (text.includes("blue whale")) {
      within(plain, 150_000, 440_000);
      within(first, 6_000, 14_000);
      within(second, 200, 700);
    } else {
      within(plain, 1_000_000, 28_000_000);
      within(first, 1_500, 4_000);
      within(second, 1, 50);
    }
  }
});

/* 68-03, 68-04 */
test("a third-side hint names the limit the question asks for", () => {
  for (const p of draws("triangle-third-side")) {
    const [a, b] = ints(p.public.prompt) as [number, number];
    const sum = p.hint.includes(`${a} + ${b}`),
      gap = p.hint.includes(`${Math.max(a, b)} − ${Math.min(a, b)}`);
    const wants = p.public.prompt.includes("greatest")
      ? [true, false]
      : p.public.prompt.includes("least")
        ? [false, true]
        : [true, true];
    assert.deepEqual([sum, gap], wants, p.hint);
    assert.match(p.hint, /Call the third side \$s\$/);
  }
});
test("angle hints teach the fact and never state the key", () => {
  for (const p of draws("angle-pair-measure"))
    if (p.explanation.join(" ").includes("vertical angles")) {
      assert.doesNotMatch(p.hint, /measures \d+°, the same as/);
      assert.match(p.hint, /across the crossing/);
    }
  for (const p of draws("triangle-angle-sum"))
    assert.match(p.hint, /^The three angles of every triangle add to 180°/);
  for (const id of ["angle-pair-measure", "triangle-angle-sum"])
    for (const p of draws(id)) assert.doesNotMatch(p.hint, /^So /);
});

/* 68-05 */
test("a question with a true partial reason asks for the full one", () => {
  const items = draws("percent-rewrite-reasoning").filter((p) =>
    Object.values(p.choiceFeedback ?? {}).some((f) =>
      f.startsWith("True, but incomplete"),
    ),
  );
  assert.ok(items.length > 40);
  for (const p of items) assert.match(p.public.prompt, /explains fully why/);
});

/* 68-06 */
test("system lines print no zero constant and no denominator that is not there", () => {
  for (const id of [
    "system-line-points",
    "system-intersection-reason",
    "system-crossing-estimate",
  ])
    for (const p of draws(id, 150)) {
      const shown = `${p.public.prompt} ${p.hint}`;
      assert.doesNotMatch(shown, /x \+ 0/, id);
      assert.doesNotMatch(shown, /\d\/\dx/, id);
      if (id === "system-line-points") {
        const line = /first line is \$([^$]+)\$/.exec(p.hint)![1]!;
        assert.equal(
          p.hint.includes("denominator"),
          line.includes("\\frac"),
          p.hint,
        );
      }
    }
});

/* 68-07 */
test("a slope story only moves in ways its situation can", () => {
  for (const p of draws("mcas-slope-sign-description")) {
    const key = keyLabel(p);
    if (/tickets/.test(p.public.prompt)) assert.equal(key, "Positive");
    if (/days/.test(p.public.prompt)) assert.equal(key, "Negative");
  }
  const seen = new Set(draws("mcas-slope-sign-description").map(keyLabel));
  assert.deepEqual([...seen].sort(), ["Negative", "Positive", "Zero"]);
});

/* 68-08 to 68-11 */
test("signed addition always has a sign to deal with", () => {
  for (const p of draws("integer-addition")) {
    if (p.variant?.axes?.clause) continue;
    const [a, b] = ints(p.public.prompt.replace(/[()]/g, " ")) as [
      number,
      number,
    ];
    assert.ok(a < 0 || b < 0, p.public.prompt);
  }
  for (const p of draws("signed-fraction-sum")) {
    if (p.variant?.axes?.clause) continue;
    const expression = p.public.prompt;
    assert.ok(
      /\$-|\(-/.test(expression) || p.answer.startsWith("-"),
      expression,
    );
  }
});
test("no data list repeats one value", () => {
  for (const id of ["range-data", "median-data", "interquartile-range-data"])
    for (const p of draws(id)) {
      const list = /data: ([^A-Za-z]+?)\.(?: |$)/.exec(p.public.prompt)![1]!;
      assert.ok(new Set(list.split(", ")).size > 1, p.public.prompt);
    }
});
test("a container is never one whole liter, nor all of the water", () => {
  for (const p of draws("fraction-group-count")) {
    const m = /holds (\d+)\/(\d+) liter.* in (\d+)\/\d+ liters/.exec(
      p.public.prompt,
    );
    if (!m) continue;
    assert.notEqual(m[1], m[2], p.public.prompt);
    assert.notEqual(m[1], m[3], p.public.prompt);
  }
});
test("a grouped equation has a multiplier to undo", () => {
  for (const p of draws("grouped-linear-equation"))
    assert.doesNotMatch(p.public.prompt, /\$-?1\(|x \+ 0\)/);
});

/* 68-12, 68-13, 68-14 */
test("conversion proportions vary the units, the order and the unknown", () => {
  const items = draws("conversion-proportion-blanks");
  const units = new Set<string>(),
    keys = new Set<string>();
  for (const p of items) {
    units.add(/^One (\w+) is about [\d.]+ (\w+)/.exec(p.public.prompt)![0]!);
    keys.add(p.answer);
    const r = p.public.response;
    assert.ok(r.kind === "multi-part-choice");
    assert.equal(r.blanks[0]!.options.length, 5);
    // The two ratios are equal: a : b = c : d with x worked out.
    const key = JSON.parse(p.answer) as Record<string, string>;
    const card = (id: string) =>
      r.blanks.find((b) => b.id === id)!.options.find((o) => o.id === key[id])!
        .label;
    const x = Number(
      /x = [^$]*= ([\d{},.]+)\$/
        .exec(p.explanation.at(-1)!)![1]!
        .replace(/[{},]/g, ""),
    );
    const value = (id: string) =>
      card(id) === "$x$" ? x : Number(card(id).replaceAll(",", ""));
    assert.ok(
      Math.abs(value("a") * value("d") - value("b") * value("c")) < 1e-6,
      p.public.prompt,
    );
    assert.ok(gradeAnswer(p, p.answer));
  }
  assert.ok(units.size >= 8, `${units.size} unit pairs`);
  assert.ok(keys.size >= 6, `${keys.size} different keys`);
});
test("dilation rules use fractional factors, and no card is negative", () => {
  const factors = new Set<string>();
  for (const p of draws("dilation-rule-slots")) {
    const [x, , image] = ints(p.public.prompt) as number[];
    factors.add((image! / x!).toFixed(3));
    const r = p.public.response;
    assert.ok(r.kind === "multi-part-choice");
    for (const o of r.blanks[0]!.options) assert.doesNotMatch(o.label, /[-−]/);
  }
  for (const k of [3 / 2, 2 / 3, 3 / 4]) assert.ok(factors.has(k.toFixed(3)));
});
test("a distance graph rises, falls or stays level", () => {
  const seen = new Map<string, number>();
  for (const p of draws("distance-graph-meaning")) {
    const f = p.public.figure;
    assert.ok(f?.kind === "coordinate-plane");
    const [a, b] = f.points;
    assert.ok(a && b);
    const want =
      b.y > a.y ? "increases" : b.y < a.y ? "decreases" : "stays constant";
    assert.equal(keyLabel(p), `Distance from home ${want}.`);
    assert.ok(b.y <= f.yMax && b.y >= 0);
    seen.set(want, (seen.get(want) ?? 0) + 1);
  }
  for (const n of seen.values()) assert.ok(n > 60);
  assert.equal(seen.size, 3);
});

/* 68-35, 68-37 */
test("grade 6 expression items need no signed products", () => {
  for (const p of draws("distributive-expression-choice"))
    assert.match(p.public.prompt, /equals \$[2-6]\(x/);
  for (const p of draws("substitute-linear-expression")) {
    if (p.variant?.axes?.task) continue;
    const m = /value of (−?)(\d+)x .*when x = (-?)/.exec(p.public.prompt)!;
    assert.deepEqual([m[1], m[3]], ["", ""], p.public.prompt);
    assert.doesNotMatch(p.answer, /^-/, p.public.prompt);
  }
});

/* 68-41 */
test("grade 7 angle equations keep x on one side", () => {
  for (const p of draws("angle-equation", 400)) {
    if (!/ cross at /.test(p.public.prompt)) continue;
    const expressions = [
      ...p.public.prompt.matchAll(/\$?\((\d*)x[^)]*\)\$?°/g),
    ];
    if (expressions.length === 2)
      assert.match(p.hint, /=180\$/, "two expressions only on a line");
    else assert.equal(expressions.length, 1, p.public.prompt);
  }
  for (const p of draws("angle-claim-reasoning"))
    assert.doesNotMatch(p.public.prompt, /triangle/);
});
test("the triangle bound sits with the triangle angle sum", () => {
  const items = draws("triangle-angle-sum").filter((p) =>
    p.public.prompt.includes("greatest possible"),
  );
  assert.ok(items.length > 20);
  for (const p of items) {
    const known = ints(p.public.prompt)[0]!;
    assert.ok(gradeAnswer(p, `${180 - known - 1}`));
    assert.ok(!gradeAnswer(p, `${180 - known}`));
    assert.ok(!gradeAnswer(p, `${180 - known - 2}`));
  }
});

/* 68-35, 38 to 40, 43, 44, 51 */
test("types above or below their skill's grade carry the offset", () => {
  /* A whole grade up, a type can open most new sessions. These three keep the
     level they had until each moves to the skill it belongs to; the second
     stops just short of a grade (curriculum-audit-levels.test.ts). */
  assert.equal(offset("equivalent-expressions-check"), 0.3);
  assert.equal(offset("staar-signed-exponent-order"), 0.95);
  assert.equal(offset("variation-constant"), 0.35);
  for (const id of [
    "grouped-linear-inequality",
    "cancelled-linear-inequality",
    "inequality-both-sides-number-line",
    "show-work-rental-plans",
    "solve-justify-inequality",
    "absolute-compound-inequality",
    "interest-compare-years-grade-8",
    "interest-table-type",
    "credit-card-balance",
    "credit-cost-concepts",
  ])
    assert.equal(offset(id), 1, id);
  assert.equal(offset("quartile-list"), -0.8);
});

/* 68-52, 68-53 */
const without = (missing: string) =>
  responseCapabilities.filter((c) => c !== missing);
test("three given sides come with the circles that place the vertex", () => {
  let circles = 0;
  for (const p of draws("triangle-construct-plot")) {
    const r = p.public.response;
    assert.ok(r.kind === "point-plot");
    const sides = [...p.public.prompt.matchAll(/\$(AC|BC)=(\d+)\$/g)];
    if (sides.length < 2) {
      assert.equal(r.given?.circles, undefined);
      continue;
    }
    circles++;
    const [[x, y]] = JSON.parse(p.answer) as [[number, number]];
    assert.equal(r.given?.circles?.length, 2);
    for (const c of r.given!.circles!)
      assert.equal((x - c.x) ** 2 + (y - c.y) ** 2, c.r ** 2);
  }
  assert.ok(circles > 60);
});
test("points are plotted and read at halves", () => {
  const half = draws("plot-points").filter(
    (p) =>
      p.public.response.kind === "point-plot" &&
      p.public.response.grid.step === 0.5,
  );
  assert.ok(half.length > 60);
  for (const p of half) {
    const points = JSON.parse(p.answer) as [number, number][];
    assert.ok(points.every((q) => q.some((v) => !Number.isInteger(v))));
    assert.ok(gradeAnswer(p, JSON.stringify([...points].reverse())));
    const [first, ...rest] = points;
    const moved = [first![0] === 3 ? 2.5 : first![0] + 0.5, first![1]];
    assert.ok(!gradeAnswer(p, JSON.stringify([moved, ...rest])));
    // Off the lattice.
    assert.ok(
      !gradeAnswer(p, JSON.stringify([[first![0] + 0.25, first![1]], ...rest])),
    );
  }
  const read = draws("coordinate-point-reading").filter((p) =>
    p.answer.includes("."),
  );
  assert.ok(read.length > 50);
  for (const p of read) {
    const n = Number(p.answer);
    assert.ok(gradeAnswer(p, p.answer) && gradeAnswer(p, `${2 * n}/2`));
    assert.ok(!gradeAnswer(p, `${-n}`) && !gradeAnswer(p, `${n + 0.5}`));
  }
});
test("a client without the newer point plots gets the version before", () => {
  for (const id of ["plot-points", "triangle-construct-plot"])
    for (let i = 0; i < 40; i++) {
      const seed = `old-${i}`;
      const old = generateProblemFor(
        id,
        seed,
        [...figureCapabilities],
        undefined,
        without("point-plot-v2"),
      );
      const r = old.public.response;
      assert.ok(r.kind === "point-plot");
      assert.equal(r.grid.step, 1);
      assert.equal(r.given?.circles, undefined);
    }
});

/* 68-54 */
test("a prism's front face can be a triangle or a trapezoid", () => {
  const seen = new Set<number>();
  for (const p of draws("composite-face-prism-volume")) {
    const f = p.public.figure;
    assert.ok(f?.kind === "extruded-polygon");
    seen.add(f.face.length);
    const doubled = f.face.reduce((sum, [x, y], i) => {
      const [u, v] = f.face[(i + 1) % f.face.length]!;
      return sum + x * v - u * y;
    }, 0);
    const volume = (doubled / 2) * f.depth;
    assert.ok(gradeAnswer(p, `${volume}`), p.public.prompt);
    if (f.face.length === 3)
      assert.ok(!gradeAnswer(p, `${2 * volume}`), "half was forgotten");
  }
  assert.ok(seen.has(3) && seen.has(4) && seen.has(6));
});

/* 68-45 */
test("grade 6 asks for the median and the range of a listed set", () => {
  const seen = new Set<string>();
  for (const p of draws("dot-plot-mean")) {
    const m = /: ([\d, ]+)\. What is the (median|range)\?$/.exec(
      p.public.prompt,
    );
    if (!m) continue;
    const v = m[1]!.split(", ").map(Number);
    const s = [...v].sort((a, b) => a - b),
      k = Math.floor(s.length / 2);
    const want =
      m[2] === "range"
        ? s.at(-1)! - s[0]!
        : s.length % 2
          ? s[k]!
          : (s[k - 1]! + s[k]!) / 2;
    assert.ok(gradeAnswer(p, `${want}`), p.public.prompt);
    if (m[2] === "median" && s.length % 2)
      assert.ok(!gradeAnswer(p, `${v[k]}`), "middle of the unordered list");
    seen.add(m[2]!);
  }
  assert.equal(seen.size, 2);
});

/* 68-56 */
test("circle items also go back from the measure to the length", () => {
  for (const id of [
    "circle-area-coefficient",
    "circle-circumference-coefficient",
  ]) {
    const back = draws(id).filter((p) =>
      /What is its (radius|diameter)/.test(p.public.prompt),
    );
    assert.ok(back.length > 60, id);
    for (const p of back) {
      const measure = Number(/of \$?([\d.]+)/.exec(p.public.prompt)![1]);
      const pi = p.public.prompt.includes("Use 3.14") ? 3.14 : 1;
      const diameter = id.includes("area")
        ? 2 * Math.sqrt(measure / pi)
        : measure / pi;
      const wanted = p.public.prompt.includes("its radius")
        ? diameter / 2
        : diameter;
      assert.ok(gradeAnswer(p, `${Math.round(wanted)}`), p.public.prompt);
      assert.ok(!gradeAnswer(p, `${Math.round(2 * wanted)}`));
      assert.ok(!gradeAnswer(p, `${measure}`));
    }
  }
});

/** The last version each type had before these changes, and a digest of forty
 * problems it generated then. A saved problem or workbook must reprint so. */
const SAVED: Readonly<Record<string, readonly [number, string]>> = {
  "geo-arc-length-rounded": [1, "cfd7b16a7657333d"],
  "geo-ring-area": [1, "60b6a8f1650d49ee"],
  "geo-sphere-diameter": [1, "1136791f2073052f"],
  "geo-volume-context": [1, "31c85a022216d606"],
  "density-volume-steps": [1, "1a2963dd9a3a131c"],
  "ring-area-steps": [1, "93a540cab0a3bdcb"],
  "scientific-notation-work": [1, "384e663650a95910"],
  "triangle-third-side": [1, "a0cd9563dbcd5480"],
  "angle-pair-measure": [2, "ab297f599076714b"],
  "angle-equation": [2, "50405ed1e37a1938"],
  "triangle-angle-sum": [1, "7673bd8ea8aea24f"],
  "percent-rewrite-reasoning": [1, "936999aa8b7885a8"],
  "system-line-points": [1, "71baf577a5240dc7"],
  "system-intersection-reason": [1, "25b99ddcd804f51c"],
  "system-crossing-estimate": [1, "7a7fc7a3c5865269"],
  "mcas-slope-sign-description": [1, "25af1627d1139d99"],
  "integer-addition": [2, "627aaf1576924e8e"],
  "signed-fraction-sum": [2, "ecf31245a9a12838"],
  "range-data": [1, "b0a57d36b0bb81b9"],
  "median-data": [1, "2098054a22ecd9f9"],
  "interquartile-range-data": [1, "4c1caf1818f0f5b1"],
  "fraction-group-count": [2, "2d56fe619987c75f"],
  "grouped-linear-equation": [1, "dade7a50994684b4"],
  "conversion-proportion-blanks": [1, "6f0c83cf21ceebcb"],
  "dilation-rule-slots": [1, "c3e9cddca5d98054"],
  "distance-graph-meaning": [1, "4b8c685aa6159cb3"],
  "distributive-expression-choice": [1, "cf5fdec2dc828468"],
  "substitute-linear-expression": [2, "8e3977c8f59040d7"],
  "angle-claim-reasoning": [1, "f0aaa760ee4afbba"],
  "triangle-construct-plot": [1, "5d2e72c22c06d73a"],
  "plot-points": [1, "f3ef03acf8dfb202"],
  "coordinate-point-reading": [1, "a55cac3d301b659e"],
  "composite-face-prism-volume": [1, "db95d05ca74e2f39"],
  "circle-area-coefficient": [1, "958303b2223e77c8"],
  "circle-circumference-coefficient": [1, "e75cc67816751748"],
  "dot-plot-mean": [1, "079201fe10a74576"],
};
test("the version before each change still reprints exactly", () => {
  for (const [id, [version, digest]] of Object.entries(SAVED)) {
    const hash = createHash("sha256");
    for (let i = 0; i < 40; i++) {
      const p = generateProblem(id, `saved-${i}`, version);
      const { prompt, ...rest } = p.public;
      hash.update(
        JSON.stringify([
          // The current version drops a full stop after display math; a
          // reprint keeps it. Everything else must match.
          prompt.replace(/\$\.$/, "$"),
          rest,
          p.answer,
          p.hint,
          p.explanation,
          p.choiceFeedback ?? null,
        ]),
      );
    }
    assert.equal(hash.digest("hex").slice(0, 16), digest, id);
    assert.ok(templates.find((t) => t.id === id)!.version > version, id);
  }
});
