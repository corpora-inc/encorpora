// @vitest-environment jsdom
import { act } from "react";
import { afterEach, expect, it } from "vitest";
import { mountExample } from "./example";
import { filmCapability } from "./publication";
import { actionSchema, scriptSchema, type Timing } from "./schema";
import { Film, heldHighlights } from "./stage";

const GOLD = "var(--color-figure-gold)", WARM = "var(--color-figure-warm)";
const say = ["The rate is steep.", "Now the time.", "Then the total."];
/** Three beats: 1 to 3, 4 to 6 and 7 to 9 seconds. */
const timing: Timing = { duration: 11, shots: [say.map((line, b) => ({
  start: 1 + 3 * b, end: 3 + 3 * b,
  words: line.split(" ").map((text, i) => ({ text, start: 1 + 3 * b + i * 0.5, end: 1.3 + 3 * b + i * 0.5 })),
}))] };
const figure = {
  points: { A: [0, 0], B: [6, 0], C: [6, 4], T: [8, 4] },
  parts: [
    { id: "rate", seg: ["A", "C"], ink: "blue", w: 6, group: "g", start: true },
    { id: "tri", poly: ["A", "B", "C"], fill: "accent-fill", ink: "accent", w: 5, start: true },
    { id: "tile", poly: ["A", "B", "C"], fill: "accent-fill", start: true },
    { id: "dot", dot: "B", ink: "violet", start: true },
    { id: "name", label: "r", at: "A", group: "g", start: true },
    { id: "t", table: true, at: "T", head: ["A"], rows: [{ label: "B", cells: ["2"] }], cell: [2, 2], start: true },
    { id: "bar", bar: "A", w: 4, h: 2, start: true },
  ],
};
const cleanup: (() => void)[] = [];
afterEach(() => { act(() => cleanup.splice(0).forEach((f) => f())); });
function film(...beats: object[][]) {
  const script = scriptSchema.parse({ id: "look", title: "Look", shots: [{ figure, beats: say.map((line, i) => ({ say: line, do: beats[i] ?? [] })) }] });
  const root = document.createElement("div");
  document.body.appendChild(root);
  cleanup.push(() => root.remove());
  let f!: Film;
  act(() => { f = new Film(root, script, timing, (host, shot, list) => mountExample(null, host, shot, list, (d) => cleanup.push(d)), { checks: false }); });
  const geo = f.shots[0]!.geo!;
  const el = (id: string) => geo.parts.find((x) => x.p.id === id)!;
  const style = (id: string, t: number) => { geo.draw(t); return { ...el(id).el.style, stroke: el(id).el.style.stroke, fill: el(id).el.style.fill, w: parseFloat(el(id).el.style.strokeWidth) }; };
  return { f, script, geo, el, style };
}
const light = (target: string | string[], extra: object = {}) => ({ do: "highlight", target, ...extra });

it("is gold and ends with its beat unless told otherwise", () => {
  const { style, geo } = film([light("rate")]);
  expect(style("rate", 2).stroke).toContain(GOLD);
  expect(style("rate", 2).w).toBeCloseTo(6 * 1.75);
  expect(style("rate", 4).stroke).toBe(style("rate", 0).stroke);
  expect(geo.chainState(["rate"], true, 2)).toMatchObject({ em: 1, grow: 1 });
});

it("takes a named ink, or keeps the part's own colour and only thickens", () => {
  const named = film([light("rate", { ink: "warm" })]);
  expect(named.style("rate", 2).stroke).toContain(WARM);
  expect(named.style("rate", 2).stroke).not.toContain(GOLD);
  const own = film([light(["rate", "dot"], { ink: "own" })]);
  expect(own.style("rate", 2).stroke).not.toContain(GOLD);
  expect(own.style("rate", 2).stroke).not.toContain(WARM);
  expect(own.style("rate", 2).w).toBeCloseTo(6 * 1.75);
  expect(own.style("dot", 2).fill).not.toContain(GOLD);
});

it("outlines a table cell in the ink", () => {
  const { geo } = film([light("t.cell.1.1", { ink: "blue", hold: "shot" })]);
  const cell = () => geo.parts.find((x) => x.table)!.table!.cells.find((c) => c.r === 1 && c.c === 1)!;
  geo.draw(8.5);
  expect(cell().bg.style.stroke).not.toBe("none");
  expect(cell().bg.style.stroke).not.toContain(GOLD);
  expect(cell().el.style.transform).toContain("scale(1.0000)");
});

it("holds to the end of the shot, or through so many more beats", () => {
  const shot = film([light("rate", { ink: "warm", hold: "shot" })]);
  for (const t of [2, 5, 8, 10.9]) expect(shot.style("rate", t).stroke).toContain(WARM);
  expect(shot.f.moving().flat().every(Number.isFinite)).toBe(true);
  expect(heldHighlights(shot.script, timing)).toEqual([{ beat: 0, t: 1.22, word: "highlight" }]);
  const one = film([light("rate", { ink: "warm", hold: 1 })]);
  expect(one.geo.chainState(["rate"], true, 5.9).em).toBe(1);
  expect(one.geo.chainState(["rate"], true, 7).em).toBe(0);
  expect(() => film([], [light("rate", { hold: 2 })])).toThrow(/only 1 more beat/);
});

it("a held shape thickens without growing, and a shape with no outline still grows", () => {
  const { style, el } = film([light(["tri", "tile"], { ink: "own", hold: "shot" })]);
  expect(style("tri", 5).w).toBeCloseTo(5 * 1.75);
  expect(el("tri").el.dataset.grow).toBeUndefined();
  expect(el("tile").el.dataset.grow).toBeDefined();
});

it("lets a later light of another colour take over without a jump", () => {
  const { style } = film([light("rate", { ink: "warm", hold: "shot" })], [light("rate")]);
  expect(style("rate", 3.9).stroke).toContain(WARM);
  const crossing = style("rate", 4.1).stroke;
  expect(crossing).toContain(WARM);
  expect(crossing).toContain(GOLD);
  expect(style("rate", 5).stroke).toContain(GOLD);
  expect(style("rate", 5).stroke).not.toContain(WARM);
  expect(style("rate", 8).stroke).toContain(WARM);
});

it("says so when an ink would change nothing", () => {
  for (const target of ["name", "bar", "tile"]) expect(() => film([light(target, { ink: "warm" })])).toThrow(/keeps its own colours/);
  expect(() => film([light("name", { ink: "own" })])).not.toThrow();
  expect(() => film([light("g", { ink: "warm" })])).not.toThrow();
  expect(() => film([light(["name", "rate"], { ink: "warm" })])).not.toThrow();
});

it("rejects until together with hold, and unknown inks", () => {
  expect(actionSchema.safeParse(light("rate", { until: "steep", hold: 1 })).success).toBe(false);
  expect(actionSchema.safeParse(light("rate", { hold: 0 })).success).toBe(false);
  expect(actionSchema.safeParse(light("rate", { ink: "pink" })).success).toBe(false);
});

it("needs no newer player: an older one ignores both fields and lights gold for the beat", () => {
  const { script } = film([light("rate", { ink: "warm", hold: "shot" })]);
  expect(filmCapability(script)).toBe("lesson-film-v2");
});
