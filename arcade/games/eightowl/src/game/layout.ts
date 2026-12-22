// Where everything stands, for any frame. Pure, so a test can try them all.

import { type Box, type HandLayout, layHand, type Spot } from "../card-table/index.ts"

export const RATIO = 1.4
export type Room = { readonly w: number; readonly h: number; readonly inset: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number } }
export type Layout = {
  readonly wide: boolean
  readonly bar: Box
  readonly table: Box
  readonly owls: readonly { readonly x: number; readonly y: number; readonly r: number }[]
  readonly stock: Spot
  readonly pile: Spot
  /** Where the suit to match is shown, beside the pile. */
  readonly sign: { readonly x: number; readonly y: number; readonly r: number }
  readonly handRoom: Box
  readonly hand: HandLayout
  /** The four suits to name one from. */
  readonly names: readonly Box[]
}

export function layout({ w, h, inset }: Room, owls: number, cards: number): Layout {
  const x = inset.left + 6
  const y = inset.top + 4
  const W = w - inset.left - inset.right - 12
  const H = h - inset.top - inset.bottom - 8
  const wide = W > H * 1.12
  const bar: Box = { x, y, w: wide ? Math.min(330, Math.max(226, W * 0.3)) : W, h: 50 }
  // A wide frame has the owls beside the bar; a tall one under it.
  const top = wide ? y : y + bar.h + 4
  const free = y + H - top
  const owlH = Math.min(190, Math.max(66, free * (wide ? 0.26 : 0.21)))
  const midH = Math.min(260, Math.max(70, free * 0.29))
  const handRoom: Box = { x: x + Math.max(0, (W - 980) / 2), y: top + owlH + midH + 4, w: Math.min(W, 980), h: free - owlH - midH - 4 }

  const owlX = wide ? x + bar.w : x
  const owlW = wide ? W - bar.w * (W < 900 ? 1 : 2) : W
  const each = Math.min(owlW / owls, 300)
  // Room over the head for tufts and hats.
  const r = Math.min(owlH * 0.36, each * 0.3)
  const mid = owlX + owlW / 2
  const seats = Array.from({ length: owls }, (_, i) => ({ x: mid + (i - (owls - 1) / 2) * each, y: top + owlH * 0.58, r }))

  const table: Box = { x: x + W / 2 - Math.min(W, 720) / 2, y: top + owlH, w: Math.min(W, 720), h: midH }
  const cw = Math.min(118, (midH - 10) / RATIO, W * 0.24)
  const cy = table.y + midH / 2
  const cx = x + W / 2
  const gap = cw * 0.62
  const pile: Spot = { x: cx, y: cy, w: cw, turn: 0, up: true }
  const stock: Spot = { x: cx - cw - gap, y: cy, w: cw * 0.92, turn: 0, up: false }
  const signR = Math.min(cw * 0.42, 44)
  const size = Math.min(104, (table.w - 32) / 4, midH - 4)
  // Five cards' room at the least, so what is left does not swell as the hand empties.
  const spec = { ratio: RATIO, most: Math.max(124, Math.min(152, H * 0.18)), least: 46, touch: 46, lift: 0.11 }
  const five = layHand(5, handRoom, spec)
  const names = [0, 1, 2, 3].map((i): Box => ({ x: cx + (i - 2) * (size + 8) + 4, y: cy - size / 2, w: size, h: size }))
  return {
    wide,
    bar,
    table,
    owls: seats,
    stock,
    pile,
    sign: { x: cx + cw / 2 + gap * 0.8 + signR, y: cy, r: signR },
    handRoom,
    hand: cards === 5 ? five : layHand(cards, handRoom, cards < 5 ? { ...spec, most: five.w } : spec),
    names,
  }
}
export const spotBox = (s: Spot): Box => ({ x: s.x - s.w / 2, y: s.y - (s.w * RATIO) / 2, w: s.w, h: s.w * RATIO })
