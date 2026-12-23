import { test } from "node:test";
import assert from "node:assert/strict";
import { generatedProblemSchema } from "../src/math/contracts";
import {
  rateTrendGenerate as generate,
  rateTrendTemplates as templates,
} from "../src/math/rate-trend-practice";

const id = "rate-trend-intervals";
type P = ReturnType<typeof generate>;
const sample = (n = 400) =>
  Array.from({ length: n }, (_, i) => generate(id, `m${i}`));
const SIGNED =
  "Rate means the signed rate of change, so a rate that goes from $-2$ to $-5$ is decreasing.";

const choices = (p: P) => {
  const r = p.public.response;
  if (r.kind !== "choice") throw new Error("choice");
  return r.options;
};
const keyLabel = (p: P) => choices(p).find((o) => o.id === p.answer)!.label;

/** The drawn pieces, read back from the public figure only. */
function readCurve(p: P) {
  const fig = p.public.figure;
  if (fig?.kind !== "scene") throw new Error("scene figure");
  const g = fig.scene.elements[0]!;
  if (g.type !== "graph") throw new Error("graph");
  const pieces = g.curves!.map((c) => {
    if (c.fn.f !== "poly") throw new Error("poly");
    return { from: c.domain![0], to: c.domain![1], c: c.fn.c };
  });
  const at = (t: number) =>
    pieces.find((q) => q.from <= t && t <= q.to) ?? pieces.at(-1)!;
  const value = (t: number, c = at(t).c) =>
    c[0]! + t * (c[1]! + t * (c[2]! + t * c[3]!));
  const slope = (t: number, c = at(t).c) =>
    c[1]! + t * (2 * c[2]! + t * 3 * c[3]!);
  const bend = (t: number, c = at(t).c) => 2 * c[2]! + 6 * c[3]! * t;
  const grid = g.grid as [number, number];
  return { T: g.x[1], y: g.y, grid, pieces, value, slope, bend };
}
type Curve = ReturnType<typeof readCurve>;
/** Maximal runs of inputs, on a fine scan, where the test holds; the ends
 * are snapped to the grid lines they fall on. */
function runs(c: Curve, holds: (t: number) => boolean) {
  const n = 4800;
  const out: [number, number][] = [];
  let start: number | null = null;
  for (let i = 0; i <= n; i++) {
    const t = (c.T * (i + 0.37)) / n;
    const ok = i < n && holds(t);
    if (ok && start === null) start = (c.T * i) / n;
    if (!ok && start !== null) {
      out.push([start, (c.T * i) / n]);
      start = null;
    }
  }
  return out.map(
    ([a, b]) =>
      [
        Math.round(a / c.grid[0]) * c.grid[0],
        Math.round(b / c.grid[0]) * c.grid[0],
      ] as [number, number],
  );
}
const spanText = (list: [number, number][]) => {
  const items = list.map(([a, b]) => `$${a}<t<${b}$`);
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
};

test("same seed, same problem; every problem meets the contract", () => {
  assert.equal(templates.length, 1);
  assert.equal(templates[0]!.skillId, "pcx-rate-patterns");
  const offset = templates[0]!.difficultyOffset!;
  assert.ok(offset >= 0 && offset <= 0.85);
  for (let i = 0; i < 60; i++) {
    const a = generate(id, `d${i}`);
    assert.deepEqual(generate(id, `d${i}`), a);
    assert.equal(a.public.skillId, "pcx-rate-patterns");
    generatedProblemSchema.parse(a);
    assert.ok(a.public.prompt.includes(SIGNED), a.public.prompt);
  }
});

test("every task, every asked behavior, every story and both wave forms are reached", () => {
  const seen = new Map<string, number>();
  const count = (k: string) => seen.set(k, (seen.get(k) ?? 0) + 1);
  for (const p of sample(600)) {
    const v = p.variant!.id;
    count(v);
    const prompt = p.public.prompt;
    if (v === "wave") {
      count(/\\cos/.test(prompt) ? "cos" : "sin");
      count(`period:${/\\frac\{(\d*)\\pi\}\{(\d+)\}/.exec(prompt)![2]}`);
      count(`key:${keyLabel(p)}`);
    } else {
      count(/The graph shows (the \w+)/.exec(prompt)![1]!);
      if (v === "intervals")
        count(/is .+? ((?:in|de)creasing at an? (?:in|de)creasing rate)\?$/.exec(prompt)![1]!);
      else count(/change from (\w+) to/.exec(prompt)![1]! + " first");
      count(`pieces:${readCurve(p).pieces.length}`);
    }
  }
  for (const [k, least] of [
    ["intervals", 180],
    ["wave", 140],
    ["inflection", 100],
    ["cos", 50],
    ["sin", 50],
    ["period:6", 15],
    ["period:12", 15],
    ["period:30", 15],
    ["period:365", 15],
    ["key:Increasing at an increasing rate", 25],
    ["key:Increasing at a decreasing rate", 25],
    ["key:Decreasing at an increasing rate", 25],
    ["key:Decreasing at a decreasing rate", 25],
    ["the depth", 20],
    ["the temperature", 20],
    ["the height", 20],
    ["the charge", 20],
    ["the number", 20],
    ["the price", 20],
    ["the volume", 20],
    ["increasing at an increasing rate", 30],
    ["increasing at a decreasing rate", 30],
    ["decreasing at an increasing rate", 30],
    ["decreasing at a decreasing rate", 30],
    ["increasing first", 30],
    ["decreasing first", 30],
    ["pieces:5", 100],
    ["pieces:6", 40],
  ] as const)
    assert.ok((seen.get(k) ?? 0) >= least, `${k}: ${seen.get(k)}`);
});

test("graphs: smooth, inside the window, turning and bending only on grid lines, every piece visibly curved", () => {
  for (const p of sample(500)) {
    if (p.variant!.id === "wave") continue;
    const c = readCurve(p);
    const height = c.y[1] - c.y[0];
    assert.equal(c.pieces[0]!.from, 0);
    assert.equal(c.pieces.at(-1)!.to, c.T);
    assert.match(p.public.prompt, new RegExp(`\\$0\\\\le t\\\\le ${c.T}\\$`));
    for (const [i, q] of c.pieces.entries()) {
      assert.ok(Number.isInteger(q.from / c.grid[0]), "a join on a grid line");
      assert.ok(q.to - q.from >= 2 * c.grid[0], "a piece two cells wide");
      // A piece changes by at least 1.2 cells, so its bend can be seen.
      const change = Math.abs(c.value(q.to, q.c) - c.value(q.from, q.c));
      assert.ok(change >= 1.2 * c.grid[1] - 1e-6, `${change}`);
      // Slope and bending keep one sign inside a piece.
      const inside = [0.1, 0.3, 0.5, 0.7, 0.9].map(
        (f) => q.from + f * (q.to - q.from),
      );
      assert.equal(new Set(inside.map((t) => c.slope(t, q.c) > 0)).size, 1);
      assert.equal(new Set(inside.map((t) => c.bend(t, q.c) > 0)).size, 1);
      const next = c.pieces[i + 1];
      if (!next) continue;
      assert.equal(next.from, q.to);
      assert.ok(Math.abs(c.value(q.to, q.c) - c.value(q.to, next.c)) < 1e-7);
      assert.ok(Math.abs(c.slope(q.to, q.c) - c.slope(q.to, next.c)) < 1e-7);
    }
    for (let i = 0; i <= 200; i++) {
      const v = c.value((c.T * i) / 200);
      assert.ok(v >= c.y[0] - 1e-9 && v <= c.y[1] + 1e-9);
    }
    // One high point, one low point, and two or three changes of bending.
    const rising = runs(c, (t) => c.slope(t) > 0),
      falling = runs(c, (t) => c.slope(t) < 0);
    assert.equal(rising.length + falling.length, 3);
    const up = runs(c, (t) => c.bend(t) > 0),
      down = runs(c, (t) => c.bend(t) < 0);
    assert.ok([3, 4].includes(up.length + down.length));
    assert.ok(height > 0);
  }
});

test("intervals: the key is exactly where the asked behavior holds, and each wrong choice is a named mix-up", () => {
  let checked = 0;
  for (const p of sample(500)) {
    if (p.variant!.id !== "intervals") continue;
    checked++;
    const c = readCurve(p);
    const m = /((?:in|de)creasing) at an? ((?:in|de)creasing) rate\?$/.exec(
      p.public.prompt,
    )!;
    const rising = m[1] === "increasing",
      rateUp = m[2] === "increasing";
    const key = runs(c, (t) => c.slope(t) > 0 === rising && c.bend(t) > 0 === rateUp);
    assert.equal(keyLabel(p), spanText(key));
    const wrong = [
      runs(c, (t) => c.slope(t) > 0 === rising),
      runs(c, (t) => c.bend(t) > 0 === rateUp),
      runs(c, (t) => c.slope(t) > 0 === rising && c.bend(t) > 0 !== rateUp),
    ].map(spanText);
    assert.deepEqual(
      choices(p)
        .filter((o) => o.id !== p.answer)
        .map((o) => o.label)
        .sort(),
      wrong.sort(),
    );
  }
  assert.ok(checked > 150);
});

test("inflection: the key is the one time the asked change of bending happens", () => {
  let checked = 0;
  for (const p of sample(500)) {
    if (p.variant!.id !== "inflection") continue;
    checked++;
    const c = readCurve(p);
    const before = /change from (\w+) to (\w+)\?$/.exec(p.public.prompt)!;
    assert.notEqual(before[1], before[2]);
    const up = runs(c, (t) => c.bend(t) > 0);
    const down = runs(c, (t) => c.bend(t) < 0);
    // The rate stops increasing where an upward run ends inside the window.
    const ends = (before[1] === "increasing" ? up : down)
      .map(([, b]) => b)
      .filter((b) => b < c.T);
    assert.equal(ends.length, 1, p.public.prompt);
    assert.equal(keyLabel(p), `$t=${ends[0]}$`);
    const times = choices(p).map((o) => Number(/^\$t=(\d+)\$$/.exec(o.label)![1]));
    assert.deepEqual(
      times,
      [...times].sort((a, b) => a - b),
    );
    // The other three are the opposite change and the high and low points.
    const turns = [
      ...runs(c, (t) => c.slope(t) > 0),
      ...runs(c, (t) => c.slope(t) < 0),
    ]
      .map(([, b]) => b)
      .filter((b) => b < c.T);
    const opposite = (before[1] === "increasing" ? down : up)
      .map(([, b]) => b)
      .filter((b) => b < c.T);
    for (const t of times.filter((x) => x !== ends[0]))
      assert.ok(turns.includes(t) || opposite.includes(t), `${t}`);
    assert.equal(times.filter((t) => turns.includes(t)).length, 2);
  }
  assert.ok(checked > 90);
});

test("wave: the input is clear of every maximum, minimum and midline crossing, and the key matches the model's differences", () => {
  let checked = 0;
  for (const p of sample(500)) {
    if (p.variant!.id !== "wave") continue;
    checked++;
    assert.equal(p.public.figure, undefined);
    const m =
      /\$([A-Za-z])\(t\)=([\d.]+)\\(cos|sin)\\left\(\\frac\{(\d*)\\pi\}\{(\d+)\}\(t-(\d+)\)\\right\)\+([\d.]+)\$.* at \$t=(\d+)\$\?$/.exec(
        p.public.prompt,
      )!;
    const A = Number(m[2]),
      B = (Number(m[4] || 1) * Math.PI) / Number(m[5]),
      h = Number(m[6]),
      D = Number(m[7]),
      t = Number(m[8]);
    const period = (2 * Math.PI) / B;
    assert.ok([12, 24, 60, 365].includes(Math.round(period)));
    assert.ok(t >= 1 && t <= period && h >= 1 && h < period);
    const f = (x: number) =>
      A * (m[3] === "cos" ? Math.cos : Math.sin)(B * (x - h)) + D;
    // A quarter of a period holds one behavior; the input is at least a
    // twelfth of a period from each end of its quarter.
    const part = ((((t - h) / period) % 1) + 1) % 1;
    const inQuarter = (part * 4) % 1;
    assert.ok(inQuarter >= 1 / 3 - 1e-9 && inQuarter <= 2 / 3 + 1e-9);
    const e = period / 1000;
    const rising = f(t + e) > f(t - e);
    const rateUp = f(t + e) - 2 * f(t) + f(t - e) > 0;
    assert.equal(
      keyLabel(p),
      `${rising ? "Increasing" : "Decreasing"} at ${rateUp ? "an increasing" : "a decreasing"} rate`,
    );
    assert.deepEqual(
      choices(p).map((o) => o.label),
      [
        "Increasing at an increasing rate",
        "Increasing at a decreasing rate",
        "Decreasing at an increasing rate",
        "Decreasing at a decreasing rate",
      ],
    );
    // The worked check prints the model's own values.
    const check = p.explanation.find((s) => s.startsWith("Check with values"))!;
    for (const [, x, v] of check.matchAll(/\((\d+)\)\\approx(-?[\d.]+)\$/g))
      assert.ok(Math.abs(f(Number(x)) - Number(v)) < 0.0051, check);
  }
  assert.ok(checked > 120);
});

test("choices: four distinct options, feedback on each wrong one, keys spread over positions, no answer in the hint", () => {
  const positions = new Map<string, number>();
  for (const p of sample(500)) {
    const options = choices(p);
    assert.equal(new Set(options.map((o) => o.label)).size, 4);
    assert.deepEqual(
      Object.keys(p.choiceFeedback!).sort(),
      options.map((o) => o.id).filter((x) => x !== p.answer),
    );
    positions.set(p.answer, (positions.get(p.answer) ?? 0) + 1);
    assert.ok(!p.hint.includes(keyLabel(p)), p.hint);
    assert.ok(!p.hint.toLowerCase().includes(keyLabel(p).toLowerCase()));
    assert.ok(p.explanation.length >= 3);
    assert.ok(
      p.explanation.join(" ").includes(keyLabel(p).replace(/^[ID]/, (x) => x.toLowerCase())),
      "the worked steps reach the key",
    );
  }
  for (const o of ["option-a", "option-b", "option-c", "option-d"])
    assert.ok((positions.get(o) ?? 0) >= 80, `${o}: ${positions.get(o)}`);
});
