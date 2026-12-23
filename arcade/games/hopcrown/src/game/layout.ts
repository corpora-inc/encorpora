// Where things go, for any frame: the pond, the rival's bank and the child's.
// Pure, so `layout.test.ts` can try every size.
//
// Upright: the rival's bank on top, the pond, the child's bank under it.
// Wide: the pond in the middle, the rival's bank on the left and the child's
// on the right, under the thumb.
//
// Frogs use only every other square, so a pad is drawn, and felt, far larger
// than its square: 1.3 squares across, 48 px on a phone 320 wide.

export type Rect = { x: number; y: number; w: number; h: number }
export type Insets = { top: number; right: number; bottom: number; left: number }

export type Layout = {
  readonly wide: boolean
  /** The squares' box: pads hang a little over its edges. */
  readonly board: Rect
  readonly cell: number
  readonly size: number
  /** The rival's bank and the child's, inside the safe area. */
  readonly rival: Rect
  readonly mine: Rect
  /** The rival itself: the middle of its picture, and half its height. */
  readonly captain: { x: number; y: number; r: number }
  /** What it says. */
  readonly bubble: Rect
  /** Frogs that went for a swim: the child's by the rival's bank, the rival's by the child's. */
  readonly rivalTray: Rect
  readonly mineTray: Rect
  readonly buttons: Rect
}

export const PAD = 1.3
/** Room past the squares, in squares: at the sides, above (a frog stands taller than its pad), below. */
const SIDE = 0.2
const OVER = 0.42
const UNDER = 0.22
const MAX_CELL = 112
export const BUTTON = 48

export function computeLayout(width: number, height: number, inset: Insets, size: number): Layout {
  const pad = Math.max(4, Math.min(16, Math.round(Math.min(width, height) * 0.016)))
  const left = inset.left + pad
  const right = width - inset.right - pad
  const top = inset.top + pad
  const bottom = height - inset.bottom - pad
  const W = right - left
  const H = bottom - top
  const wide = W > H * 1.08

  if (!wide) {
    const least = { rival: Math.min(104, H * 0.18), mine: Math.min(96, H * 0.165) }
    // The Little Pond's six squares would be huge on a tablet: leave it some water.
    const cell = Math.floor(Math.min(MAX_CELL, W / (size + SIDE * 2), (H - least.rival - least.mine) / (size + OVER + UNDER)))
    const bw = cell * size
    const bh = cell * size
    const spare = H - cell * (size + OVER + UNDER)
    const rivalH = Math.round(Math.max(least.rival, Math.min(spare * 0.5, 230)))
    const mineH = Math.round(Math.max(least.mine, Math.min(spare - rivalH, 44 + BUTTON + 58)))
    const slack = Math.max(0, spare - rivalH - mineH)
    const rival: Rect = { x: left, y: top, w: W, h: rivalH }
    const mine: Rect = { x: left, y: bottom - mineH, w: W, h: mineH }
    const board: Rect = { x: Math.round(left + (W - bw) / 2), y: Math.round(top + rivalH + slack / 2 + cell * OVER), w: bw, h: bh }
    const trayH = Math.min(40, Math.max(26, rivalH * 0.24))
    const r = Math.min((rivalH - 6) / 2, W * 0.2, 104)
    const captain = { x: left + r + 4, y: rival.y + rivalH - r - 2, r }
    const bx = captain.x + r + 10
    // Beside its mouth, no taller than its two lines need.
    const room = rivalH - trayH - 8
    const said = Math.min(room, 112)
    const bubble: Rect = { x: bx, y: top + 2 + (room - said) * 0.8, w: right - bx, h: said }
    const rivalTray: Rect = { x: bx, y: rival.y + rivalH - trayH, w: right - bx, h: trayH }
    const mineTray: Rect = { x: left, y: mine.y + 2, w: W, h: Math.max(26, Math.min(44, mineH - BUTTON - 10)) }
    const buttons: Rect = { x: left, y: bottom - Math.min(BUTTON + 4, mineH * 0.62), w: W, h: Math.min(BUTTON + 4, mineH * 0.62) }
    return { wide, board, cell, size, rival, mine, captain, bubble, rivalTray, mineTray, buttons: { ...buttons, y: bottom - (BUTTON + 2), h: BUTTON + 2 } }
  }

  const side = Math.max(118, Math.min(W * 0.2, 340))
  const cell = Math.floor(Math.min(MAX_CELL, H / (size + OVER + UNDER), (W - side * 2) / (size + SIDE * 2)))
  const bw = cell * size
  const colW = Math.floor((W - cell * (size + SIDE * 2)) / 2)
  const board: Rect = { x: Math.round(left + (W - bw) / 2), y: Math.round(top + (H - cell * (size + OVER + UNDER)) / 2 + cell * OVER), w: bw, h: bw }
  const gap = Math.min(18, Math.round(colW * 0.06))
  const w = Math.min(colW - gap, 360)
  const rival: Rect = { x: left, y: top, w: colW - gap, h: H }
  const mine: Rect = { x: right - (colW - gap), y: top, w: colW - gap, h: H }
  const trayH = Math.min(76, Math.max(44, H * 0.14))
  const bubbleH = Math.min(150, Math.max(84, H * 0.24))
  const r = Math.min(w * 0.46, (H - trayH - bubbleH - 16) / 2, 150)
  const block = bubbleH + r * 2 + trayH + 16
  const y0 = top + Math.max(0, (H - block) * 0.45)
  const bubble: Rect = { x: rival.x + (rival.w - w) / 2, y: y0, w, h: bubbleH }
  const captain = { x: rival.x + rival.w / 2, y: y0 + bubbleH + 6 + r, r }
  const rivalTray: Rect = { x: bubble.x, y: captain.y + r + 10, w, h: trayH }
  const mineTray: Rect = { x: mine.x + (mine.w - w) / 2, y: top + 4, w, h: trayH }
  const buttons: Rect = { x: mine.x + (mine.w - w) / 2, y: mineTray.y + trayH + 10, w, h: bottom - (mineTray.y + trayH + 10) }
  return { wide, board, cell, size, rival, mine, captain, bubble, rivalTray, mineTray, buttons }
}

/** The middle of a square. */
export const centre = (l: Layout, col: number, row: number): { x: number; y: number } => ({ x: l.board.x + (col + 0.5) * l.cell, y: l.board.y + (row + 0.5) * l.cell })

/** The dark square a touch means: the nearest, if it is near enough. Returns [col, row] or null. */
export function squareAt(l: Layout, px: number, py: number): readonly [number, number] | null {
  const fx = (px - l.board.x) / l.cell - 0.5
  const fy = (py - l.board.y) / l.cell - 0.5
  let best: readonly [number, number] | null = null
  let near = 0.86
  for (let y = Math.floor(fy) - 1; y <= Math.floor(fy) + 2; y++) {
    for (let x = Math.floor(fx) - 1; x <= Math.floor(fx) + 2; x++) {
      if (x < 0 || y < 0 || x >= l.size || y >= l.size || (x + y) % 2 === 0) continue
      const d = Math.hypot(fx - x, fy - y)
      if (d < near) {
        near = d
        best = [x, y]
      }
    }
  }
  return best
}
