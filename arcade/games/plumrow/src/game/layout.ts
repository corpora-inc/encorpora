// Where everything goes, for any frame. Upright: the animal leans over the
// top of the trellis, the trellis is as wide as the frame allows, and the
// buttons sit under it, by the thumb. Wide: the animal stands to the left at
// its fence, the trellis takes the height, the buttons stand to the right.

import { RAIL, TALL } from "./critters.ts"
import { FRAME } from "./trellis.ts"

export type Insets = { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number }
export type Box = { x: number; y: number; w: number; h: number }

export type Layout = {
  readonly w: number
  readonly h: number
  readonly wide: boolean
  /** The cells, without the frame. */
  readonly board: Box
  readonly cell: number
  /** Where the fruit in hand hangs. */
  readonly laneY: number
  readonly animal: { readonly x: number; readonly y: number; readonly r: number }
  readonly bubble: Box & { readonly tail: "left" | "down" }
  /** The strip under the trellis for pulling fruit out, or null. */
  readonly pull: Box | null
  /** The play buttons' box: a row under the trellis, or a column to its right. */
  readonly hud: Box
  readonly horizon: number
  readonly pad: number
}

/** How far an animal stands up over the trellis, so the fruit in hand passes under its chin. */
export const upOf = (purpose: Purpose) => (purpose === "home" ? 0.55 : 0.34)

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export type Purpose = "play" | "home"

export function place(w: number, h: number, inset: Insets, cols: number, rows: number, pulls: boolean, purpose: Purpose): Layout {
  const pad = clamp(Math.min(w, h) * 0.022, 6, 18)
  const left = inset.left + pad
  const right = w - inset.right - pad
  const top = inset.top + pad * 0.6
  const bottom = h - inset.bottom - pad
  const W = right - left
  const H = bottom - top
  const wide = W > H * 1.08
  const home = purpose === "home"
  const up = upOf(purpose)
  const pullH = pulls ? 46 : 0

  if (!wide) {
    // Under the trellis: the buttons in play, the title's Play and tiles at home.
    const hudH = home ? clamp(H * 0.23, 148, 220) : clamp(H * 0.09, 50, 72)
    const headH = home ? clamp(H * 0.13, 58, 130) : 0
    const least = clamp(H * 0.2, 92, 220)
    const cell = Math.min(W / (cols + FRAME * 2.6), (H - hudH - headH - pullH - least - pad) / (rows + FRAME * 2.2), 112)
    const bw = cell * cols
    const bh = cell * rows
    const f = cell * FRAME
    const free = H - hudH - headH - pullH - bh - f * 2.2 - pad
    // Spare height goes to the animal first, then evenly round the trellis.
    const r = Math.min(free / (RAIL + up + TALL + 0.05), W * (home ? 0.15 : 0.165), 128)
    const spare = Math.max(0, free - r * (RAIL + up + TALL + 0.05))
    const by = top + headH + (free - spare) + spare * (home ? 0.5 : 0.55)
    const bx = left + (W - bw) / 2
    const ax = home ? w / 2 : left + Math.max(r * 1.45, W * 0.27)
    const ay = by - f * 0.6 - r * (RAIL + up)
    const bubbleX = ax + r * 1.5
    return {
      w,
      h,
      wide,
      board: { x: bx, y: by, w: bw, h: bh },
      cell,
      laneY: by - cell * 0.62,
      animal: { x: ax, y: ay, r },
      bubble: { x: bubbleX, y: ay - r * 1.5, w: Math.min(right - bubbleX, 340), h: r * 1.7, tail: "left" },
      pull: pulls ? { x: bx, y: by + bh + f * 1.2, w: bw, h: pullH } : null,
      hud: { x: left, y: bottom - hudH, w: W, h: hudH },
      horizon: by - (by - top) * 0.1,
      pad,
    }
  }

  const f0 = FRAME
  // At home the animals lean over the top, as upright; in play the trellis has the height.
  const over = home ? 2.45 : 1.02
  const share = home ? 0.52 : 0.62
  const cell = Math.min((H - pullH) / (rows + over + f0 * 1.4), (W * share) / (cols + f0 * 2.6), 122)
  const bw = cell * cols
  const bh = cell * rows
  const f = cell * f0
  const side = (W - bw - f * 2.6) / 2
  const bx = home ? right - bw - f * 1.4 - Math.max(0, (W * share - bw - f * 2.6) / 2) : left + side + f * 1.3
  const used = cell * over + bh + f * 1.4 + pullH
  const by = top + (H - used) / 2 + cell * over
  const r = home ? Math.min((cell * over) / (RAIL + up + TALL), 120) : Math.min(side / 2.5, H / 4.4, 150)
  const ax = home ? bx + bw / 2 : left + side * 0.46
  const ay = home ? by - f * 0.6 - r * (RAIL + up) : bottom - r * 1.62
  const bubbleW = Math.min(side - pad * 0.5, 330)
  return {
    w,
    h,
    wide,
    board: { x: bx, y: by, w: bw, h: bh },
    cell,
    laneY: by - cell * 0.55,
    animal: { x: ax, y: ay, r },
    bubble: { x: left, y: top, w: bubbleW, h: Math.max(44, ay - r * TALL - top - pad), tail: "down" },
    pull: pulls ? { x: bx, y: by + bh + f * 1.2, w: bw, h: pullH } : null,
    hud: home ? { x: left, y: top, w: bx - f * 1.5 - left - pad, h: H } : { x: bx + bw + f * 1.5 + pad, y: top, w: Math.max(56, right - (bx + bw + f * 1.5 + pad)), h: H },
    horizon: top + H * 0.56,
    pad,
  }
}
