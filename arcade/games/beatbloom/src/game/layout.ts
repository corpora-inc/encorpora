// Where the beds go. Time runs the long way of the frame: across on a wide
// one, down on a tall one, so that a square is never less than a finger. On a
// wide bed up is higher; on a tall one, right is.

import { cellOf, colOf, FINGER, fitGrid, type Grid, rowOf } from "../../../../parts/grid/index.ts"
import type { Rect, Rooms } from "../../../../parts/shell/rooms.ts"
import { DRUMS, type Kind, ROWS } from "../core/bed.ts"

export type Plot = {
  readonly tall: boolean
  /** Both beds where there is room for both at a good size; else the one being tended. */
  readonly beds: { readonly tune: Grid | null; readonly drums: Grid | null }
  /** Where the dancer stands. */
  readonly stage: Rect
}
/** Between the two beds, in squares. */
const GAP = 0.45
/** Two beds side by side are worth it when their squares are this big. */
const GOOD = 56
const EDGE = 8

export function plot(rooms: Rooms, cols: number, showing: Kind, tools: number): Plot {
  const tall = !rooms.wide
  const { area, bar } = rooms
  // On a tall frame the dancer stands over the bed, between the bar's two buttons, and takes some of the room.
  // In a frame too low for squares of a finger it gives up all of its own, and the bed stays under the bar.
  const over = tall ? Math.max(0, Math.min(area.h - EDGE * 2 - cols * FINGER, Math.max(40, area.h * 0.17))) : 0
  const room: Rect = { x: area.x, y: area.y + over, w: area.w, h: area.h - over }
  const long = (tall ? room.h : room.w) - EDGE * 2
  const across = (tall ? room.w : room.h) - EDGE * 2
  const most = 104
  const pair = Math.min(most, long / cols, across / (ROWS + DRUMS + GAP))
  const both = pair >= GOOD
  const make = (rows: number, at: Rect) => {
    const [across1, down] = tall ? [rows, cols] : [cols, rows]
    // Alone, its squares may be wider than tall, to use the room there is; never so wide that a flower looks lost.
    const [cw, ch] = [Math.min(most, at.w / across1), Math.min(most, at.h / down)]
    return fitGrid({ cols: across1, rows: down, area: at, frame: 0, most, ratio: Math.max(0.66, Math.min(1, ch / cw)) })
  }
  const inner = { x: room.x + EDGE, y: room.y + EDGE, w: room.w - EDGE * 2, h: room.h - EDGE * 2 }
  let beds: Plot["beds"]
  if (both) {
    const [w, h] = tall ? [pair * (ROWS + DRUMS + GAP), pair * cols] : [pair * cols, pair * (ROWS + DRUMS + GAP)]
    const [x, y] = [inner.x + (inner.w - w) / 2, inner.y + (inner.h - h) / 2]
    beds = tall
      ? { drums: make(DRUMS, { x, y, w: pair * DRUMS, h }), tune: make(ROWS, { x: x + pair * (DRUMS + GAP), y, w: pair * ROWS, h }) }
      : { tune: make(ROWS, { x, y, w, h: pair * ROWS }), drums: make(DRUMS, { x, y: y + pair * (ROWS + GAP), w, h: pair * DRUMS }) }
  } else beds = { tune: showing === "tune" ? make(ROWS, inner) : null, drums: showing === "drums" ? make(DRUMS, inner) : null }
  const top = Math.min(...[beds.tune, beds.drums].flatMap((g) => (g ? [g.box.y] : [])))
  // On a wide frame it has the middle of the rail, over the tools.
  const toolRows = Math.ceil(tools / 3)
  const stage = tall
    ? { x: bar.x + 56, y: bar.y, w: bar.w - 112, h: top - EDGE - bar.y }
    : { x: bar.x, y: bar.y + 52, w: bar.w, h: bar.h - 56 - toolRows * (bar.h < 420 ? 48 : 68) }
  return { tall, beds, stage }
}

/** The square of a bed that a cell of its grid is, and back. */
export const squareAt = (g: Grid, tall: boolean, cell: number): { readonly col: number; readonly row: number } => (tall ? { col: rowOf(g, cell), row: colOf(g, cell) } : { col: colOf(g, cell), row: g.rows - 1 - rowOf(g, cell) })
export const cellFor = (g: Grid, tall: boolean, col: number, row: number): number => (tall ? cellOf(g, row, col) : cellOf(g, col, g.rows - 1 - row))
