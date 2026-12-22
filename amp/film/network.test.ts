import { describe, expect, it } from "vitest";
import {
  along, apart, buildNetwork, chooseBends, curve, dotRadius, freeSide, linkName, NetworkModel, outside, piece, placeWeights, type NetPart, type Pt,
} from "./network";

const still = () => 0;
const at = (t0: number, dur = 1) => ({ t0, dur, end: t0 + dur });
const part = (p: Partial<NetPart> & Pick<NetPart, "network">): NetPart => ({ id: "g", ...p });
const square = part({ network: { A: [-4, 0], B: [0, 3], C: [0, -3], D: [4, 0] }, links: [["A", "B", 2], ["B", "D", 6], ["A", "C", 6], ["C", "D", 4], ["A", "D", 12]], start: true });

describe("layouts", () => {
  it("puts a ring clockwise from the top, with its hub in the middle, and makes the links it names", () => {
    const n = buildNetwork(part({ network: ["A", "B", "C", "D"], hub: "M", links: ["ring", "hub"], w: 10, h: 10 }));
    const places = Object.fromEntries(n.dots.map((d) => [d.name, d.at.map((v) => Math.round(v * 1e6) / 1e6 + 0)]));
    expect(places).toEqual({ A: [0, 5], B: [5, 0], C: [0, -5], D: [-5, 0], M: [0, 0] });
    expect(n.links.map((l) => l.id)).toEqual(["AB", "BC", "CD", "DA", "MA", "MB", "MC", "MD"]);
  });
  it("sets columns in order from the top, and joins every pair of neighbours", () => {
    const n = buildNetwork(part({ network: [["20", "21", "22"], ["x"]], links: ["all"], w: 10, h: 8 }));
    expect(n.dots.map((d) => d.at)).toEqual([[-5, 4], [-5, 0], [-5, -4], [5, 0]]);
    expect(n.links.map((l) => l.id)).toEqual(["20-x", "21-x", "22-x"]);
  });
  it("names a tree by its path, keeps room for leaves that split later, and centres every parent", () => {
    const n = buildNetwork(part({ network: "tree", branches: [2, 2], more: { "11": 2 }, choices: ["y", "n"] }));
    expect(n.dots.map((d) => d.name)).toEqual(["root", "1", "2", "11", "12", "21", "22", "111", "112"]);
    expect([...n.later].sort()).toEqual(["11-111", "11-112", "111", "112"]);
    expect(n.links.find((l) => l.id === "1-12")!.weight).toBe("n");
    const x = (name: string) => n.dots.find((d) => d.name === name)!.at[0];
    expect(x("11")).toBeCloseTo((x("111") + x("112")) / 2);
    expect(x("root")).toBeCloseTo((x("1") + x("2")) / 2);
    const row = n.dots.filter((d) => d.level === 2).map((d) => d.at[1]);
    expect(new Set(row).size).toBe(1);
  });
  it("lays out a tree from the author's own links, in either direction", () => {
    const n = buildNetwork(part({ network: ["R", "A", "B", "C"], layout: "tree", links: [["R", "A"], ["B", "R"], ["A", "C"]] }));
    expect(Object.fromEntries(n.dots.map((d) => [d.name, d.level]))).toEqual({ R: 0, A: 1, B: 1, C: 2 });
  });
});

describe("what an author is told", () => {
  const says = (p: Partial<NetPart> & Pick<NetPart, "network">, m: RegExp) => expect(() => buildNetwork(part(p))).toThrow(m);
  it("explains a figure that cannot be drawn", () => {
    says({ network: ["A", "B", "C"], links: [["A", "X"]] }, /link names "X", which is not one of its dots \(A, B, C\)/);
    says({ network: ["A", "B", "C"], links: [["A", "B"], ["B", "A"]] }, /two links named "BA".*own name/);
    says({ network: ["A", "B", "C"], links: [["A", "A"]] }, /joins a dot to itself/);
    says({ network: Array.from({ length: 17 }, (_, i) => `${i + 1}`), links: ["all"] }, /136 links are too many to read.*at most 45.*small case/);
    says({ network: "tree", branches: [5, 7] }, /dots are too many to read/);
    says({ network: ["R", "A", "B"], layout: "tree", links: [["R", "A"], ["R", "B"], ["A", "B"]] }, /can be reached twice/);
    says({ network: ["R", "A", "B"], layout: "tree", links: [["R", "A"]] }, /no links lead from the root "R" to B/);
    says({ network: "tree", branches: [2, 2], more: { "1": 2 } }, /already has branches/);
    says({ network: ["A", "B", "C"], hub: "M", links: ["ring"], heads: ["x"] }, /"heads" belongs to a network in columns/);
    says({ network: ["A", "B", "C"], regions: { r: ["A", "B", "Z"] } }, /region "r" names "Z"/);
  });
  it("explains an action that cannot be done", () => {
    const m = new NetworkModel(square), one = part({ network: ["A", "B", "C"], links: [["A", "B"]], arrows: true, start: true });
    expect(() => m.apply({ do: "take", target: "AX" }, at(1))).toThrow(/no such part.*g\.A, g\.B/);
    expect(() => m.apply({ do: "take", target: "A" }, at(1))).toThrow(/only links are taken; colour a dot with tint/);
    expect(() => m.apply({ do: "tint", target: "AB", fill: "gold-fill" }, at(1))).toThrow(/take it with an ink/);
    expect(() => m.apply({ do: "reverse", target: "links" }, at(1))).toThrow(/"arrows": true/);
    expect(() => m.apply({ do: "walk", path: ["B", "C"] }, at(1))).toThrow(/no link joins B and C/);
    expect(() => new NetworkModel(one).apply({ do: "walk", path: ["B", "A"] }, at(1))).toThrow(/points the other way/);
    expect(() => new NetworkModel({ ...square, start: false }).apply({ do: "walk", path: ["A", "B"] }, at(1))).toThrow(/not on screen yet/);
  });
});

describe("decisions last", () => {
  it("a taken link stays taken, a skipped one stays faint, and the last decision holds", () => {
    const m = new NetworkModel(square);
    m.apply({ do: "take", target: "AB" }, at(1));
    m.apply({ do: "skip", target: "AD" }, at(1));
    m.apply({ do: "take", target: "AD", ink: "warm" }, at(5));
    m.apply({ do: "skip", target: "AB" }, at(5));
    expect(m.linkLook("AB", 0.5, still).takes).toEqual([]);
    expect(m.linkLook("AB", 4, still)).toMatchObject({ skip: 0, takes: [{ ink: "accent", u: 1, o: 1 }] });
    expect(m.linkLook("AD", 4, still)).toMatchObject({ skip: 1, takes: [] });
    expect(m.linkLook("AB", 9, still)).toMatchObject({ skip: 1, takes: [] });
    expect(m.linkLook("AD", 9, still)).toMatchObject({ skip: 0, takes: [{ ink: "warm", u: 1 }] });
  });
  it("taking a hidden link draws it, from the end it is named from, and its dots come with it", () => {
    const m = new NetworkModel({ ...square, start: false });
    m.apply({ do: "take", target: "BA" }, at(1));
    const mid = m.linkLook("AB", 1.5, still);
    expect(mid).toMatchObject({ o: 1, back: true });
    expect(mid.drawn).toBeCloseTo(0.5);
    expect(m.dotLook("B", 1.5, still).o).toBe(1);
    expect(m.dotLook("A", 1.5, still).o).toBe(0);
    expect(m.dotLook("A", 2, still).o).toBe(1);
    expect(m.dotLook("C", 2, still).o).toBe(0);
    expect(m.weightLook("AB", 0.5, 1.2, still).o).toBe(0);
    expect(m.weightLook("AB", 0.5, 2, still).o).toBe(1);
  });
  it("what is kept for later ignores a broad show and answers its own", () => {
    const m = new NetworkModel(part({ network: "tree", branches: [2], more: { "1": 2 } }));
    m.apply({ do: "show", target: "" }, at(1));
    m.apply({ do: "draw", target: "from.1" }, at(3));
    expect(m.dotLook("1", 2, still).o).toBe(1);
    expect(m.dotLook("11", 2, still).o).toBe(0);
    expect(m.dotLook("11", 4, still).o).toBe(1);
  });
  it("a hidden link can be drawn again", () => {
    const m = new NetworkModel(square);
    m.apply({ do: "hide", target: "links" }, at(1));
    m.apply({ do: "draw", target: "AB" }, at(3));
    expect(m.linkLook("AB", 2.5, still).o).toBe(0);
    expect(m.linkLook("AB", 3.5, still).drawn).toBeCloseTo(0.5);
  });
  it("a light takes the colour it is given", () => {
    const m = new NetworkModel(square);
    m.apply({ do: "highlight", target: "AB", ink: "blue" }, at(1));
    m.apply({ do: "highlight", target: "AB", ink: "own" }, at(5));
    expect([0, 2, 6].map((t) => m.lightInk("AB", t))).toEqual([undefined, "blue", undefined]);
  });
  it("a tint stays until the next, and none gives the dot its paper back", () => {
    const m = new NetworkModel(square);
    m.apply({ do: "tint", target: "A", fill: "gold-fill" }, at(1));
    m.apply({ do: "tint", target: "dots", fill: "none" }, at(5));
    expect(m.dotLook("A", 4, still).fill).toEqual({ from: "paper", to: "gold-fill", u: 1 });
    expect(m.dotLook("A", 6, still).fill.to).toBe("paper");
  });
  it("reversing moves the head to the other end, and twice brings it back", () => {
    const m = new NetworkModel(part({ network: ["A", "B", "C"], links: [["A", "B"]], arrows: true, start: true }));
    m.apply({ do: "reverse", target: "links" }, at(1));
    m.apply({ do: "reverse", target: "AB" }, at(3));
    expect([0, 1.5, 2, 4].map((t) => m.linkLook("AB", t, still).heads)).toEqual([[0, 1], [0, 0], [1, 0], [0, 1]]);
  });
});

describe("a walk", () => {
  it("travels link by link, goes on from where it stood, and a fresh one clears the trail", () => {
    const m = new NetworkModel(square);
    const first = m.apply({ do: "walk", path: ["A", "B"] }, at(1));
    m.apply({ do: "walk", path: ["B", "D"] }, at(4));
    m.apply({ do: "walk", path: ["A", "C", "D"] }, at(8));
    expect(m.walkAt(1.01 + first, still)).toMatchObject({ markers: [{ dot: "B" }], trails: [{ link: "AB", u: 1 }] });
    expect(m.walkAt(6, still)).toMatchObject({ markers: [{ dot: "D" }], trails: [{ link: "AB", o: 1 }, { link: "BD", o: 1 }] });
    expect(m.walkAt(12, still)).toMatchObject({ markers: [{ dot: "D" }], trails: [{ link: "AC" }, { link: "CD" }] });
  });
  it("hurries when the next leg is said before it has arrived, and says so when there is no time", () => {
    const m = new NetworkModel(square);
    m.apply({ do: "walk", path: ["A", "B"] }, at(1));
    m.apply({ do: "walk", path: ["B", "D"] }, at(1.7));
    expect(m.walkAt(1.7, still).trails[0]).toMatchObject({ link: "AB", u: 1 });
    expect(() => m.apply({ do: "walk", path: ["D", "C"] }, at(1.8))).toThrow(/too soon to follow/);
  });
  it("needs a link's name only between twins", () => {
    const twins = new NetworkModel(part({ network: ["A", "B", "C"], links: [["A", "B"], { id: "hill", link: ["A", "B"] }], start: true }));
    expect(() => twins.apply({ do: "walk", path: ["A", "B"] }, at(1))).toThrow(/2 links join A and B/);
    twins.apply({ do: "walk", path: ["B", "hill", "A"] }, at(1));
    expect(twins.walkAt(9, still).trails).toMatchObject([{ link: "hill", back: true }]);
  });
});

describe("routes", () => {
  const places = (o: Record<string, Pt>) => new Map(Object.entries(o));
  it("bows twins to opposite sides, whichever way they run", () => {
    const at = places({ A: [0, 0], B: [300, 0] });
    const { bends } = chooseBends([{ id: "AB", from: "A", to: "B" }, { id: "BA", from: "B", to: "A" }], at, 30);
    const one = along(curve(at.get("A")!, at.get("B")!, bends.get("AB")), 0.5), two = along(curve(at.get("B")!, at.get("A")!, bends.get("BA")), 0.5);
    expect(one[1] * two[1]).toBeLessThan(0);
    expect(Math.abs(one[1] - two[1])).toBeGreaterThan(80);
  });
  it("bows a link around a dot in its way", () => {
    const at = places({ A: [0, 0], M: [300, 0], B: [600, 0] });
    const { bends, blocked } = chooseBends([{ id: "AB", from: "A", to: "B" }], at, 30);
    expect(apart([300, 0], curve([0, 0], [600, 0], bends.get("AB")))).toBeGreaterThan(40);
    expect(blocked).toEqual([]);
  });
  it("trims to the dots and cuts by length", () => {
    const r = outside(curve([0, 0], [100, 0]), 20);
    expect([r.pts[0], r.pts.at(-1), r.length]).toEqual([[20, 0], [80, 0], 60]);
    expect(piece(r, 0, 0.5).pts.at(-1)).toEqual([50, 0]);
  });
  it("keeps crossing weights apart, and off the dots", () => {
    const dots: Pt[] = [[0, 0], [400, 400], [400, 0], [0, 400]];
    const items = [{ id: "x", route: curve(dots[0]!, dots[1]!), size: { w: 60, h: 50 } }, { id: "y", route: curve(dots[2]!, dots[3]!), size: { w: 60, h: 50 } }];
    const { at, crowded } = placeWeights(items, new Map(items.map((i) => [i.id, i.route])), dots, 40);
    expect(crowded).toEqual([]);
    const [p, q] = items.map((i) => along(i.route, at.get(i.id)!));
    expect(Math.abs(p![0] - q![0]) >= 60 || Math.abs(p![1] - q![1]) >= 50).toBe(true);
  });
  it("finds a dot's free side and one size for every dot", () => {
    expect(freeSide([[1, 0]]).map((v) => Math.round(v))).toEqual([-1, 0]);
    expect(dotRadius([[0, 0], [50, 0], [500, 0]])).toBeCloseTo(17);
    expect([linkName("A", "B"), linkName("20", "27")]).toEqual(["AB", "20-27"]);
  });
});
