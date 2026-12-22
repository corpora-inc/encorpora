/**
 * The cells of a `grid`: what they say, how a screenplay names them, and the
 * two marks that last. A `tint` colours a cell (or a table's cell, or a filled
 * shape) until another tint replaces it; the frame of a `given` narrows over a
 * run of cells, as a binary search does.
 *
 * Cells count from 1, row by row from the top-left, as they do for `counters`
 * and `{ "cell": ["g", 3] }` points. Everything here is pure: geometry in cells
 * (column, row) and functions of time. The stage maps it to pixels.
 */
import { DIM, type Given } from "./table";

export type Cols = { cols: number; rows: number };
/** Columns and rows covered, counted from 0 at the top-left; `c1` and `r1` are past the end. */
export type Run = { c0: number; r0: number; c1: number; r1: number };

/** What each cell says, in order. Numbers count from `from`, by `by`, and stop at `to`; a list is used as written ("" is an empty cell). */
export type CellText = { from: number; to?: number; by?: number } | string[];
export function cellTexts(id: string, spec: CellText, g: Cols): string[] {
  const n = g.cols * g.rows;
  if (Array.isArray(spec)) {
    if (spec.length > n) throw new Error(`grid ${id}: ${spec.length} texts in "cells" for ${n} cells (${g.cols} columns by ${g.rows} rows).`);
    return spec;
  }
  const by = spec.by ?? 1;
  if (by === 0) throw new Error(`grid ${id}: "by" is the step from one cell to the next; it cannot be 0.`);
  let count = n;
  if (spec.to !== undefined) {
    const steps = (spec.to - spec.from) / by;
    if (steps < -1e-9) throw new Error(`grid ${id}: counting from ${spec.from} by ${by} never reaches ${spec.to}.`);
    count = Math.floor(steps + 1e-9) + 1;
    if (count > n) throw new Error(`grid ${id}: ${spec.from} to ${spec.to} is ${count} numbers, but the grid has ${n} cells (${g.cols} columns by ${g.rows} rows).`);
  }
  return Array.from({ length: count }, (_, i) => `$${Number((spec.from + i * by).toFixed(9))}$`);
}

/** The cells a name reaches inside grid `id`: `6`, `8-14` (a run), `row.2`, `col.3`, or `cells` (all of them). */
export function cellsOf(id: string, sub: string, g: Cols): number[] {
  const n = g.cols * g.rows;
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  if (sub === "cells") return range(1, n);
  let m = sub.match(/^(\d+)(?:-(\d+))?$/);
  if (m) {
    const a = Number(m[1]), b = Number(m[2] ?? m[1]);
    if (a >= 1 && a <= b && b <= n) return range(a, b);
  }
  m = sub.match(/^(row|col)\.(\d+)$/);
  if (m) {
    const k = Number(m[2]);
    if (m[1] === "row" && k >= 1 && k <= g.rows) return range((k - 1) * g.cols + 1, k * g.cols);
    if (m[1] === "col" && k >= 1 && k <= g.cols) return range(0, g.rows - 1).map((r) => r * g.cols + k);
  }
  throw new Error(`grid ${id} has no "${id}.${sub}". Name a cell by its place, not by the number written in it: ${id}.1 to ${id}.${n} row by row, a run ${id}.2-5, ${id}.row.1 to ${id}.row.${g.rows}, ${id}.col.1 to ${id}.col.${g.cols}, or ${id}.cells for all.`);
}

/** The rectangle a run of cells fills. A run that turns a corner has no single frame. */
export function runOf(id: string, sub: string, g: Cols): Run {
  const cells = cellsOf(id, sub, g);
  const at = (n: number) => ({ c: (n - 1) % g.cols, r: Math.floor((n - 1) / g.cols) });
  const a = at(cells[0]!), b = at(cells[cells.length - 1]!);
  const run = { c0: a.c, r0: a.r, c1: b.c + 1, r1: b.r + 1 };
  if ((run.c1 - run.c0) * (run.r1 - run.r0) !== cells.length)
    throw new Error(`given "${id}.${sub}": the frame is one rectangle, and these cells start partway along a row and end in another. Keep the run inside one row, use whole rows, or draw the list as one row ([${g.cols * g.rows}, 1]).`);
  return run;
}

/**
 * The frame at time t. The first `given` fades in where it stands; the next
 * slides every edge to its own run, so a search is seen to narrow; releasing it
 * fades it out in place.
 */
export function frameAt(givens: Given[], t: number, run: (target: string) => Run, ease: (u: number) => number): { run: Run; o: number } | null {
  let box: Run | null = null, o = 0;
  for (const g of [...givens].sort((a, b) => a.t0 - b.t0)) {
    if (t < g.t0) break;
    const u = ease((t - g.t0) / g.dur);
    if (g.target === null) { o *= 1 - u; continue; }
    const to = run(g.target), from: Run = box && o > 0.01 ? box : to;
    const mix = (k: keyof Run) => from[k] + (to[k] - from[k]) * u;
    box = { c0: mix("c0"), r0: mix("r0"), c1: mix("c1"), r1: mix("r1") };
    o += (1 - o) * u;
  }
  return box && o > 0.002 ? { run: box, o } : null;
}

/** How bright cell n is under one restriction. */
export const cellLevel = (cells: number[], n: number) => (cells.includes(n) ? 1 : DIM);

// ------------------------------------------------------------------ tint
/** From t0, over dur seconds, the colour becomes `fill` and stays. "none" takes the tint off. */
export type Tint = { t0: number; dur: number; fill: string };
/**
 * The paint of something at time t: its own `base`, then every tint that has
 * reached it, each easing over the last. Something never tinted keeps its base
 * untouched. `paint` turns a fill's name into its colour.
 */
export function tintPaint(base: string, tints: Tint[], t: number, paint: (fill: string) => string, ease: (u: number) => number): string {
  const own = base;
  let cur = base;
  for (const x of [...tints].sort((a, b) => a.t0 - b.t0)) {
    if (t < x.t0) break;
    const to = x.fill === "none" ? own : paint(x.fill), u = ease((t - x.t0) / x.dur);
    if (u >= 0.9995) { cur = to; continue; }
    if (u <= 0.0005 || to === cur) continue;
    const css = (c: string) => (c === "none" ? "transparent" : c);
    cur = `color-mix(in srgb, ${css(to)} ${(u * 100).toFixed(1)}%, ${css(cur)})`;
  }
  return cur;
}

/** The name of the fill that shows at time t (the later one once a change is half done); `own` before any tint and after "none". */
export function tintName(own: string, tints: Tint[], t: number): string {
  let cur = own;
  for (const x of [...tints].sort((a, b) => a.t0 - b.t0)) if (t >= x.t0 + x.dur / 2) cur = x.fill === "none" ? own : x.fill;
  return cur;
}

// ------------------------------------------------------------------ size
/** A grid's cells must be at least this many pixels: the longer side, then the shorter. */
export const MIN_CELL: [number, number] = [80, 32];
/** The smallest type a cell may hold, in stage pixels: about 10 px on a phone. */
export const MIN_CELL_TYPE = 28;
/** The air around a cell's text on each side, at type size `px`. */
export const cellPad = (px: number) => 0.18 * px + 4;
/** One type size for the whole grid: `size`, or as much smaller as its widest text (`w` by `h` at `size`) needs. */
export function cellType(size: number, w: number, h: number, cellW: number, cellH: number): number {
  return size * Math.max(0, Math.min(1, (cellW - 8) / (w + 0.36 * size), (cellH - 8) / (h + 0.36 * size)));
}
/** The most columns and rows of cells `cell` (pixels) that a card holds inside its margins. A grid part has at most 20 of each. */
export function largestGrid(card: { w: number; h: number }, cell: [number, number]): Cols {
  const m = Math.max(0.06 * Math.min(card.w, card.h), 16);
  const fit = (room: number, one: number) => Math.max(1, Math.min(20, Math.floor((room - 2 * m) / one)));
  return { cols: fit(card.w, cell[0]), rows: fit(card.h, cell[1]) };
}
