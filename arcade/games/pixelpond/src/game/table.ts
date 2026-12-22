// Where the board and its numbers go. The cells are arcade/parts/grid's; what
// is added is the room beside them that the clues stand in.

import type { Clues, Line } from "../core/logic.ts"
import { fitGrid, type Grid } from "../../../../parts/grid/index.ts"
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
