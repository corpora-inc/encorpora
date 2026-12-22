import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { test } from "node:test";
import type { GeneratedProblem } from "../src/math/contracts";
import { generatedProblemSchema } from "../src/math/contracts";
import { generateProblem, gradeAnswer, templates } from "../src/math/engine";
import { layoutScene } from "../src/math/scene";

const draws = (id: string, n = 500, version?: number) =>
  Array.from({ length: n }, (_, i) =>
    generateProblem(id, `geometry-${i}`, version),
  );
const share = (ps: GeneratedProblem[], is: (p: GeneratedProblem) => boolean) =>
  ps.filter(is).length / ps.length;
const task = (p: GeneratedProblem) =>
  p.variant?.axes?.task ?? p.variant?.axes?.clause ?? "legacy";
const key = (p: GeneratedProblem) =>
  p.public.response.kind === "choice"
    ? p.public.response.options.find((o) => o.id === p.answer)!.label
    : p.answer;
const ints = (text: string) => (text.match(/\d+/g) ?? []).map(Number);

const reviewScript = String.raw`
import importlib.util, json, sys
from fractions import Fraction
sys.path.insert(0, 'scripts')
spec = importlib.util.spec_from_file_location('review', 'scripts/independent-math-review.py')
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)
for p in json.load(sys.stdin):
    family = review.FAMILY_ORACLE_FOR.get(p['public']['templateId'])
    if family is not None:
        family.review_problem(p)
    if p['public']['response']['kind'] == 'structured-work':
        continue
    got, answer = review.solve(p['public']), p['answer']
    same = got == answer
    if not same and p['public']['response']['kind'] in ('number', 'fraction'):
        same = Fraction(got) == Fraction(answer)
    if not same:
        raise SystemExit(f"{p['public']['prompt']}: got {answer}, expected {got}")
`;
/** The repository's independent reviewer, which reads the public problem. */
function reviewed(problems: GeneratedProblem[]) {
  assert.ok(problems.length > 0);
  const run = spawnSync("python3", ["-c", reviewScript], {
    input: JSON.stringify(problems),
    encoding: "utf8",
    maxBuffer: 1 << 26,
  });
  assert.equal(run.status, 0, run.stderr.slice(-1500));
}
/** Each choice is distinct and only the key grades as right. */
function oneRightChoice(p: GeneratedProblem) {
  const r = p.public.response;
  assert.ok(r.kind === "choice", p.public.prompt);
  assert.equal(new Set(r.options.map((o) => o.label)).size, r.options.length);
  assert.equal(r.options.length, 4);
  for (const o of r.options) {
    assert.equal(gradeAnswer(p, o.id), o.id === p.answer, o.label);
    if (o.id !== p.answer) assert.ok(p.choiceFeedback?.[o.id], o.label);
  }
}

/* ------------------------------------------------- figures that can exist */

test("similar-triangles-work: the stated angles are the angles of the stated sides", () => {
  for (const p of draws("similar-triangles-work")) {
    const t = p.public.prompt;
    const angles = [...t.matchAll(/\\angle \w=(\d+)\^\\circ/g)].map((m) =>
      Number(m[1]),
    );
    const sides = [...t.matchAll(/\$\w\w=(\d+)\$/g)].map((m) => Number(m[1]));
    assert.equal(angles.length, 2, t);
    assert.equal(sides.length, 4, t);
    const [ab, bc, ca] = sides as [number, number, number];
    const angle = (opposite: number, u: number, v: number) =>
      (Math.acos((u * u + v * v - opposite * opposite) / (2 * u * v)) * 180) /
      Math.PI;
    assert.ok(ab + bc > ca && bc + ca > ab && ca + ab > bc, t);
    const actual = [angle(bc, ab, ca), angle(ca, ab, bc), angle(ab, bc, ca)];
    const stated = [...angles, 180 - angles[0]! - angles[1]!];
    stated.forEach((s, i) => assert.equal(s, Math.round(actual[i]!), t));
    assert.match(t, /nearest degree/);
    assert.ok(gradeAnswer(p, p.answer));
  }
  reviewed(draws("similar-triangles-work", 60));
});

test("similar-solid-scale-chain: every pair of measures belongs to a rectangular prism", () => {
  for (const p of draws("similar-solid-scale-chain")) {
    const t = p.public.prompt;
    const [first, second, known] = ints(t) as [number, number, number];
    const large = /The larger prism has/.test(t);
    const pairIsArea = t.startsWith(
      "Two similar rectangular prisms have surface areas",
    );
    const same = large ? second : first;
    const area = pairIsArea ? same : known;
    const volume = pairIsArea ? known : same;
    // Among boxes of one volume the cube has the least surface area.
    assert.ok(area >= 6 * Math.cbrt(volume) ** 2 - 1e-9, t);
    // And some box has exactly these measures: S = 2(xy+yz+zx), V = xyz.
    const boxes = [];
    for (let x = 1; x ** 3 <= volume; x++)
      for (let y = x; x * y * y <= volume; y++)
        if (volume % (x * y) === 0) {
          const z = volume / (x * y);
          if (2 * (x * y + y * z + z * x) === area) boxes.push([x, y, z]);
        }
    assert.ok(boxes.length > 0, t);
  }
  reviewed(draws("similar-solid-scale-chain", 60));
});

test("similar-solid-volume: no solid has less surface area than a sphere of its volume", () => {
  let seen = 0;
  for (const p of draws("similar-solid-volume")) {
    const t = p.public.prompt;
    const m =
      /smaller solid has surface area (\d+) square centimeters and volume (\d+)/.exec(
        t,
      );
    if (!m) continue;
    seen++;
    const [area, volume] = [Number(m[1]), Number(m[2])];
    assert.ok(area ** 3 >= 36 * Math.PI * volume ** 2, t);
    // The answer is never a number the learner could copy.
    assert.ok(!ints(t).includes(Number(p.answer)), t);
  }
  assert.ok(seen > 150, `${seen}`);
  reviewed(draws("similar-solid-volume", 60));
});

test("similar-triangle-side: a perimeter is more than twice the side it goes with", () => {
  let seen = 0;
  for (const p of draws("similar-triangle-side")) {
    const m =
      /matching sides of length (\d+) and \d+\. The smaller triangle has a perimeter of (\d+)/.exec(
        p.public.prompt,
      );
    if (!m) continue;
    seen++;
    assert.ok(Number(m[2]) > 2 * Number(m[1]), p.public.prompt);
  }
  assert.ok(seen > 40, `${seen}`);
});

/* ------------------------------------------------------ what a type asks */

test("circle-angles: reading an arc is rare and never repeats the printed number", () => {
  const ps = draws("circle-angles", 600);
  const arcs = ps.filter((p) => task(p) === "arc-to-central");
  assert.ok(arcs.length > 0 && arcs.length / ps.length < 0.09);
  for (const p of arcs) assert.match(p.public.prompt, /marked major arc/);
  assert.ok(
    share(ps, (p) =>
      /inscribed angle|\$AB\$ is a diameter|\\angle ADB/.test(p.public.prompt),
    ) > 0.4,
  );
});

test("circle-angles: a right inscribed angle is used to show that its chord is a diameter", () => {
  const ps = draws("circle-angles", 600).filter(
    (p) => task(p) === "right-angle-diameter",
  );
  assert.ok(ps.length > 30, `${ps.length}`);
  for (const p of ps) {
    oneRightChoice(p);
    assert.match(key(p), /is a diameter/);
    assert.doesNotMatch(p.public.prompt, /diameter of/);
    assert.ok(generatedProblemSchema.safeParse(p).success);
  }
  assert.ok(new Set(ps.map((p) => p.public.prompt)).size > 25);
  reviewed(ps);
});

test("circle-equation: some items choose the whole equation from a center and a point", () => {
  const ps = draws("circle-equation", 800).filter(
    (p) => task(p) === "center-point-equation",
  );
  assert.ok(ps.length > 25, `${ps.length}`);
  for (const p of ps) {
    oneRightChoice(p);
    assert.match(key(p), /\^2.*=\d/);
  }
  reviewed(ps);
});

test("dilation-measure: the coordinate-angle item is rare, its legs differ and its key varies", () => {
  const ps = draws("dilation-measure", 900);
  const angles = ps.filter((p) => task(p) === "parameter-coordinate-angles");
  assert.ok(angles.length / ps.length > 0.05);
  assert.ok(angles.length / ps.length < 0.15);
  assert.equal(new Set(angles.map(key)).size, 2);
  for (const p of angles) {
    oneRightChoice(p);
    const [A, B, C] = [
      ...p.public.prompt.matchAll(/\$[ABC]\((-?\d+),(-?\d+)\)\$/g),
    ].map((m) => [Number(m[1]), Number(m[2])] as const);
    const leg = (q: readonly [number, number]) =>
      Math.abs(q[0] - A![0]) + Math.abs(q[1] - A![1]);
    assert.notEqual(leg(B!), leg(C!), p.public.prompt);
  }
  reviewed(angles);
});

test("cone-section-area: many items, and none states the scale or the formula", () => {
  const ps = draws("cone-section-area", 200);
  assert.ok(new Set(ps.map((p) => p.public.prompt)).size > 120);
  for (const p of ps) {
    assert.doesNotMatch(p.public.prompt, /one third|Each length/);
    assert.ok(!ints(p.public.prompt).includes(Number(p.answer)), p.public.id);
    assert.ok(gradeAnswer(p, p.answer));
    assert.ok(!gradeAnswer(p, String(Number(p.answer) + 1)));
  }
  assert.ok(share(ps, (p) => /cross-section/.test(p.public.prompt)) > 0.3);
  reviewed(ps);
});

test("cavalieri-coin-stack sits below its grade", () => {
  assert.equal(
    templates.find((t) => t.id === "cavalieri-coin-stack")!.difficultyOffset,
    -1,
  );
});

test("compass-straightedge-reasoning: finished polygons are rare, named constructions are not", () => {
  const before = draws("compass-straightedge-reasoning", 600, 3);
  const now = draws("compass-straightedge-reasoning", 600);
  const polygon = (p: GeneratedProblem) =>
    task(p) === "identify-finished-polygon";
  assert.ok(share(before, polygon) > 0.4);
  assert.ok(share(now, polygon) < 0.09 && share(now, polygon) > 0);
  for (const name of ["copy-segment", "copy-angle", "parallel-through-point"])
    assert.ok(
      share(now, (p) => task(p) === name) > 0.09,
      `${name} ${share(now, (p) => task(p) === name)}`,
    );
});

test("precise-geometric-definitions: every term of the standard is asked", () => {
  const ps = draws("precise-geometric-definitions", 700);
  for (const term of [
    "an angle",
    "a circle",
    "parallel lines",
    "perpendicular lines",
    "a line segment",
    "a ray",
  ])
    assert.ok(
      share(ps, (p) =>
        p.public.prompt.includes(`precise definition of ${term}?`),
      ) > 0.07,
      term,
    );
  const flawed = new Set(
    ps
      .filter((p) => p.public.prompt.startsWith("Exactly one"))
      .map((p) => key(p)),
  );
  assert.ok([...flawed].some((l) => l.startsWith("Two lines are perpendic")));
  assert.ok([...flawed].some((l) => l.startsWith("A line segment")));
  ps.forEach(oneRightChoice);
  reviewed(ps.slice(0, 200));
});

test("event-set-count: some items read a three-circle Venn diagram", () => {
  const ps = draws("event-set-count", 700).filter(
    (p) => task(p) === "three-sets",
  );
  assert.ok(ps.length / 700 > 0.12, `${ps.length}`);
  for (const p of ps) {
    const f = p.public.figure;
    assert.ok(f?.kind === "scene");
    assert.equal(f.scene.elements.filter((e) => e.type === "circle").length, 3);
    const counts = f.scene.elements.filter((e) => e.id?.startsWith("count-"));
    assert.equal(counts.length, 8);
    assert.ok(layoutScene(f.scene).items.length > 0);
    assert.ok(gradeAnswer(p, p.answer));
    assert.ok(!gradeAnswer(p, String(Number(p.answer) + 1)));
  }
  assert.ok(new Set(ps.map((p) => p.variant!.id)).size >= 1);
  reviewed(ps);
});

test("solid-volume-context: other pyramid bases, and a solid with a solid removed", () => {
  const ps = draws("solid-volume-context", 700);
  for (const [name, pattern] of [
    ["rectangular base", /rectangular base/],
    ["triangular base", /base is a (?:right )?triangle/],
    ["sphere from a cube", /cube/],
    ["cone from a cylinder", /cone-shaped hollow/],
  ] as const) {
    const some = ps.filter((p) => pattern.test(p.public.prompt));
    assert.ok(some.length > 20, `${name} ${some.length}`);
    some.forEach(oneRightChoice);
    reviewed(some);
  }
});

/* ---------------------------------------------------------------- replay */

test("problems saved before these changes replay byte for byte", () => {
  // Captured before the change, 60 seeds per version.
  const digests: Record<string, Record<number, string>> = {
    "similar-triangles-work": { 1: "869acfbf90a93864" },
    "similar-solid-scale-chain": { 1: "60fe757c7bd7a3a0" },
    "similar-solid-volume": { 1: "16dd38febd183d9d" },
    "similar-triangle-side": { 1: "d6225dedc2b81652" },
    "circle-angles": {
      1: "c9c9799f47091012",
      2: "0b358fc64fd83ad0",
      3: "f5627f7b43f5df25",
    },
    "dilation-measure": {
      1: "8ce6319bf3580796",
      2: "7a69f28b3c5b467a",
      3: "6d231205b2207425",
    },
    "cone-section-area": { 1: "1a82776f289b58fd" },
    "compass-straightedge-reasoning": {
      1: "be2824defa46c798",
      2: "03da3a32ee3e7427",
      3: "e645a2cbafbfd447",
    },
    "precise-geometric-definitions": { 1: "1c618eb7f3f80190" },
    "event-set-count": { 1: "7c4f505aa5ed7e8e" },
    "circle-equation": {
      1: "ddcd2c77400f9391",
      2: "d74873c789efb1ee",
      3: "03f4ca442c7fdad8",
      4: "75a68b1c11d84d94",
    },
    "solid-volume-context": { 1: "827dc23b9ffe426d" },
  };
  for (const [id, versions] of Object.entries(digests)) {
    const meta = templates.find((t) => t.id === id)!;
    assert.equal(meta.version, Object.keys(versions).length + 1, id);
    assert.equal(meta.reprintsFrom, 1, id);
    for (const [version, digest] of Object.entries(versions)) {
      const h = createHash("sha256");
      for (let i = 0; i < 60; i++)
        h.update(
          JSON.stringify(generateProblem(id, `replay-${i}`, Number(version))),
        );
      assert.equal(h.digest("hex").slice(0, 16), digest, `${id} v${version}`);
    }
  }
});
