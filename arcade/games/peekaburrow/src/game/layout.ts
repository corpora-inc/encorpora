// Where the doors go, for any frame. They fill the hill: the arrangement of
// rows and columns is the one that makes them biggest. The rooms round them
// (the bar, the strip Nod sleeps in) are the shell's.

import { type Insets, playRooms, type Rect, titleRooms } from "../../../../parts/shell/rooms.ts"

export type Layout = {
  readonly w: number
  readonly h: number
  readonly wide: boolean
  readonly bar: Rect
  readonly strip: Rect
  readonly board: Rect
  readonly cols: number
  readonly rows: number
  readonly cw: number
  readonly ch: number
  /** A door's size. */
  readonly dw: number
  readonly dh: number
}

const RATIO = 1.16
const MAX_DOOR = 210

export function arrange(cells: number, area: Rect): Pick<Layout, "cols" | "rows" | "cw" | "ch" | "dw" | "dh"> & { board: Rect } {
  let best: { cols: number; rows: number; dw: number } | null = null
  for (let cols = 2; cols <= cells / 2; cols++) {
    if (cells % cols !== 0) continue
    const rows = cells / cols
    const dw = Math.min(MAX_DOOR, (area.w / cols) * 0.85, ((area.h / rows) * 0.87) / RATIO)
    // A squarer hill is easier to hold in mind: a stretched one must earn it.
    const gain = dw * (1 - 0.035 * Math.abs(Math.log2(cols / rows)))
    if (!best || gain > best.dw * (1 - 0.035 * Math.abs(Math.log2(best.cols / best.rows)))) best = { cols, rows, dw }
  }
  if (!best) throw new Error(`no hill of ${cells}`)
  const { cols, rows, dw } = best
  const dh = dw * RATIO
  const cw = Math.min(area.w / cols, dw * 1.5)
  const ch = Math.min(area.h / rows, dh * 1.42)
  const board = { x: area.x + (area.w - cw * cols) / 2, y: area.y + (area.h - ch * rows) / 2, w: cw * cols, h: ch * rows }
  return { cols, rows, cw, ch, dw, dh, board }
}

export function layoutFor(w: number, h: number, inset: Insets, cells: number): Layout {
  const { wide, bar, strip, area } = playRooms(w, h, inset)
  return { w, h, wide, bar, strip, ...arrange(cells, area) }
}

export const cellCenter = (l: Layout, cell: number) => ({
  x: l.board.x + ((cell % l.cols) + 0.5) * l.cw,
  /** A door stands on its ledge: its middle is a little below the cell's. */
  y: l.board.y + Math.floor(cell / l.cols) * l.ch + l.ch - l.dh / 2 - Math.max(2, (l.ch - l.dh) * 0.28),
})

/** The title: its doors in the space the name and the buttons leave. */
export function titleLayout(w: number, h: number, inset: Insets): Layout {
  const { wide, bar, strip, area } = titleRooms(w, h, inset)
  const six = wide ? h - inset.top - inset.bottom <= 560 : area.h <= area.w * 0.86
  return { w, h, wide, bar, strip, ...arrange(six ? 6 : 9, area) }
}
