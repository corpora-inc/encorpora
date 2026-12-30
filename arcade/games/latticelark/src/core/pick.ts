// Which square a finger means. On a phone 320 px wide a 9x9 square is under
// 35 px, smaller than a fingertip, and no layout can change that. So the board
// is not 81 little buttons: it is one surface.
//
//   * Touching it enters nothing. It only chooses a square, at once, and the
//     finger can slide to the right one before it lifts. A miss costs nothing.
//   * A finger lands a little below where its owner looks, so a touch is read
//     a little higher.
//   * An empty square reaches over its edge into a filled neighbour: near the
//     line between a square that wants a number and one that has one, the
//     touch goes to the one that wants it. Beside filled squares a 34.7 px
//     square answers over 44 px and more.
//   * A sliding finger keeps its square until it is clearly in the next, so
//     the choice does not flicker on a line.

export type BoardRect = { readonly x: number; readonly y: number; readonly cell: number; readonly n: number }

/** How far an empty square reaches into a filled neighbour, as a share of a square; at most this many px. */
export const REACH = 0.3
export const REACH_PX = 12
/** Touches are read this much higher, as a share of a square; at most this many px. */
export const LIFT = 0.08
export const LIFT_PX = 4
/** A sliding finger must be this far into the next square to move there. */
export const STICK = 0.12

export function pick(board: BoardRect, px: number, py: number, options: { touch: boolean; wants: (cell: number) => boolean; from?: number }): number {
  const { cell, n } = board
  const x = (px - board.x) / cell
  const y = (py - board.y - (options.touch ? Math.min(LIFT_PX, cell * LIFT) : 0)) / cell
  const slack = options.from === undefined ? Math.min(0.6, 16 / cell) : 1.2
  if (x < -slack || y < -slack || x >= n + slack || y >= n + slack) return -1
  const col = Math.max(0, Math.min(n - 1, Math.floor(x)))
  const row = Math.max(0, Math.min(n - 1, Math.floor(y)))
  const here = row * n + col
  const from = options.from
  if (from !== undefined && from >= 0) {
    const fc = from % n
    const fr = Math.floor(from / n)
    if (x > fc - STICK && x < fc + 1 + STICK && y > fr - STICK && y < fr + 1 + STICK) return from
    return here
  }
  if (!options.touch || options.wants(here)) return here
  // A filled square, touched near its edge: does an empty neighbour want this touch?
  const reach = Math.min(REACH, REACH_PX / cell)
  const dx = x - col
  const dy = y - row
  const sides: [number, number, number][] = [
    [dx, -1, 0],
    [1 - dx, 1, 0],
    [dy, 0, -1],
    [1 - dy, 0, 1],
  ]
  let best = here
  let near = reach
  for (const [gap, cx, cy] of sides) {
    const c = col + cx
    const r = row + cy
    if (gap >= near || c < 0 || r < 0 || c >= n || r >= n || !options.wants(r * n + c)) continue
    near = gap
    best = r * n + c
  }
  return best
}

/** How wide an empty square answers to a finger, in px, with `filled` filled squares beside it on that line (0, 1 or 2). */
export const answers = (cell: number, filled: number): number => cell + filled * Math.min(REACH * cell, REACH_PX)
