import { describe, expect, test } from "vitest";
import { cardPose, Matrices, readEquation, readTerms, texWidth, times, tokenPlace, tokenTex, writeTerms, type MatrixInput } from "./matrix";
import type { Box } from "./table";

const A: MatrixInput = { id: "A", matrix: [["1", "-3"], ["1", "-2"]] }, B: MatrixInput = { id: "B", matrix: [["1", "-2"], ["-3", "2"]] };
const texts = (m: Matrices, id: string, t = 99) => { const x = m.mats.get(id)!; return m.places(id, "entries").map((p) => tokenTex(m.at(x, p, t), t)); };
const inside = (a: Box, b: Box) => a.x >= b.x - 1e-9 && a.y >= b.y - 1e-9 && a.x + a.w <= b.x + b.w + 1e-9 && a.y + a.h <= b.y + b.h + 1e-9;
const apart = (a: Box, b: Box) => a.x + a.w <= b.x + 1e-9 || b.x + b.w <= a.x + 1e-9 || a.y + a.h <= b.y + 1e-9 || b.y + b.h <= a.y + 1e-9;

describe("arithmetic", () => {
  test("numbers, fractions and letters go in and come back out", () => {
    for (const s of ["-8", "0", "0.5", "\\frac{1}{4}", "-\\frac{3}{2}", "x", "-3y", "2k+10", "4x-8y"]) expect(writeTerms(readTerms(s)!, s.includes(".")), s).toBe(s);
    expect(writeTerms(readTerms("\\cw{-4}x+\\cb{1}y")!)).toBe("-4x+y");
    for (const s of ["", "?", "\\cos x", "3+", "2(x)"]) expect(readTerms(s), s).toBeUndefined();
    expect(writeTerms(times(readTerms("0")!, readTerms("x")!))).toBe("0");
    expect(writeTerms(times(readTerms("0.5")!, readTerms("0.3")!), true)).toBe("0.15");
  });
  test("an equation gives a row and a constant", () => {
    const { row, constant } = readEquation("9x-3y=-6", ["x", "y"]);
    expect(row.map((r) => writeTerms(r))).toEqual(["9", "-3"]);
    expect(writeTerms(constant)).toBe("-6");
    expect(readEquation("4x=18", ["x", "y"]).row.map((r) => writeTerms(r))).toEqual(["4", "0"]);
    expect(() => readEquation("8x-2=3y", ["x", "y"])).toThrow(/unknowns on the left/);
    expect(() => readEquation("4z=1", ["x", "y"])).toThrow(/not one of the unknowns/);
  });
});

describe("work", () => {
  test("a product is computed, and every product and sum with it", () => {
    const m = new Matrices([B, A, { id: "BA", matrix: { of: ["B", "A"] } }]);
    expect(texts(m, "BA")).toEqual(["-1", "1", "-1", "5"]);
    const long = m.multiply({ target: ["B.row.2", "A.col.2"], into: "BA.2.2" }, 1, 1.3);
    const w = m.works[0]!;
    expect(w.products.map((p) => p.tex)).toEqual(["9", "-4"]);
    expect([w.total!.tex, w.land!.tex]).toEqual(["5", "5"]);
    expect(w.land!.t0 + w.land!.dur).toBeLessThanOrEqual(1 + long);
  });
  test("words set the moments; without them the parts follow each other", () => {
    const m = new Matrices([B, A]);
    m.multiply({ target: ["B.row.1", "A.col.1"] }, 1, 1.3, { p0: 1.8, p1: 3, total: 4 });
    expect(m.works[0]!.products.map((p) => p.at)).toEqual([1.8, 3]);
    expect(m.works[0]!.total!.at).toBe(4);
    expect(1 + m.works[0]!.travel).toBeLessThan(1.8);
  });
  test("a row used again stays standing, and the next multiply clears the last", () => {
    const m = new Matrices([B, A]);
    m.multiply({ target: ["B.row.1", "A.col.1"] }, 1, 1);
    m.multiply({ target: ["B.row.1", "A.col.2"] }, 6, 1);
    expect(m.works[1]!.cards.map((c) => c.stays)).toEqual([true, false]);
    expect(m.works[0]!.end).toBe(6);
  });
  test("letters multiply into the left side of an equation; a determinant subtracts", () => {
    const m = new Matrices([{ id: "A", matrix: [["-1", "-3"], ["0", "5"]] }, { id: "X", matrix: [["x"], ["y"]] }, { id: "K", matrix: [["k", "-5"], ["2", "2"]] }]);
    m.multiply({ target: ["A.row.1", "X.col.1"] }, 1, 1);
    m.multiply({ target: ["A.row.2", "X.col.1"] }, 9, 1);
    m.multiply({ target: ["K.main", "K.off"] }, 20, 1);
    expect(m.works.map((w) => w.total!.tex)).toEqual(["-x-3y", "5y", "2k+10"]);
  });
  test("a longer row leaves an entry with no partner", () => {
    const m = new Matrices([{ id: "A", matrix: [["1", "2", "3"]] }, { id: "B", matrix: [["1"], ["2"]] }]);
    m.multiply({ target: ["A.row.1", "B.col.1"] }, 1, 1);
    expect(m.works[0]!.alone).toEqual([{ role: "right", row: 2 }]);
    expect(m.works[0]!.products).toEqual([]);
    expect(() => m.multiply({ target: ["A.row.1", "B.col.1"], into: "A.1.1" }, 9, 1)).toThrow(/no partner/);
  });
  test("the inverse of a 2 by 2: swap, negate, divide", () => {
    const m = new Matrices([{ id: "A", matrix: [["2", "-2"], ["1", "1"]] }]);
    m.swap(["A.main"], 1, 1); m.negate(["A.off"], 3, 1); m.divide(["A"], "4", 5, 1);
    expect(texts(m, "A")).toEqual(["\\frac{1}{4}", "\\frac{1}{2}", "-\\frac{1}{4}", "\\frac{1}{2}"]);
    expect(tokenPlace(m.mats.get("A")!.tokens[0]!, 9)).toEqual([2, 2]);
    m.layout();
    const [a, , , d] = m.mats.get("A")!.tokens, p = m.tokenAt("A", a!, 1.5), q = m.tokenAt("A", d!, 1.5);
    expect(Math.hypot(p[0] - q[0], p[1] - q[1]), "they pass, never meet").toBeGreaterThan(0.4);
  });
  test("mistakes are named", () => {
    const m = () => new Matrices([B, A, { id: "P", matrix: [["7", "1"], ["-1", "5"]] }]);
    expect(() => m().multiply({ target: ["B.row.1", "A.col.1"], into: "P.1.1" }, 1, 1)).toThrow(/add up to -1, but that entry says 7/);
    expect(() => m().multiply({ target: ["B.col.1", "A.row.1"] }, 1, 1)).toThrow(/a row and then a column/);
    expect(() => m().places("A", "row.3")).toThrow(/A has 2 rows and 2 columns/);
    expect(() => m().divide(["A"], "0", 1, 1)).toThrow(/other than 0/);
    expect(() => new Matrices([A, { id: "V", matrix: [["1", "2"], ["3"]] }])).toThrow(/every row needs 2/);
    expect(() => new Matrices([{ id: "R", matrix: [["1", "2", "3"]] }, A, { id: "P", matrix: { of: ["R", "A"] } }])).toThrow(/3 columns and A has 2 rows/);
    expect(() => new Matrices([B, A, { id: "BA", matrix: { of: ["B", "A"] } }]).multiply({ target: ["B.row.1", "A.col.1"], into: "BA.2.1" }, 1, 1)).toThrow(/lands in BA\.1\.1/);
  });
});

describe("layout", () => {
  const names = { rows: ["Eastside", "Westside"], cols: ["bags", "boxes"] };
  test.each([[false], [true]])("nothing overlaps or leaves the block (cross %s)", (cross) => {
    const m = new Matrices([{ ...B, name: "B", ...names }, { ...A, name: "A" }, { id: "BA", matrix: { of: ["B", "A"] }, cross }]);
    m.multiply({ target: ["B.row.1", "A.col.1"], into: "BA.1.1" }, 1, 1);
    m.layout();
    const bench = (["left", "times", "right", "equals", "product"] as const).flatMap((c) => [0, 1].map((r) => m.benchBox(c, r)));
    const all = [m.region("A"), m.region("B"), m.region("BA"), ...bench, m.benchBox("product", 2, true)];
    for (const [i, a] of all.entries()) {
      expect(inside(a, m.box), `box ${i}`).toBe(true);
      for (const b of all.slice(i + 1)) expect(apart(a, b)).toBe(true);
    }
    if (!cross) return;
    // the product's rows are B's rows, and its columns A's
    expect(m.cell("BA", [2, 1]).y).toBeCloseTo(m.cell("B", [2, 1]).y);
    expect(m.cell("BA", [1, 2]).x).toBeCloseTo(m.cell("A", [1, 2]).x);
  });
  test("every width is known from the start: later text never widens a column", () => {
    const wide = (tex: string) => { const m = new Matrices([{ id: "A", matrix: [["1"]] }]); if (tex) m.divide(["A"], tex, 5, 1); m.layout(); return m.cell("A", [1, 1]); };
    expect(wide("12345").w).toBeGreaterThan(wide("").w);
    expect(wide("4").h).toBeGreaterThan(wide("").h);
    expect(texWidth("-17")).toBeGreaterThan(texWidth("17"));
  });
  test("a card turns as one stiff piece, the left entry to the top", () => {
    const from = [0, 1, 2].map((x) => ({ x, y: 0, w: 1, h: 1 })), to = [0, 1, 2].map((r) => ({ x: 5, y: -4 - r, w: 1, h: 1 }));
    for (let u = 0; u <= 1.0001; u += 0.1) {
      const { entries: e, along } = cardPose(from, to, true, u);
      expect(along).toBeCloseTo(3);
      expect(Math.hypot(e[2]![0] - e[0]![0], e[2]![1] - e[0]![1])).toBeCloseTo(2);
    }
    const end = cardPose(from, to, true, 1).entries;
    expect(end[0]![1]).toBeGreaterThan(end[2]![1]);
    expect(end[0]![0]).toBeCloseTo(5.5);
  });
});
