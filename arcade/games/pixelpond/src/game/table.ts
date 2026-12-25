// Where the board and its numbers go. The cells are arcade/parts/grid's; what
// is added is the room beside them that the clues stand in.

import type { Clues, Line } from "../core/logic.ts"
import { cellRect, centerOf, fitGrid, type Grid } from "../../../../parts/grid/index.ts"
import type { Rect } from "../../../../parts/shell/index.ts"

export type Table = {
  readonly grid: Grid
  /** The size of a number, and from the middle of one to the next, along a row's clue and down a column's. */
  readonly font: number
  readonly across: number
  readonly down: number
}
const EDGE = 5

export function layTable(c: Clues, area: Rect): Table {
  const { n } = c
  const longest = (clues: Clues["rows"]) => Math.max(1, ...clues.map((k) => k.length))
  const [rowsMost, colsMost] = [longest(c.rows), longest(c.cols)]
  const lay = (font: number): Table => {
    // Wide enough that 1 and 1 are never read as eleven.
    const across = font * (n > 9 ? 1.16 : 1.1)
    const down = font * 1.04
    const left = rowsMost * across + font * 0.5
    const top = colsMost * down + font * 0.3
    const grid = fitGrid({ cols: n, rows: n, area: { x: area.x + left, y: area.y + top, w: area.w - left - EDGE, h: area.h - top - EDGE }, frame: 0, most: n === 3 ? 104 : 84 })
    return { grid, font, across, down }
  }
  // Numbers as large as the squares allow: read at arm's length, and never wider than their own row.
  let best = lay(12)
  for (let font = 13; font <= 34; font++) {
    const next = lay(font)
    if (font > next.grid.cw * (n > 5 ? 0.62 : 0.46) || (n <= 5 && best.grid.cw >= 44 && next.grid.cw < 44)) break
    best = next
  }
  return best
}

/** The middle of the k-th number of a clue, the last nearest the board. */
export function clueAt(t: Table, line: Line, k: number, count: number): { readonly x: number; readonly y: number } {
  const { box, cw } = t.grid
  const back = count - 1 - k
  const mid = (line.at + 0.5) * cw
  return line.axis === "row" ? { x: box.x - t.font * 0.62 - back * t.across, y: box.y + mid } : { x: box.x + mid, y: box.y - t.font * 0.66 - back * t.down }
}

/** The line whose number is at this place: beside the board or over it. A finger there is counting, not planting. */
export function numberAt({ box, cw, cols }: Grid, x: number, y: number): Line | null {
  const along = (v: number) => Math.floor(v / cw)
  const within = (k: number) => k >= 0 && k < cols
  if (x < box.x && within(along(y - box.y))) return { axis: "row", at: along(y - box.y) }
  if (y < box.y && within(along(x - box.x))) return { axis: "col", at: along(x - box.x) }
  return null
}

/** Where the magnifier goes, `wide` across: under a square of the upper half and over one of the lower, and never on a number. */
export function loupeAt(t: Table, n: number, cell: number, wide: number): { readonly x: number; readonly y: number } {
  const { grid } = t
  const c = centerOf(grid, cell)
  const r = cellRect(grid, cell)
  const upper = Math.floor(cell / n) < n / 2
  return {
    x: Math.max(grid.box.x + wide / 2, Math.min(grid.box.x + grid.box.w - wide / 2, c.x)),
    y: upper ? r.y + r.h + 10 + wide / 2 : r.y - 10 - wide / 2,
  }
}

/** A place for something round, clear of the board, its numbers and the hand: over the numbers, or left of them, or in the corner between. `r`: how large it may be, up to 27. */
export function asideOf(t: Table, clues: Clues, area: Rect): { readonly x: number; readonly y: number; readonly r: number } {
  const { box } = t.grid
  const longest = (list: Clues["rows"]) => Math.max(1, ...list.map((k) => k.length))
  const top = box.y - longest(clues.cols) * t.down - t.font * 0.3
  const left = box.x - longest(clues.rows) * t.across - t.font * 0.3
  const [over, beside] = [Math.min(27, (top - area.y) / 2), Math.min(27, (left - area.x) / 2)]
  if (over >= 17 && over >= beside) return { x: box.x + box.w / 2, y: top - over, r: over }
  if (beside >= 17) return { x: left - beside, y: box.y + box.h / 2, r: beside }
  const r = Math.max(14, Math.min(27, (box.x - area.x) / 2, (box.y - area.y) / 2))
  return { x: area.x + r, y: area.y + r, r }
}

/** Where the numbers and the board stand, all of it: nothing small may drift there. */
export function readRoom({ grid, font, across, down }: Table, c: Clues): Rect {
  const most = (list: Clues["rows"]) => Math.max(1, ...list.map((k) => k.length))
  const [left, top] = [most(c.rows) * across + font * 0.5, most(c.cols) * down + font * 0.4]
  return { x: grid.box.x - left, y: grid.box.y - top, w: grid.box.w + left, h: grid.box.h + top }
}
