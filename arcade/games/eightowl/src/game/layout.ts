// Where everything stands, for any frame. Pure, so a test can try them all.

import { type Box, type HandLayout, layHand, type Spot } from "../card-table/index.ts"

export const RATIO = 1.4
/** The corner of a card that shows however it is covered: the number, the mark and the disc stand in it (`cards.ts`). */
export const CORNER = { w: 0.54, h: 0.6 } as const
export type Room = { readonly w: number; readonly h: number; readonly inset: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number } }
export type Layout = {
  readonly wide: boolean
  readonly bar: Box
  readonly table: Box
  readonly owls: readonly { readonly x: number; readonly y: number; readonly r: number }[]
  /** How wide a place each owl has at the table: what stands over one stays inside it. */
  readonly place: number
  readonly stock: Spot
  readonly pile: Spot
  /** The cards face up beside the stock. */
  readonly open: readonly Spot[]
  /** Where the suit to match is shown, beside the pile. */
  readonly sign: { readonly x: number; readonly y: number; readonly r: number }
  readonly handRoom: Box
  readonly hand: HandLayout
  /** The four suits to name one from. */
  readonly names: readonly Box[]
}

export function layout({ w, h, inset }: Room, owls: number, cards: number, open = 0): Layout {
  const x = inset.left + 6
  const y = inset.top + 4
  const W = w - inset.left - inset.right - 12
  const H = h - inset.top - inset.bottom - 8
  const wide = W > H * 1.12
  const bar: Box = { x, y, w: wide ? Math.min(330, Math.max(280, W * 0.32)) : W, h: 50 }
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
  const short = wide && H < 440
  const r = Math.min(owlH * (short ? 0.32 : 0.36), each * 0.3)
  const mid = owlX + owlW / 2
  const seats = Array.from({ length: owls }, (_, i) => ({ x: mid + (i - (owls - 1) / 2) * each, y: short ? top + owlH - r * 1.02 + 4 : top + owlH * 0.67, r }))

  const table: Box = { x: x + W / 2 - Math.min(W, 720) / 2, y: top + owlH, w: Math.min(W, 720), h: midH }
  const cy = table.y + midH / 2
  const cx = x + W / 2
  // In a row: the stock, what lies open beside it, the pile, and the suit to match. Each big enough to touch.
  const cw = Math.min(118, (midH - 10) / RATIO, W * (open > 0 ? 0.215 : 0.24))
  const small = Math.max(cw * (open > 0 ? 0.84 : 0.92), 45)
  const gap = open > 0 ? Math.min(cw * 0.3, (W - small * (open + 1) - cw * 1.76) / (open + 2)) : cw * 0.62
  const signR = Math.min(cw * (open > 0 ? 0.36 : 0.42), 44)
  const row = open > 0 ? small * (open + 1) + cw + signR * 2 + gap * (open + 2) : 0
  const left = cx - row / 2
  const stock: Spot = { x: open > 0 ? left + small / 2 : cx - cw - gap, y: cy, w: small, turn: 0, up: false }
  const lies = Array.from({ length: open }, (_, i): Spot => ({ x: stock.x + (i + 1) * (small + gap * 0.7), y: cy, w: small, turn: 0, up: true }))
  const pile: Spot = { x: open > 0 ? stock.x + open * (small + gap * 0.7) + small / 2 + gap * 1.6 + cw / 2 : cx, y: cy, w: cw, turn: 0, up: true }
  const size = Math.min(104, (table.w - 32) / 4, midH - 4)
  // Five cards' room at the least, so what is left does not swell as the hand empties.
  const spec = { ratio: RATIO, most: Math.max(124, Math.min(152, H * 0.18)), least: 46, touch: 46, lift: 0.11, corner: CORNER }
  const five = layHand(5, handRoom, spec)
  const names = [0, 1, 2, 3].map((i): Box => ({ x: cx + (i - 2) * (size + 8) + 4, y: cy - size / 2, w: size, h: size }))
  return {
    wide,
    bar,
    table,
    owls: seats,
    place: each,
    stock,
    pile,
    open: lies,
    sign: { x: pile.x + cw / 2 + gap * 0.8 + signR, y: cy, r: signR },
    handRoom,
    hand: cards === 5 ? five : layHand(cards, handRoom, cards < 5 ? { ...spec, most: five.w } : spec),
    names,
  }
}
/**
 * Where something new is shown: `u` is the size it is drawn by, `y` its middle
 * (it reaches 1.05 u above and 1.22 u below), then the words, then the button.
 * All of it inside the safe area, one under the other, on a phone on its side too.
 */
export function introRoom({ w, h, inset }: Room): { readonly x: number; readonly y: number; readonly u: number; readonly px: number; readonly words: number; readonly button: { readonly y: number; readonly r: number } } {
  const W = w - inset.left - inset.right
  const H = h - inset.top - inset.bottom
  const px = Math.min(30, W * 0.075, H * 0.085)
  const r = 22
  const rest = px * 1.3 + r * 2 + 16
  const u = Math.min(W * 0.26, 150, (H - rest - 16) / 2.27)
  const y = inset.top + (H - rest - u * 2.27) / 2 + u * 1.05
  const words = y + u * 1.22 + px * 0.75
  return { x: inset.left + W / 2, y, u, px, words, button: { y: words + px * 0.6 + 12 + r, r } }
}
/** The size of what an owl says. */
export const sayPx = (room: Room): number => (room.h - room.inset.top - room.inset.bottom < 440 && room.w > room.h ? 12.5 : room.w < 360 ? 14 : 16)
/** Half the height of its words, and of a wish, whose cards are `wishCard` wide. */
export const sayHalf = (px: number, wish: boolean): number => (wish ? (wishCard(px) * RATIO + 7) / 2 : px * 0.95)
export const wishCard = (px: number): number => px * 1.25
/** The tail of a wish, that points to who is asking. */
export const TAIL = 7
/**
 * The middle of what stands over an owl, `half` as wide and `tall` as high: clear
 * of its hat where there is room, of its face always, and of the bar. `within`: it
 * keeps to its own place, and reaches over nobody else.
 */
export function sayAt(at: Layout, room: Room, i: number, half: number, tall: number, within = false): { readonly x: number; readonly y: number } {
  const o = at.owls[i] as Layout["owls"][number]
  const left = room.inset.left + 3 + (at.wide ? at.bar.x - room.inset.left + at.bar.w : 0)
  const right = room.w - room.inset.right - 3
  const x = Math.max(left + half, Math.min(right - half, o.x))
  const top = (at.wide ? room.inset.top : at.bar.y + at.bar.h) + tall + 1
  // Over the hat, or as high as there is room for, and never lower than its brow.
  const y = Math.min(o.y - o.r * 0.76 - tall, Math.max(top, o.y - o.r * 1.34 - tall - (within ? TAIL : 0)))
  return { x, y }
}
/** Whether a wish's words fit beside its cards, over its own owl alone. */
export const fitsPlace = (at: Layout, half: number): boolean => half * 2 <= at.place - 2
export const spotBox = (s: Spot): Box => ({ x: s.x - s.w / 2, y: s.y - (s.w * RATIO) / 2, w: s.w, h: s.w * RATIO })
