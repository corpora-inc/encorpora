// Where the big things go, for any frame: the bar and the strip round the
// play, and the title's name and buttons. A tall frame stacks what a wide one
// puts side by side. Every rect is inside the safe area. The game lays its own
// board out in `area`.

export type Insets = { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number }
export type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type Rooms = {
  /** Side by side: the frame is clearly wider than it is tall. `.wide` in CSS. */
  readonly wide: boolean
  readonly bar: Rect
  /** Under the play in a tall frame; the same column as the bar in a wide one. */
  readonly strip: Rect
  readonly area: Rect
}

export const isWide = (w: number, h: number, inset: Insets): boolean => w - inset.left - inset.right > (h - inset.top - inset.bottom) * 1.12
/** An upright tablet: what is read there is a size up (shell.css has the same bounds). */
export const isTablet = (w: number, h: number): boolean => w >= 700 && h >= 860
/** A phone on its side: `.short` in CSS. */
export const isShort = (h: number): boolean => h < 460

export function playRooms(w: number, h: number, inset: Insets): Rooms {
  const x0 = inset.left
  const y0 = inset.top
  const W = w - inset.left - inset.right
  const H = h - inset.top - inset.bottom
  const pad = Math.max(6, Math.min(16, Math.min(W, H) * 0.018))
  if (isWide(w, h, inset)) {
    const side = Math.max(148, Math.min(270, W * 0.2))
    const bar = { x: x0 + pad, y: y0 + pad, w: side - pad, h: H - pad * 2 }
    return { wide: true, bar, strip: bar, area: { x: x0 + side + pad, y: y0 + pad * 1.4, w: W - side - pad * 2, h: H - pad * 1.8 } }
  }
  const barH = isTablet(W, H) ? 78 : H > 760 ? 64 : 54
  const stripH = isTablet(W, H) ? 148 : H > 760 ? 104 : 80
  const top = y0 + barH + 14
  return {
    wide: false,
    bar: { x: x0 + pad, y: y0 + 4, w: W - pad * 2, h: barH },
    strip: { x: x0 + pad, y: y0 + H - stripH - 2, w: W - pad * 2, h: stripH },
    area: { x: x0 + pad * 0.6, y: top, w: W - pad * 1.2, h: y0 + H - stripH - 6 - top },
  }
}

/** The title: `bar` holds the name, `strip` the buttons, and the game's world stands in `area`. */
export function titleRooms(w: number, h: number, inset: Insets): Rooms {
  const W = w - inset.left - inset.right
  const H = h - inset.top - inset.bottom
  const pad = Math.max(8, Math.min(20, Math.min(W, H) * 0.024))
  if (isWide(w, h, inset)) {
    const col = Math.max(262, Math.min(520, W * 0.44))
    const headH = Math.max(76, H * 0.3)
    return {
      wide: true,
      bar: { x: inset.left + pad, y: inset.top + pad * 0.5, w: col - pad, h: headH },
      strip: { x: inset.left + pad, y: inset.top + pad * 0.5 + headH, w: col - pad, h: H - headH - pad * 1.3 },
      area: { x: inset.left + col + pad * 2.5, y: inset.top + Math.max(24, H * 0.1), w: W - col - pad * 3.5, h: H * 0.86 - pad },
    }
  }
  const tablet = isTablet(W, H)
  const headH = Math.max(86, Math.min(170, H * 0.16))
  const footH = Math.max(236, Math.min(tablet ? 400 : 330, H * (tablet ? 0.4 : 0.36)))
  const bar = { x: inset.left + pad, y: inset.top + 4, w: W - pad * 2, h: headH }
  const strip = { x: inset.left + pad, y: inset.top + H - footH - pad * 0.6, w: W - pad * 2, h: footH }
  return { wide: false, bar, strip, area: { x: inset.left + pad, y: bar.y + headH + 10, w: W - pad * 2, h: strip.y - bar.y - headH - 22 } }
}

/** The rows and columns that make `cells` things biggest in a room: each `ratio` times as tall as it is wide. */
export function bestGrid(cells: number, area: Rect, ratio = 1): { readonly cols: number; readonly rows: number; readonly size: number } {
  let best = { cols: 1, rows: cells, size: 0 }
  for (let cols = 1; cols <= cells; cols++) {
    const rows = Math.ceil(cells / cols)
    const size = Math.min(area.w / cols, area.h / rows / ratio)
    if (size > best.size) best = { cols, rows, size }
  }
  return best
}
