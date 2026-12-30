import { describe, expect, it } from "vitest";
import { project } from "../src/math/scene/components/solid";
import { area, seen, sectionArea, slab, SolidModel, SolidShape, type Cut, type P3, type SolidSpec } from "./solid";

const level = (h: number): Cut => ({ h, deg: 90, off: 0 });
const model = (s: Omit<SolidSpec, "id">) => new SolidModel({ id: "k", ...s });
const shape = (s: Omit<SolidSpec, "id">) => new SolidShape({ id: "k", ...s });
const cone39 = { solid: "double-cone", alpha: 39, h: 6 } as const;
const ends = (s: SolidShape, c: Cut) => s.section(c).loops.map((l) => l.chord.filter(Boolean).length);

describe("true dimensions", () => {
  it("is drawn with the app's projection", () => {
    const q: P3 = [1, 2, 3];
    expect(seen(shape({ solid: "cone", r: 1, h: 2 }), q)).toEqual(project(...q));
    expect(seen(shape({ solid: "cone", r: 1, h: 2, side: true }), q)).toEqual([1, 3]);
  });
  it("finds its base from an area or an angle", () => {
    expect(shape({ solid: "pyramid", area: 54, h: 6 }).w).toBeCloseTo(Math.sqrt(54));
    expect(Math.PI * shape({ solid: "cone", area: 54, h: 6 }).r ** 2).toBeCloseTo(54);
    expect(shape(cone39).r).toBeCloseTo(6 * Math.tan((39 * Math.PI) / 180));
  });
  it("keeps the edge lengths of a box and of a regular base", () => {
    const box = shape({ solid: "prism", w: 8, d: 4, h: 5 }).outline, hex = shape({ solid: "prism", sides: 6, w: 3, h: 2 }).outline;
    const len = (o: number[][], i: number) => Math.hypot(o[i]![0]! - o[(i + 1) % o.length]![0]!, o[i]![1]! - o[(i + 1) % o.length]![1]!);
    expect([len(box, 0), len(box, 1)].map((x) => Math.round(x * 1e9) / 1e9)).toEqual([8, 4]);
    for (let i = 0; i < 6; i++) expect(len(hex, i)).toBeCloseTo(3);
  });
  it("says which measures a solid takes", () => {
    expect(() => shape({ solid: "sphere", r: 3, h: 2 })).toThrow('a sphere has no "h"');
    expect(() => shape({ solid: "cone", h: 2 })).toThrow('exactly one of "r"');
    expect(() => shape({ solid: "cylinder", r: 2 })).toThrow('height "h"');
    expect(() => shape({ solid: "cone", r: 2, h: 3, dims: { alpha: "a" } })).toThrow('"side": true');
  });
});

describe("slices", () => {
  it("cuts a pyramid and a cone of one base and height in equal areas", () => {
    for (const s of [shape({ solid: "pyramid", area: 54, h: 6 }), shape({ solid: "cone", area: 54, h: 6 })]) {
      expect(sectionArea(s, level(2))).toBeCloseTo(24);
      expect(area(s.section(level(2)).loops[0]!.pts)).toBeCloseTo(24, 0);
    }
  });
  it("cuts a hemisphere and a bored cylinder in equal areas", () => {
    const ball = shape({ solid: "hemisphere", r: 17 }), ring = shape({ solid: "cylinder", r: 17, h: 17, bore: "cone" });
    for (const h of [3, 8, 15]) expect(sectionArea(ball, level(h))).toBeCloseTo(sectionArea(ring, level(h)));
    expect(sectionArea(ball, level(8)) / Math.PI).toBeCloseTo(225);
  });
  it("names the curve, and draws it closed, open or in two", () => {
    const s = shape(cone39), at = (deg: number): Cut => ({ h: 1, deg, off: 0 });
    expect([90, 45, 39, 17].map((d) => s.curve(at(d)))).toEqual(["circle", "ellipse", "parabola", "hyperbola"]);
    expect([90, 45, 39, 17].map((d) => ends(s, at(d)))).toEqual([[0], [0], [1], [1, 1]]);
  });
  it("puts every point of a slanted cut on the plane and on the cone", () => {
    const s = shape(cone39), c: Cut = { h: 1, deg: 45, off: 0 };
    for (const p of s.section(c).loops[0]!.pts) {
      const q = s.onPlane(c, p);
      expect(s.above(c, q)).toBeCloseTo(0);
      expect(Math.hypot(q[0], q[1])).toBeCloseTo((Math.abs(q[2]) * s.r) / 6);
    }
  });
  it("cuts a box on a slant in a rectangle as long as the slope makes it", () => {
    const s = shape({ solid: "prism", w: 5, d: 3, h: 9 });
    expect(sectionArea(s, { h: 4.5, deg: 50, off: 0 })).toBeCloseTo((5 / Math.sin((50 * Math.PI) / 180)) * 3);
  });
  it("asks for a taller cone when an ellipse would run off its end", () => {
    const m = model(cone39);
    m.apply({ do: "slice", h: 4, deg: 45 }, { t0: 1, dur: 1 });
    expect(m.problems()[0]).toContain("the ellipse is not whole");
    expect(() => m.apply({ do: "slice", h: 9 }, { t0: 3, dur: 1 })).toThrow("misses it");
  });
  it("reads live numbers as the plane moves", () => {
    const m = model({ solid: "pyramid", area: 54, h: 6 });
    m.apply({ do: "slice", h: 2 }, { t0: 1, dur: 1 });
    m.apply({ do: "slice", h: 4 }, { t0: 3, dur: 1 });
    const read = (t: number) => m.read("@A, @t", t, (v) => String(Math.round(v * 100) / 100));
    expect([read(0), read(2), read(4)]).toEqual(["?, ?", "24, 4", "6, 2"]);
  });
});

describe("lean, layers and filling", () => {
  it("leans the top and keeps the foot, the heights and each slice", () => {
    const m = model({ solid: "cylinder", r: 2, h: 6 });
    m.apply({ do: "partition", into: 20 }, { t0: 0, dur: 1 });
    m.apply({ do: "lean", by: 4 }, { t0: 2, dur: 1 });
    const st = m.at(5);
    expect([m.shift(st, 0)(0), m.shift(st, 0)(0.3), m.shift(st, 19)(6)]).toEqual([0, 0, 4]);
  });
  it("slants a solid body evenly", () => {
    const m = model({ solid: "prism", w: 2, h: 6 });
    m.apply({ do: "lean", by: 3 }, { t0: 0, dur: 1 });
    expect(m.shift(m.at(2), 0)(2)).toBeCloseTo(1);
    expect(() => m.apply({ do: "slice", h: 2, deg: 45 }, { t0: 3, dur: 1 })).toThrow("level only");
  });
  it("fills by volume: an eighth of a cup stands half way up", () => {
    const m = model({ solid: "cone", tip: "down", r: 3, h: 6 });
    m.apply({ do: "fill", share: 1 / 8 }, { t0: 0, dur: 1 });
    expect(m.at(2).level).toBeCloseTo(3);
    for (const s of [shape({ solid: "sphere", r: 2 }), shape({ solid: "hemisphere", r: 2 }), shape({ solid: "pyramid", w: 2, h: 3 })])
      for (const v of [0.1, 0.5, 0.9]) expect(s.shareBelow(s.heightOf(v))).toBeCloseTo(v);
  });
  it("never jumps when a new move begins inside another", () => {
    const m = model({ solid: "cone", r: 3, h: 6, slice: { h: 1 } });
    m.apply({ do: "slice", h: 5 }, { t0: 1, dur: 2 });
    m.apply({ do: "slice", h: 2 }, { t0: 2, dur: 1 });
    expect(m.at(2 + 1e-6).cut!.h).toBeCloseTo(m.at(2 - 1e-6).cut!.h, 3);
  });
});

describe("what is in front", () => {
  it("shows three faces of a box and dashes the three edges behind", () => {
    const s = shape({ solid: "prism", w: 8, d: 4, h: 5 }), q = slab(s, s.pieces[0]!, 0, 5, () => 0);
    expect(q.faces.length).toBe(3);
    // one upright, and the two back edges of the base in one run
    expect(q.back.length).toBe(2);
  });
  it("splits a solid at a plane into two halves that keep its silhouette", () => {
    const s = shape({ solid: "cone", r: 3, h: 6 }), cut: Cut = { h: 2, deg: 50, off: 0 }, p = s.pieces[0]!;
    const top = (x: { outline: [number, number][] }) => Math.max(...x.outline.map((v) => v[1]));
    const whole = slab(s, p, 0, 6, () => 0), up = slab(s, p, 0, 6, () => 0, { cut, side: 1 }), low = slab(s, p, 0, 6, () => 0, { cut, side: -1 });
    expect(Math.max(top(up), top(low))).toBeCloseTo(top(whole));
    expect(area(up.outline)).toBeLessThan(area(whole.outline));
    expect(area(up.outline) + area(low.outline)).toBeGreaterThan(area(whole.outline));
  });
});

it("names what it holds when a name is wrong", () => {
  const m = model({ solid: "cone", r: 3, h: 6, dims: { h: "6" } });
  expect(() => m.check("show", "r")).toThrow("k.h");
  expect(() => m.check("show", "h")).not.toThrow();
  expect(() => model({ solid: "cone", r: 3, h: 6, later: ["w"] })).toThrow('"later" names "w"');
});
