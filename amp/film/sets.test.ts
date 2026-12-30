import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { vennRegion } from "../src/math/scene/components/venn";
import { actionSchema, scriptSchema } from "./schema";
import { circlesAt, clear, countSpot, layoutSets, lensArea, lensGap, memberAt, POOL, regionAt, regionLoops, SetsModel, type Circle, type P, type SetsMeasure, type SetsSpec } from "./sets";
import { thingsProblems } from "./things";

const area = (loop: P[]) => loop.reduce((s, p, i) => { const q = loop[(i + 1) % loop.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/** Even-odd area of loops that do not cross: outermost loops less what lies in them. */
const filled = (loops: P[][]) => { const a = loops.map((l) => Math.abs(area(l))).sort((x, y) => y - x); return a.length > 1 ? a[0]! - a.slice(1).reduce((s, x) => s + x, 0) : a[0] ?? 0; };
const box = { x: 0, y: 0, w: 10, h: 7 };
const ask: SetsMeasure = { member: (t) => ({ w: 1.6 * t, h: 1.3 * t }), names: [{ w: 40, h: 58 }, { w: 40, h: 58 }], tally: 100 };
const numbers = (spec: Partial<SetsSpec> = {}) => new SetsModel({ id: "v", sets: ["A", "B"], members: { from: 7, to: 15 }, ...spec });
const sized = (spec: Partial<SetsSpec> = {}) => new SetsModel({ id: "v", sets: ["A", "B"], sizes: { A: 47, B: 48 }, total: 71, ...spec });

describe("regions", () => {
  it("are the app's own Venn regions when the circles stand where the app puts them", () => {
    const app: Circle[] = [{ x: 3.7, y: 3.05, r: 2.35 }, { x: 6.3, y: 3.05, r: 2.35 }];
    for (const [name, region] of [["a", 1], ["ab", 3], ["b", 2]] as const) {
      const loops = regionLoops(app, region, box);
      expect(loops).toHaveLength(1);
      expect(Math.abs(area(loops[0]!)), name).toBeCloseTo(Math.abs(area(vennRegion(name) as P[])), 1);
    }
  });
  it("fill the box exactly, however the circles stand", () => {
    const stands: Record<string, Circle[]> = {
      overlap: [{ x: 3.7, y: 3, r: 2 }, { x: 6, y: 3, r: 2.4 }],
      apart: [{ x: 2.4, y: 3, r: 2 }, { x: 7, y: 3, r: 2.4 }],
      three: [{ x: 4, y: 2.6, r: 1.7 }, { x: 6, y: 2.6, r: 1.7 }, { x: 5, y: 4.3, r: 1.7 }],
    };
    for (const [name, circles] of Object.entries(stands)) {
      let sum = 0;
      for (let r = 1; r < 2 ** circles.length; r++) sum += filled(regionLoops(circles, r, box));
      const loops = regionLoops(circles, 0, box);
      expect(sum + 70 - loops.slice(0, -1).reduce((s, l) => s + Math.abs(area(l)), 0), name).toBeCloseTo(70, 0);
    }
    const inside: Circle[] = [{ x: 4, y: 3, r: 1 }, { x: 5, y: 3, r: 2.5 }];
    expect(regionLoops(inside, 1, box)).toEqual([]);
    expect(filled(regionLoops(inside, 2, box))).toBeCloseTo(Math.PI * (6.25 - 1), 1);
  });
  it("overlap by the area asked for", () => {
    for (const share of [0.5, 3, 9]) expect(lensArea(2, 2.5, lensGap(2, 2.5, share))).toBeCloseTo(share, 6);
  });
});

describe("the plan", () => {
  it("adds a set to those a member is in, and counts it where it lands", () => {
    const m = numbers();
    expect(m.send(["v.8", "v.9"], "v.A", 1, 1)).toBeCloseTo(1.35);
    m.send(["v.8"], "v.B", 5, 1);
    expect([m.countAt(1, 4), m.countAt(3, 4)]).toEqual([2, 0]);
    expect([m.countAt(1, 5.4), m.countAt(3, 5.4)]).toEqual([2, 0]);
    expect([m.countAt(1, 5.6), m.countAt(3, 5.6)]).toEqual([1, 1]);
    m.send(["v.8"], "v.neither", 8, 1);
    expect(m.countAt(0, 10)).toBe(1);
  });
  it("reads the lists a problem gives", () => {
    const m = numbers({ holds: { A: ["8", "9"], B: ["9", "10"], neither: ["7"] } });
    expect(["8", "9", "10", "7", "11"].map((n) => m.first.get(n)!.region)).toEqual([1, 3, 2, 0, POOL]);
  });
  it("names regions", () => {
    const m = numbers(), three = numbers({ sets: ["A", "B", "C"] });
    expect(m.regionsOf("A")).toEqual([1, 3]);
    expect(m.regionsOf("union")).toEqual([1, 3, 2]);
    expect(m.regionsOf("not.A")).toEqual([2, 0]);
    expect(three.regionsOf("only.A.B")).toEqual([3]);
    expect(three.regionsOf("not.A.B")).toEqual([4, 0]);
    expect(three.regions().map((r) => three.regionName(r))).toContain("only.A.C");
  });
  it("keeps every total while the circles slide", () => {
    const m = sized({ both: 47 });
    m.move("v", { both: 24 }, 1, 2);
    for (let t = 0; t < 4; t += 0.13) {
      const [a, both, b, none] = m.regions().map((r) => m.countAt(r, t)) as [number, number, number, number];
      expect(a + both).toBe(47);
      expect(b + both).toBe(48);
      expect(a + both + b + none).toBe(71);
      expect(Math.min(a, both, b, none)).toBeGreaterThanOrEqual(0);
    }
    expect(m.countAt(0, 9)).toBe(0);
  });
  it("names what an author can fix", () => {
    expect(() => sized().move("v", { both: 23 }, 0, 1)).toThrow(/at least 24 and at most 47/);
    expect(() => sized().move("v.A", { to: "apart" }, 0, 1)).toThrow(/number in both/);
    expect(() => numbers().send(["v.8"], "v.union", 0, 1)).toThrow(/name one region/);
    expect(() => numbers().send(["v.99"], "v.A", 0, 1)).toThrow(/no such member/);
    expect(() => numbers().check("v.C", "highlight")).toThrow(/Regions are A, B, union/);
    expect(() => numbers({ holds: { A: ["8"], B: ["8"] }, shape: "apart" })).toThrow(/belongs in both.*apart/);
    expect(() => numbers({ holds: { A: ["8"] } }).move("v.A", { to: "inside" }, 0, 1)).toThrow(/belongs in only\.A.*A is inside B/);
    expect(() => numbers({ members: ["both"] })).toThrow(/Rename/);
    expect(() => numbers({ sizes: { A: 1, B: 1 } })).toThrow(/not both/);
  });
});

describe("the layout", () => {
  it("seats every member inside its region, clear of the circles and of each other", () => {
    const m = numbers({ holds: { A: ["8", "9", "11", "12"], B: ["8", "9", "10", "11"], neither: ["7", "13", "14", "15"] } });
    const l = layoutSets(m, ask, 840, 700), circles = circlesAt(m, l, 0);
    expect(l.crowded).toBeUndefined();
    const at = m.members.map((n) => ({ n, p: memberAt(m, l, n, 0).at }));
    for (const { n, p } of at) {
      expect(regionAt(circles, p), n).toBe(m.first.get(n)!.region);
      expect(clear(circles, m.first.get(n)!.region, l.box, l.names, p, l.chip.w, l.chip.h), n).toBe(true);
      for (const o of at) if (o.n !== n) expect(Math.abs(o.p[0] - p[0]) >= l.chip.w - 0.5 || Math.abs(o.p[1] - p[1]) >= l.chip.h - 0.5, `${n} and ${o.n}`).toBe(true);
    }
  });
  it("draws circles and their overlap to one scale", () => {
    const m = sized({ both: 40 }), l = layoutSets(m, ask, 840, 700), [a, b] = circlesAt(m, l, 0) as [Circle, Circle];
    expect((a.r / b.r) ** 2).toBeCloseTo(47 / 48, 6);
    expect(lensArea(a.r, b.r, b.x - a.x) / (Math.PI * a.r ** 2)).toBeCloseTo(40 / 47, 4);
    expect(a.x - a.r).toBeGreaterThan(0);
    expect(b.x + b.r).toBeLessThan(840);
  });
  it("writes no number in a region that is not there", () => {
    expect(countSpot([{ x: 2, y: 3, r: 1 }, { x: 5, y: 3, r: 1 }], 3, box)).toBeUndefined();
    expect(countSpot([{ x: 5, y: 3, r: 1 }, { x: 5.2, y: 3, r: 2 }], 1, box)).toBeUndefined();
  });
  it("says which region is too full", () => {
    const all = Array.from({ length: 30 }, (_, i) => String(i));
    expect(layoutSets(numbers({ members: all, holds: { A: all, B: all } }), ask, 840, 500).crowded).toBe(3);
  });
});

describe("the screenplay", () => {
  it("reads the fixtures, and leaves sets out of the checks on things", () => {
    for (const id of ["fd-set-members", "fd-venn-bound"]) {
      const raw = JSON.parse(readFileSync(new URL(`./fixtures/sets/${id}--sets.json`, import.meta.url), "utf8"));
      expect(scriptSchema.safeParse(raw).success, id).toBe(true);
      expect(thingsProblems(raw), id).toEqual([]);
    }
  });
  it("moves points or a circle, not both", () => {
    const ok = (a: object) => actionSchema.safeParse({ do: "move", ...a }).success;
    expect([ok({ points: { P: [0, 1] } }), ok({ target: "v.A", to: "inside" }), ok({ target: "v", both: 3 })]).toEqual([true, true, true]);
    expect([ok({}), ok({ target: "v.A" }), ok({ points: { P: [0, 1] }, target: "v.A", to: "apart" }), ok({ target: "v", to: "apart", both: 3 })]).toEqual([false, false, false, false]);
  });
});
