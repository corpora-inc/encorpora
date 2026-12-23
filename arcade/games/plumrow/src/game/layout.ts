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
  /** The card beside the finished trellis, never on it (only for "result"). */
  readonly card: Box | null
}

/** The card's size as the page has laid it out, and what is above it all. */
export type Card = { readonly w: number; readonly h: number; readonly head: number }

/** How far an animal stands up over the trellis, so the fruit in hand passes under its chin. */
export const upOf = (purpose: Purpose) => (purpose === "home" ? 0.55 : 0.34)

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** The least a finger needs, across. */
export const FINGER = 44

/**
 * What a finger let go at `x` means, `x` measured from the trellis's left edge.
 * Where a column is as wide as a finger, it drops there. Where it is narrower,
 * a touch first brings the fruit over a column and shows where it would rest;
 * a second one drops it, anywhere a finger's width round that column. So no
 * drop is ever let go on less than `FINGER`, and a finger a little off only
 * moves the fruit.
 */
export function touched(x: number, cell: number, cols: number, over: number | null): { readonly col: number; readonly drop: boolean } {
  const col = clamp(Math.floor(x / cell), 0, cols - 1)
  if (cell >= FINGER) return { col, drop: true }
  if (over !== null && Math.abs(x - (over + 0.5) * cell) <= FINGER / 2) return { col: over, drop: true }
  return { col, drop: false }
}

export type Purpose = "play" | "home" | "result"

export function place(w: number, h: number, inset: Insets, cols: number, rows: number, pulls: boolean, purpose: Purpose, card: Card = { w: 300, h: 220, head: 0 }): Layout {
  const pad = clamp(Math.min(w, h) * 0.022, 6, 18)
  const left = inset.left + pad
  const right = w - inset.right - pad
  const top = inset.top + pad * 0.6 + (purpose === "result" ? card.head : 0)
  const bottom = h - inset.bottom - pad
  const W = right - left
  const H = bottom - top
  // Whichever way the frame lies, not what is left under a heading.
  const wide = W > (H + (purpose === "result" ? card.head : 0)) * 1.08
  const home = purpose === "home"
  const up = upOf(purpose)
  const pullH = pulls ? 46 : 0

  if (purpose === "result") {
    // A game is over: trellis and card side by side or one over the other. The animal has what is left.
    const gap = clamp(pad, 7, 16)
    const tall = RAIL + up + TALL + 0.05
    const across = wide ? W - card.w - gap : W
    const down = wide ? H : H - card.h - gap
    const cell = Math.min(across / (cols + FRAME * 2.6), down / (rows + FRAME * 2.4), wide ? 122 : 112)
    const f = cell * FRAME
    const bw = cell * cols
    const bh = cell * rows
    const free = wide ? H - card.h : down - bh - f * 2.4
    const most = Math.min(free / tall, wide ? card.w * 0.27 : W * 0.165, 128)
    const r = most < 24 ? 0 : most
    const total = bw + f * 2.6 + gap + card.w
    const x0 = left + (W - total) / 2
    const bx = wide ? x0 + f * 1.3 : left + (W - bw) / 2
    const spare = Math.max(0, free - r * tall)
    const by = wide ? top + (H - bh - f * 2.4) / 2 + f * 1.4 : top + r * tall + spare / 2 + f * 1.4
    const cx = wide ? x0 + bw + f * 2.6 + gap : left + (W - card.w) / 2
    const cy = wide ? top + r * tall + spare / 2 : bottom - card.h
    const ax = wide ? cx + card.w / 2 : left + Math.max(r * 1.45, W * 0.27)
    const ay = (wide ? cy : by - f * 0.6) - r * (RAIL + up)
    const bubbleX = ax + r * 1.5
    return {
      w,
      h,
      wide,
      board: { x: bx, y: by, w: bw, h: bh },
      cell,
      laneY: by - cell * 0.62,
      animal: { x: ax, y: ay, r },
      bubble: { x: bubbleX, y: ay - r * 1.5, w: Math.max(0, Math.min(right - bubbleX, 340)), h: r * 1.7, tail: "left" },
      pull: null,
      hud: { x: left, y: bottom, w: W, h: 0 },
      horizon: by,
      pad,
      card: { x: cx, y: cy, w: card.w, h: card.h },
    }
  }

  if (!wide) {
    // Under the trellis: the buttons in play, the title's Play and tiles at home.
    const hudH = home ? clamp(H * 0.23, w < 360 ? 176 : 148, 220) : clamp(H * 0.09, 50, 72)
    const headH = home ? clamp(H * 0.13, 58, 130) : 0
    const least = clamp(H * 0.2, 92, 220)
    // On a narrow phone the posts stand at the very edge, if that makes a column as wide as a finger.
    const edge = (w - inset.left - inset.right) / (cols + FRAME * 1.4)
    const across = home ? W / (cols + FRAME * 2.6) : Math.max(W / (cols + FRAME * 2.6), Math.min(FINGER, edge))
    const cell = Math.min(across, (H - hudH - headH - pullH - least - pad) / (rows + FRAME * 2.2), 112)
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
      card: null,
    }
  }

  const f0 = FRAME
  // At home the animals lean over the top, as upright; in play the trellis has the height.
  const over = home ? 2.45 : 1.02
  const share = home ? 0.52 : 0.62
  // In play the animal's side keeps room to speak in.
  const speech = home ? W : W - 2 * (113 + pad * 0.5)
  const cell = Math.min((H - pullH) / (rows + over + f0 * 1.4), Math.min(W * share, speech) / (cols + f0 * 2.6), 122)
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
    card: null,
  }
}
