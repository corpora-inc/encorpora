import { describe, expect, it } from "vitest";
import { compile } from "./expr";
import { angleTex, arcAngles, constant, curveBox, direction, onCurve, paramCurve, polarGrid, traceCurve, type Pt } from "./param";
import { partSchema } from "./schema";

const near = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 9));

describe("an expression in t", () => {
  it("reads t, theta and constants, and still reads x as before", () => {
    expect(compile("6-4sin(t)", "t")(Math.PI / 2)).toBeCloseTo(2);
    expect(compile("5+3cos(theta)", ["t", "theta"])(0)).toBe(8);
    expect(compile("2x+1")(3)).toBe(7);
    expect(compile("sin 2x")(3)).toBeCloseTo(3 * Math.sin(2));
    expect(constant("2pi", "to")).toBeCloseTo(2 * Math.PI);
    expect(constant(4, "to")).toBe(4);
  });
  it("says what to write instead", () => {
    expect(() => compile("3cos(x)", "t")).toThrow(/Unknown name "x".*It may use t, pi/);
    expect(() => compile("tcos(t)", "t")).toThrow(/t\*sin\(t\)/);
    expect(() => compile("sin 2t", "t")).toThrow(/parentheses/);
    expect(() => compile("sin^2(t)", "t")).toThrow(/\(sin\(t\)\)\^2/);
    expect(() => constant("2t", "glide P: t")).toThrow(/^glide P: t: .*"2pi"/);
  });
});

describe("paramCurve", () => {
  it("is the circle its equations say", () => {
    const c = paramCurve("c", { x: "3cos(t)-1", y: "3sin(t)+2" }, 0, "2pi");
    for (let t = 0; t < 6.3; t += 0.3) { const [x, y] = c.at(t); expect((x + 1) ** 2 + (y - 2) ** 2).toBeCloseTo(9); }
  });
  it("puts a negative r behind the pole", () => {
    const c = paramCurve("c", { r: "3sin(2t)" });
    expect([c.from, c.to]).toEqual([0, 2 * Math.PI]);
    expect(c.r!((3 * Math.PI) / 4)).toBeCloseTo(-3);
    near(c.at((3 * Math.PI) / 4), [3 * Math.SQRT1_2, -3 * Math.SQRT1_2]);
  });
  it("asks for the range of a path, and keeps points on the curve", () => {
    expect(() => paramCurve("c", { x: "t", y: "t^2" })).toThrow(/plot c.*"from" and "to"/);
    expect(() => paramCurve("c", { x: "t", y: "t^2" }, 1, 1)).toThrow(/same t/);
    const c = paramCurve("c", { r: "2" });
    expect(onCurve(c, 6.2832, "P")).toBe(2 * Math.PI);
    expect(() => onCurve(c, 7, "Point P")).toThrow(/Point P: t = 7 is off the curve/);
  });
  it("knows its own box", () => {
    const [a, b] = curveBox(paramCurve("c", { r: "6-4sin(t)" }))!;
    expect(a[1]).toBeCloseTo(-10); expect(b[1]).toBeCloseTo(2.25, 3);
    expect(curveBox(paramCurve("c", { x: "ln(t)", y: "t" }, -2, -1))).toBeNull();
  });
});

describe("traceCurve", () => {
  const view = [-10, -10, 10, 10];
  it("never moves what is already drawn, and ends on the tracing point", () => {
    const c = paramCurve("c", { r: "3sin(2t)" });
    const half = traceCurve(c, view, 2.001)[0]!, more = traceCurve(c, view, 4)[0]!;
    half.slice(0, -1).forEach((p, i) => near(p, more[i]!));
    near(half[half.length - 1]!, c.at(2.001));
    expect(traceCurve(c, view, 0)).toEqual([]);
  });
  it("runs backward when to is less than from", () => {
    const c = paramCurve("c", { x: "t", y: "0" }, 4, 0), run = traceCurve(c, view, 1)[0]!;
    near(run[0]!, [4, 0]); near(run[run.length - 1]!, [1, 0]);
  });
  it("keeps a hyperbola's branches apart, each drawn past the view's edge", () => {
    const runs = traceCurve(paramCurve("h", { x: "4/cos(t)", y: "3tan(t)" }, 0, "2pi"), view);
    expect(runs).toHaveLength(3);
    for (const run of runs) for (let i = 1; i < run.length; i++) {
      expect(Math.sign(run[i]![0])).toBe(Math.sign(run[i - 1]![0]));
      expect(Math.hypot(run[i]![0] - run[i - 1]![0], run[i]![1] - run[i - 1]![1])).toBeLessThan(8);
    }
    const past = (p: Pt) => Math.abs(p[0]) > 10 || Math.abs(p[1]) > 10;
    expect(past(runs[0]![runs[0]!.length - 1]!) && past(runs[1]![0]!)).toBe(true);
  });
  it("starts where the curve first has a value", () => {
    const run = traceCurve(paramCurve("s", { x: "t", y: "sqrt(t)" }, -3, 9), view)[0]!;
    expect(run[0]![0]).toBeGreaterThanOrEqual(0); expect(run[0]![0]).toBeLessThan(1e-6);
  });
});

describe("polarGrid", () => {
  it("puts every number on a circle and every angle on a ray", () => {
    const g = polarGrid("ax", { r: 10, step: 2 });
    expect(g.circles).toEqual([2, 4, 6, 8, 10]);
    expect(g.numbers).toEqual([4, 8]);
    expect(g.named).toHaveLength(12);
    expect(polarGrid("ax", { r: 3, rays: 15 }).named).toHaveLength(12);
  });
  it("refuses a grid that cannot be drawn, in words", () => {
    expect(() => polarGrid("ax", { r: 5, step: 2 })).toThrow(/whole number of steps/);
    expect(() => polarGrid("ax", { r: 40 })).toThrow(/larger "step"/);
    expect(() => polarGrid("ax", { r: 4, rays: 50 })).toThrow(/divide 360/);
    expect(() => polarGrid("ax", { r: 4, step: 2, every: 3 })).toThrow(/multiple of "step"/);
  });
  it("names angles as fractions of pi or degrees", () => {
    expect([0, 30, 90, 180, 330, 22.5].map((a) => angleTex(a, "rad"))).toEqual(["0", "\\frac{\\pi}{6}", "\\frac{\\pi}{2}", "\\pi", "\\frac{11\\pi}{6}", "\\frac{\\pi}{8}"]);
    expect(angleTex(330, "deg")).toBe("330^\\circ");
  });
});

describe("part of a circle", () => {
  it("runs counterclockwise and ends exactly on its last angle", () => {
    const a = arcAngles(30, 50);
    expect([a[0], a[a.length - 1]]).toEqual([30, 80]);
    expect(arcAngles(30, 50, 0.5).pop()).toBe(55);
    expect(arcAngles(30, 0)).toEqual([]);
    expect(arcAngles(0, 720).pop()).toBe(360);
  });
  it("reads a direction from 0 up to 360", () => {
    expect(direction([1, 1], [1, 0])).toBe(270);
    expect(direction([0, 0], [-1, 0])).toBe(180);
  });
});

it("the schema takes the new forms beside the old ones", () => {
  for (const p of [
    { id: "f", plot: "x^2" }, { id: "c", plot: { x: "t", y: "t^2" }, from: -2, to: 2, upto: "P" }, { id: "c", plot: { r: "4" }, to: "pi" },
    { id: "k", circle: "O", r: 2 }, { id: "k", circle: "O", through: "P" }, { id: "k", circle: "O", r: 2, arc: [0, "P"] },
    { id: "ax", axes: true }, { id: "ax", axes: "polar", r: 4, angles: "deg" },
  ]) expect(partSchema.safeParse(p).success, JSON.stringify(p)).toBe(true);
  expect(partSchema.safeParse({ id: "c", plot: { x: "t" } }).success).toBe(false);
  expect(partSchema.safeParse({ id: "ax", axes: "polar" }).success).toBe(false);
});
