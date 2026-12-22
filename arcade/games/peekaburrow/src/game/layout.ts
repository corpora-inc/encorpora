// Where everything goes, for any frame: the bar, the strip Nod sleeps in, and
// the doors. The doors fill the hill: the arrangement of rows and columns is
// the one that makes them biggest, and a tall frame stacks what a wide one
// puts side by side.

export type Insets = { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number }
export type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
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

/** An upright tablet: the bar, Nod and the title's buttons grow with it (style.css has the same bounds). */
const tablet = (W: number, H: number) => W >= 700 && H >= 860

export function layoutFor(w: number, h: number, inset: Insets, cells: number): Layout {
  const x0 = inset.left
  const y0 = inset.top
  const W = w - inset.left - inset.right
  const H = h - inset.top - inset.bottom
  const wide = W > H * 1.12
  const pad = Math.max(6, Math.min(16, Math.min(W, H) * 0.018))
  if (wide) {
    const side = Math.max(148, Math.min(270, W * 0.2))
    const bar = { x: x0 + pad, y: y0 + pad, w: side - pad, h: H - pad * 2 }
    const area = { x: x0 + side + pad, y: y0 + pad * 1.4, w: W - side - pad * 2, h: H - pad * 1.8 }
    return { w, h, wide, bar, strip: bar, ...arrange(cells, area) }
  }
  const barH = tablet(W, H) ? 78 : H > 760 ? 64 : 54
  const stripH = tablet(W, H) ? 148 : H > 760 ? 104 : 80
  const bar = { x: x0 + pad, y: y0 + 4, w: W - pad * 2, h: barH }
  const strip = { x: x0 + pad, y: y0 + H - stripH - 2, w: W - pad * 2, h: stripH }
  const top = y0 + barH + 14
  const area = { x: x0 + pad * 0.6, y: top, w: W - pad * 1.2, h: y0 + H - stripH - 6 - top }
  return { w, h, wide, bar, strip, ...arrange(cells, area) }
}

export const cellCenter = (l: Layout, cell: number) => ({
  x: l.board.x + ((cell % l.cols) + 0.5) * l.cw,
  /** A door stands on its ledge: its middle is a little below the cell's. */
  y: l.board.y + Math.floor(cell / l.cols) * l.ch + l.ch - l.dh / 2 - Math.max(2, (l.ch - l.dh) * 0.28),
})

/** The title: its doors in the space the name and the buttons leave. */
export function titleLayout(w: number, h: number, inset: Insets): Layout & { head: Rect; foot: Rect } {
  const W = w - inset.left - inset.right
  const H = h - inset.top - inset.bottom
  const wide = W > H * 1.12
  const pad = Math.max(8, Math.min(20, Math.min(W, H) * 0.024))
  if (wide) {
    const col = Math.max(262, Math.min(520, W * 0.44))
    const headH = Math.max(76, H * 0.3)
    const head = { x: inset.left + pad, y: inset.top + pad * 0.5, w: col - pad, h: headH }
    const foot = { x: inset.left + pad, y: inset.top + pad * 0.5 + headH, w: col - pad, h: H - headH - pad * 1.3 }
    const area = { x: inset.left + col + pad * 2.5, y: inset.top + Math.max(24, H * 0.1), w: W - col - pad * 3.5, h: H * 0.86 - pad }
    return { w, h, wide, bar: head, strip: foot, head, foot, ...arrange(H > 560 ? 9 : 6, area) }
  }
  const headH = Math.max(86, Math.min(170, H * 0.16))
  const footH = Math.max(236, Math.min(tablet(W, H) ? 400 : 330, H * (tablet(W, H) ? 0.4 : 0.36)))
  const head = { x: inset.left + pad, y: inset.top + 4, w: W - pad * 2, h: headH }
  const foot = { x: inset.left + pad, y: inset.top + H - footH - pad * 0.6, w: W - pad * 2, h: footH }
  const area = { x: inset.left + pad, y: head.y + headH + 10, w: W - pad * 2, h: foot.y - head.y - headH - 22 }
  return { w, h, wide, bar: head, strip: foot, head, foot, ...arrange(area.h > area.w * 0.86 ? 9 : 6, area) }
}
