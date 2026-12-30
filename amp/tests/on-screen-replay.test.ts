import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import type { GeneratedProblem } from "../src/math/contracts";
import { generateProblem, templates } from "../src/math/engine";

/** Types whose figure or wording was corrected after a look at every type on
 * a phone and a desktop: each earlier version, with a digest of forty whole
 * problems taken from main before the change. A saved problem or a printed
 * workbook comes back exactly as it was. */
const saved: Readonly<Record<string, string>> = {
  "oblique-triangle-solve@1": "6a5f1dddeda6a6de",
  "oblique-triangle-solve@2": "814bc269764e5181",
  "symmetry-line-check@1": "cb215a197aeceae3",
  "symmetry-line-count@1": "6ab966b8193afe12",
  "unit-cube-volume@1": "fc7186c5217822ab",
  "unit-cube-volume@2": "b05a09d8bdd76cdd",
};

/** The same on every machine: numbers to nine decimals, text exact. */
function replayDigest(problems: Iterable<GeneratedProblem>): string {
  const hash = createHash("sha256");
  for (const problem of problems)
    hash.update(
      JSON.stringify(problem, (_, value: unknown) =>
        typeof value === "number" ? Number(value.toFixed(9)) : value,
      ),
    );
  return hash.digest("hex").slice(0, 16);
}

for (const [key, digest] of Object.entries(saved))
  test(`${key} reprints as it was saved`, () => {
    const [id, version] = key.split("@") as [string, string];
    const problems = Array.from({ length: 40 }, (_, i) =>
      generateProblem(id, `saved-${i}`, Number(version)),
    );
    assert.equal(replayDigest(problems), digest);
    assert.ok(templates.find((t) => t.id === id)!.version > Number(version));
  });

const sides = (points: readonly (readonly [number, number])[]) =>
  points.map((p, i) => {
    const q = points[(i + 1) % points.length]!;
    return Math.hypot(q[0] - p[0], q[1] - p[1]);
  });

test("a triangle with no line of symmetry is drawn with three plainly different sides", () => {
  // Version 1 drew sides of 3 and 2.91: it looked isosceles, and 1 was a fair
  // answer where 0 was wanted.
  let triangles = 0;
  for (let i = 0; i < 300; i++) {
    const problem = generateProblem("symmetry-line-count", `scalene-${i}`);
    const figure = problem.public.figure;
    assert.ok(figure?.kind === "scene");
    const shape = figure.scene.elements.find((e) => e.type === "polygon");
    assert.ok(shape?.type === "polygon");
    if (shape.points.length !== 3 || problem.answer !== "0") continue;
    triangles++;
    const [a, b, c] = sides(shape.points).sort((x, y) => x - y) as [
      number,
      number,
      number,
    ];
    assert.ok(b / a > 1.25 && c / b > 1.25, `${a} ${b} ${c}`);
  }
  assert.ok(triangles >= 5, `triangles ${triangles}`);
});

test("each dashed line's letter stands clear of the other letters", () => {
  // Version 1 put every letter at its line's upper end: four ends side by
  // side, and the answer's letter floated above another line's.
  let closest = Infinity;
  for (let i = 0; i < 300; i++) {
    const problem = generateProblem("symmetry-line-check", `letters-${i}`);
    const figure = problem.public.figure;
    assert.ok(figure?.kind === "scene");
    const letters = figure.scene.elements.flatMap((e) =>
      e.type === "text" ? [e.at] : [],
    );
    assert.ok(letters.length >= 3);
    for (let a = 0; a < letters.length; a++)
      for (let b = a + 1; b < letters.length; b++)
        closest = Math.min(
          closest,
          Math.hypot(
            letters[a]![0] - letters[b]![0],
            letters[a]![1] - letters[b]![1],
          ),
        );
  }
  // The shapes are about three units across.
  assert.ok(closest >= 0.9, `closest letters ${closest}`);
});

test("a ship's legs are drawn on their bearings, north up", () => {
  // Version 2 laid the first leg along the x-axis whatever its bearing and
  // turned the second leg the other way: "bearing 70°" sailed due east and
  // the turn to 110° went north.
  const bearing = (from: readonly number[], to: readonly number[]) =>
    ((Math.atan2(to[0]! - from[0]!, to[1]! - from[1]!) * 180) / Math.PI + 360) %
    360;
  let ships = 0;
  for (let i = 0; i < 400; i++) {
    const problem = generateProblem("oblique-triangle-solve", `ship-${i}`);
    const said =
      /on bearing (\d+)° for (\d+) km, then travels (\d+) km on bearing (\d+)°/.exec(
        problem.public.prompt,
      );
    if (!said) continue;
    ships++;
    const [b1, d1, d2, b2] = said.slice(1).map(Number) as [
      number,
      number,
      number,
      number,
    ];
    const figure = problem.public.figure;
    assert.ok(figure?.kind === "scene");
    const g = figure.scene.elements.find((e) => e.type === "graph");
    assert.ok(g?.type === "graph");
    assert.deepEqual(g.axisNames, ["E", "N"]);
    const [first, second] = g.segments!;
    const near = (a: number, b: number) =>
      Math.abs(((a - b + 540) % 360) - 180) < 1e-6;
    assert.ok(near(bearing(first!.from, first!.to), b1), `${b1}`);
    assert.ok(near(bearing(second!.from, second!.to), b2 % 360), `${b2}`);
    const length = (s: { from: readonly number[]; to: readonly number[] }) =>
      Math.hypot(s.to[0]! - s.from[0]!, s.to[1]! - s.from[1]!);
    assert.ok(Math.abs(length(first!) - d1) < 1e-6);
    assert.ok(Math.abs(length(second!) - d2) < 1e-6);
  }
  assert.ok(ships >= 20, `ships ${ships}`);
});
