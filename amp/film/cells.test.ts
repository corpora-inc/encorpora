import { describe, expect, it } from "vitest";
import { cellsOf, cellTexts, cellType, frameAt, largestGrid, runOf, tintPaint } from "./cells";
import { filmCapability } from "./publication";
import { actionSchema, partSchema, scriptSchema } from "./schema";

const g = { cols: 8, rows: 3 };
const linear = (u: number) => Math.max(0, Math.min(1, u));

describe("what the cells say", () => {
  it("counts from the first cell and leaves the cells past the last number empty", () => {
    const texts = cellTexts("s", { from: 51, to: 73 }, g);
    expect(texts).toHaveLength(23);
    expect([texts[0], texts[5], texts[22]]).toEqual(["$51$", "$56$", "$73$"]);
    expect(cellTexts("s", { from: 0, by: -0.1 }, { cols: 4, rows: 1 })).toEqual(["$0$", "$-0.1$", "$-0.2$", "$-0.3$"]);
  });
  it("says what does not fit", () => {
    expect(() => cellTexts("s", { from: 1, to: 30 }, g)).toThrow(/30 numbers, but the grid has 24 cells/);
    expect(() => cellTexts("s", { from: 5, to: 1 }, g)).toThrow(/never reaches/);
    expect(() => cellTexts("s", Array(25).fill("x"), g)).toThrow(/25 texts/);
  });
});

describe("naming cells", () => {
  it("reaches a cell, a run, a row, a column and all of them", () => {
    expect(cellsOf("s", "6", g)).toEqual([6]);
    expect(cellsOf("s", "8-10", g)).toEqual([8, 9, 10]);
    expect(cellsOf("s", "row.2", g)).toEqual([9, 10, 11, 12, 13, 14, 15, 16]);
    expect(cellsOf("s", "col.6", g)).toEqual([6, 14, 22]);
    expect(cellsOf("s", "cells", g)).toHaveLength(24);
  });
  it("rejects a place the grid does not have, and explains places against numbers", () => {
    for (const bad of ["56", "0", "5-3", "row.4", "col.9", "row.0", "x"]) expect(() => cellsOf("s", bad, g), bad).toThrow(/by its place, not by the number/);
  });
  it("frames a run only when it is one rectangle", () => {
    expect(runOf("s", "3-6", g)).toEqual({ c0: 2, r0: 0, c1: 6, r1: 1 });
    expect(runOf("s", "9-24", g)).toEqual({ c0: 0, r0: 1, c1: 8, r1: 3 });
    expect(() => runOf("s", "6-12", g)).toThrow(/one rectangle/);
  });
});

describe("the frame of a search", () => {
  const row = { cols: 14, rows: 1 };
  const givens = [{ t0: 1, dur: 1, target: "1-14" }, { t0: 3, dur: 1, target: "8-14" }, { t0: 5, dur: 1, target: null }, { t0: 7, dur: 1, target: "2" }];
  const at = (t: number) => frameAt(givens, t, (x) => runOf("s", x, row), linear);
  it("appears in place, narrows edge by edge, and leaves in place", () => {
    expect(at(0.5)).toBeNull();
    expect(at(1.5)).toEqual({ run: { c0: 0, r0: 0, c1: 14, r1: 1 }, o: 0.5 });
    expect(at(3.5)!.run).toEqual({ c0: 3.5, r0: 0, c1: 14, r1: 1 });
    expect(at(4.5)).toEqual({ run: { c0: 7, r0: 0, c1: 14, r1: 1 }, o: 1 });
    expect(at(5.5)).toEqual({ run: { c0: 7, r0: 0, c1: 14, r1: 1 }, o: 0.5 });
    expect(at(6.5)).toBeNull();
    // a released frame does not slide back in from its old place
    expect(at(7.5)!.run.c0).toBe(1);
  });
});

describe("tint", () => {
  const paint = (f: string) => `var(--${f})`;
  const tints = [{ t0: 4, dur: 1, fill: "none" }, { t0: 1, dur: 1, fill: "gold" }, { t0: 2, dur: 1, fill: "warm" }];
  it("stays until the next one, eases between them, and none gives the own colour back", () => {
    expect(tintPaint("none", tints, 0.9, paint, linear)).toBe("none");
    expect(tintPaint("none", tints, 1.5, paint, linear)).toBe("color-mix(in srgb, var(--gold) 50.0%, transparent)");
    expect(tintPaint("none", tints, 2, paint, linear)).toBe("var(--gold)");
    expect(tintPaint("none", tints, 3.9, paint, linear)).toBe("var(--warm)");
    expect(tintPaint("var(--paper)", tints, 9, paint, linear)).toBe("var(--paper)");
  });
  it("is one action for a name or a list, and only takes the kit's fills", () => {
    expect(actionSchema.safeParse({ do: "tint", target: ["s.6", "s.8-14", "t.row.1", "disc"], fill: "warm-fill" }).success).toBe(true);
    expect(actionSchema.safeParse({ do: "tint", target: "s.6", fill: "red" }).success).toBe(false);
    expect(actionSchema.safeParse({ do: "tint", target: "s.6" }).success).toBe(false);
  });
});

describe("size", () => {
  it("shrinks one type size to the widest text", () => {
    expect(cellType(56, 50, 56, 200, 200)).toBe(56);
    expect(cellType(56, 50, 56, 61, 100)).toBeLessThan(45);
  });
  it("tells the largest grid a card holds", () => {
    expect(largestGrid({ w: 1000, h: 880 }, [80, 32])).toEqual({ cols: 11, rows: 20 });
    expect(largestGrid({ w: 1000, h: 880 }, [80, 80])).toEqual({ cols: 11, rows: 9 });
  });
});

describe("the player a film needs", () => {
  const film = (parts: unknown[], actions: unknown[]) => filmCapability(scriptSchema.parse({
    id: "x", title: "x", shots: [{ figure: { points: { T: [0, 1], A: [0, 0], B: [1, 0] }, parts }, beats: [{ say: "x", do: actions }] }],
  }));
  const grid = { id: "s", grid: [5, 2], at: "T", start: true }, poly = { id: "p", poly: ["A", "B", "T"], start: true };
  it("is v6 for cells, tint, dim and a grid named by its cells, and unchanged otherwise", () => {
    expect(partSchema.safeParse({ ...grid, cells: { from: 1 } }).success).toBe(true);
    expect(film([{ ...grid, cells: { from: 1 } }], [])).toBe("lesson-film-v6");
    expect(film([{ ...grid, fills: ["gold-fill"] }], [])).toBe("lesson-film-v6");
    expect(film([poly], [{ do: "tint", target: "p", fill: "gold-fill" }])).toBe("lesson-film-v6");
    expect(film([poly], [{ do: "dim", target: "p" }])).toBe("lesson-film-v6");
    expect(film([grid], [{ do: "highlight", target: ["s.3"] }])).toBe("lesson-film-v6");
    expect(film([grid], [{ do: "given", target: "s.1-3" }])).toBe("lesson-film-v6");
    expect(film([grid, poly], [{ do: "highlight", target: ["s", "p"] }])).toBe("lesson-film-v2");
  });
});
