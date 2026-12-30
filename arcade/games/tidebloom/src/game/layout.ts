// Where things go: the pool, the tray and the bar, for any frame. Pure, so
// `layout.test.ts` can try every size.
//
// Upright: the bar on top, the pool, the tray under it. Wide: the pool in
// the middle with the bar in a column on its left and the tray in a column
// on its right, three pieces stacked, so a thumb on each side has its job.

export type Rect = { x: number; y: number; w: number; h: number }

export type Insets = { top: number; right: number; bottom: number; left: number }

export type Layout = {
  readonly wide: boolean
  /** Upright with height to spare: a larger bar. */
  readonly roomy: boolean
  readonly board: Rect
  readonly cell: number
  readonly hud: Rect
  readonly tray: Rect
  readonly slots: readonly Rect[]
  /** The size of a cell for a piece resting in the tray. */
  readonly trayCell: number
  /** The lowest a finger comes with ease: a little above the edge of the glass, or of the safe area. */
  readonly low: number
}

/** The widest a cell grows, in CSS pixels. */
export const MAX_CELL = 68
/** The bar: one row and a strip of goals upright; a column when wide. */
export const HUD_TALL = 96
/** On a tall phone, where the pool is as wide as it can be, the bar takes some of the spare height. */
export const HUD_ROOMY = 116
export const HUD_WIDE_MIN = 136
/** A finger's middle does not come nearer the edge than this. */
export const EDGE = 10

/**
 * `title`: the pool that plays itself behind the title and the menus. Upright
 * it sits where a pool in play does; wide it moves right, so the left half
 * holds the name and the buttons.
 */
export function computeLayout(width: number, height: number, inset: Insets, cols: number, rows: number, mode: "play" | "title" = "play"): Layout {
  const pad = Math.max(8, Math.min(18, Math.round(Math.min(width, height) * 0.025)))
  const left = inset.left + pad
  const right = width - inset.right - pad
  const top = inset.top + pad * 0.5
  const bottom = height - inset.bottom - pad
  const W = right - left
  const H = bottom - top
  const wide = width > height * 1.15
  const low = height - inset.bottom - EDGE

  if (!wide) {
    // A tall phone: the pool is as wide as the screen, so the spare height goes to the bar and the tray.
    const roomy = H - W - HUD_ROOMY - 190 > 40
    const hudH = roomy ? HUD_ROOMY : HUD_TALL
    const hud: Rect = { x: left, y: top, w: W, h: hudH }
    // The tray takes about a quarter of what is left, at least enough to grab.
    const avail = H - hudH - pad
    const trayH = Math.max(96, Math.min(roomy ? 240 : 190, Math.round(avail * (roomy ? 0.3 : 0.25))))
    const boardMax = avail - trayH - pad
    const cell = Math.max(10, Math.min(MAX_CELL, Math.floor(Math.min(W / cols, boardMax / rows))))
    const bw = cell * cols
    const bh = cell * rows
    const by = hud.y + hud.h + Math.max(0, Math.round((boardMax - bh) / 2)) + pad * 0.5
    const board: Rect = { x: Math.round(left + (W - bw) / 2), y: Math.round(by), w: bw, h: bh }
    const trayTop = board.y + bh + pad
    const tray: Rect = { x: left, y: trayTop, w: W, h: Math.max(80, bottom - trayTop) }
    const slotW = Math.min(tray.w / 3, Math.max(bw / 3, 110))
    const x0 = left + (W - slotW * 3) / 2
    const slots = [0, 1, 2].map((i) => ({ x: x0 + i * slotW, y: tray.y, w: slotW, h: tray.h }))
    const trayCell = Math.max(8, Math.min(cell * 0.62, (slotW - 8) / 5, (tray.h - 8) / 5))
    return { wide, roomy, board, cell, hud, tray, slots, trayCell, low }
  }

  if (mode === "title") {
    const uiW = Math.round(W * 0.5)
    const roomW = W - uiW - pad
    const cell = Math.max(10, Math.min(MAX_CELL, Math.floor(Math.min(roomW / cols, H / rows))))
    const bw = cell * cols
    const bh = cell * rows
    const board: Rect = { x: Math.round(left + uiW + pad + (roomW - bw) / 2), y: Math.round(top + (H - bh) / 2), w: bw, h: bh }
    const hud: Rect = { x: left, y: top, w: uiW, h: H }
    const tray: Rect = { x: right, y: top, w: 0, h: H }
    const slots = [0, 1, 2].map(() => ({ ...tray }))
    return { wide, roomy: false, board, cell, hud, tray, slots, trayCell: cell * 0.6, low }
  }

  // Wide: bar | pool | tray.
  const side = Math.max(HUD_WIDE_MIN, Math.round(W * 0.22))
  const cell = Math.max(10, Math.min(MAX_CELL, Math.floor(Math.min((W - side * 2 - pad * 2) / cols, (H - pad * 0.5) / rows))))
  const bw = cell * cols
  const bh = cell * rows
  // Spare width is shared between the two columns, so the pool stays in the middle.
  const spare = W - bw - pad * 2
  const colW = Math.floor(spare / 2)
  const board: Rect = { x: Math.round(left + colW + pad), y: Math.round(top + (H - bh) / 2), w: bw, h: bh }
  const hud: Rect = { x: left, y: top, w: colW, h: H }
  const tray: Rect = { x: board.x + bw + pad, y: top, w: right - (board.x + bw + pad), h: H }
  const slotH = tray.h / 3
  const slots = [0, 1, 2].map((i) => ({ x: tray.x, y: tray.y + i * slotH, w: tray.w, h: slotH }))
  const trayCell = Math.max(8, Math.min(cell * 0.62, (tray.w - 8) / 5, (slotH - 6) / 5))
  return { wide, roomy: false, board, cell, hud, tray, slots, trayCell, low }
}

/** Board cell under a point, fractional. */
export function toGrid(l: Layout, px: number, py: number): { gx: number; gy: number } {
  return { gx: (px - l.board.x) / l.cell, gy: (py - l.board.y) / l.cell }
}

/** Over how many cells above the lowest reach the piece comes down to the finger. */
const SINK = 4

/**
 * A finger lifts a piece well clear of itself: this far from the finger up to
 * the piece's lower edge. Where the pool runs down to the edge of the glass (a
 * phone held sideways) there is no room under it for the finger, so the piece
 * sinks toward the finger as it nears the edge, and every row can be reached.
 */
function fingerGap(l: Layout): { full: number; least: number; span: number } {
  const full = l.cell * 0.9 + 14
  return { full, least: Math.min(full, l.low - (l.board.y + l.board.h)), span: l.cell * SINK }
}

/** How far above the finger (or the mouse) the middle of a held piece is, with the finger at `y`. */
export function liftAt(l: Layout, rows: number, y: number, touch: boolean): number {
  if (!touch) return l.cell * 0.25
  const { full, least, span } = fingerGap(l)
  const p = Math.max(0, Math.min(1, (l.low - y) / span))
  return (rows * l.cell) / 2 + least + (full - least) * p
}

/** Where the finger (or the mouse) is when the middle of a held piece is at `middle`: `liftAt`, the other way round. */
export function fingerFor(l: Layout, rows: number, middle: number, touch: boolean): number {
  if (!touch) return middle + l.cell * 0.25
  const { full, least, span } = fingerGap(l)
  const edge = middle + (rows * l.cell) / 2
  if (edge + full <= l.low - span) return edge + full
  return l.low - (l.low - least - edge) / (1 + (full - least) / span)
}

/**
 * Where a friend from the cove swims by, and how large: never over the tray,
 * where it would look like a piece to pick up. Upright it goes behind the bar,
 * over the pool; wide, in and out beside the pool on the bar's side.
 */
export function visitorPath(l: Layout, width: number, height: number, lane: number): { r: number; y: number; from: number; to: number } {
  if (l.wide) {
    const r = Math.min(l.cell * 0.5, 22)
    return { r, y: height * (0.6 + lane * 0.2), from: -r * 2, to: l.board.x + r }
  }
  const r = Math.min(l.cell * 0.42, 16)
  return { r, y: Math.min(l.hud.y + l.hud.h, l.board.y - r * 1.3), from: -r * 2, to: width + r * 2 }
}
