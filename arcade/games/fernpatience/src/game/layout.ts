// Where everything on the table goes, for any frame. Three arrangements:
//
//   tall   the piles in a row over the columns, the bar with Burr under them
//   side   stock and buttons to the left, homes and Burr to the right, and the
//          columns the whole height between
//
//   tower  the same, with a single pile to each side: homes in one tall stack,
//          Burr on the hill over the buttons, and the widest cards of all
//
// The one that gives the bigger card wins. Nothing scrolls: a column longer
// than its room draws closer together, hidden cards first.

import type { Variant } from "../core/variants.ts"

export type Insets = { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number }
export type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type Layout = {
  readonly side: boolean
  readonly W: number
  readonly H: number
  /** A card. */
  readonly w: number
  readonly h: number
  readonly gap: number
  /** The rank's size, and how much of a covered card shows it whole. */
  readonly index: number
  readonly strip: number
  readonly cols: readonly { readonly x: number; readonly y: number }[]
  /** The lowest a column may reach. */
  readonly floor: number
  readonly stock: Rect | null
  /** The waste's top card. */
  readonly waste: Rect | null
  /** How far each card of a turned three shows, to the left of the one over it. */
  readonly fan: number
  readonly cells: readonly Rect[]
  readonly homes: readonly Rect[]
  /** Where the buttons go: menu, hint, undo. */
  readonly buttons: readonly Rect[]
  /** Burr's spot: the ground line is its bottom. */
  readonly burr: Rect
  /** The finish button. */
  readonly finish: Rect
  /** The game's own small clock, for where the host shows none. */
  readonly clock: Rect
}

export const CLOCK = { w: 54, h: 26 } as const

export const RATIO = 1.42
const BUTTON = 48

/** Of a covered card, what must show: the rank and the suit beside it. */
const indexSize = (w: number) => Math.round(Math.min(w * 0.52, 15 + w * 0.17))
const stripFor = (w: number) => Math.round(indexSize(w) * 0.98 + 1)

/** A fair long column: six hidden and nine open, uncrowded. */
const comfort = (w: number) => w * RATIO + 6 * w * 0.1 + 8 * stripFor(w)

/** `clock`: whether the game shows a clock of its own, and leaves it room. */
export function layoutFor(width: number, height: number, inset: Insets, v: Variant, clock = true): Layout {
  // A frame has no size before its first layout, or while it is hidden: draw as if it were small.
  const W = Math.max(width, inset.left + inset.right + 200)
  const H = Math.max(height, inset.top + inset.bottom + 240)
  const tall = tallLayout(W, H, inset, v, clock)
  if (W - inset.left - inset.right < (H - inset.top - inset.bottom) * 1.02) return tall
  const side = sideLayout(W, H, inset, v)
  const best = side.w >= tall.w * 0.78 ? side : tall
  const tower = towerLayout(W, H, inset, v)
  return tower && tower.w > best.w * 1.06 ? tower : best
}

/** The biggest card up to `wide` whose needs fit `room`. */
function fit(wide: number, room: number, needs: (w: number) => number): number {
  return fitTo(Math.min(wide, 128), room, needs)
}
function fitTo(wide: number, room: number, needs: (w: number) => number): number {
  let w = wide
  while (w > 24 && needs(w) > room) w -= 0.5
  return w
}

function tallLayout(W: number, H: number, inset: Insets, v: Variant, clock: boolean): Layout {
  const pad = Math.max(5, Math.min(14, W * 0.016))
  const left = inset.left + pad
  const right = W - inset.right - pad
  let top = inset.top + Math.max(6, Math.min(14, H * 0.012))
  const bar = Math.max(BUTTON + 10, Math.min(112, H * 0.095))
  const floor = H - inset.bottom - bar
  const n = v.cols
  const gapOf = (w: number) => Math.max(v.cols > 7 ? 3 : 4, w * 0.09)
  let wide = (right - left) / n
  while (wide * n + gapOf(wide) * (n - 1) > right - left) wide -= 0.1
  const w = fit(wide, floor - 6 - top, (x) => x * RATIO + x * 0.16 + comfort(x))
  const gap = gapOf(w)
  // A tall phone gives its spare height to the cards: a larger picture, a larger place to press.
  const spare = floor - 6 - top - (w * RATIO + w * 0.16 + comfort(w))
  const h = w * RATIO + Math.max(0, Math.min(w * 0.2, spare / 3))
  // And some to the thumb: everything lies lower, where a hand that holds the phone can reach it.
  top += Math.max(0, Math.min(H * 0.085, (spare - w * 0.2) * 0.3))
  const total = n * w + (n - 1) * gap
  const x0 = (left + right - total) / 2
  const at = (i: number): Rect => ({ x: x0 + i * (w + gap), y: top, w, h })
  const under = top + h + Math.max(8, w * 0.16)
  const buttonsY = H - inset.bottom - (bar + BUTTON) / 2
  const edge = Math.max(left + 3, Math.min(x0, left + 40))
  const far = Math.min(right - 3, Math.max(x0 + total, right - 40))
  const has = v.draw > 0 || v.family === "spider"
  return {
    side: false,
    W,
    H,
    w,
    h,
    gap,
    index: indexSize(w),
    strip: stripFor(w),
    cols: Array.from({ length: n }, (_, i) => ({ x: x0 + i * (w + gap), y: under })),
    floor: floor - 6,
    stock: has ? at(n - 1) : null,
    waste: v.draw > 0 ? at(n - 2) : null,
    fan: v.draw === 3 ? w * 0.46 : 0,
    cells: Array.from({ length: v.cells }, (_, i) => at(i)),
    homes: [0, 1, 2, 3].map((i) => at(v.cells > 0 ? n - 4 + i : i)),
    buttons: [
      { x: edge, y: buttonsY, w: BUTTON, h: BUTTON },
      { x: far - BUTTON * 2 - 8, y: buttonsY, w: BUTTON, h: BUTTON },
      { x: far - BUTTON, y: buttonsY, w: BUTTON, h: BUTTON },
    ],
    // Burr has the middle of the room between the buttons, less what the clock takes.
    burr: { x: (Math.max(edge + BUTTON + (clock ? 10 + CLOCK.w : 0), Math.min((edge + far - BUTTON - 8) / 2 - bar * 0.6, far - BUTTON * 2 - 8 - bar * 1.2))), y: H - inset.bottom - bar + 2, w: bar * 1.2, h: bar - 6 },
    finish: { x: W / 2 - 105, y: floor - 70, w: 210, h: 56 },
    clock: { x: edge + BUTTON + 5, y: buttonsY + (BUTTON - CLOCK.h) / 2, ...CLOCK },
  }
}

function sideLayout(W: number, H: number, inset: Insets, v: Variant): Layout {
  const pad = Math.max(6, Math.min(16, W * 0.012))
  const left = inset.left + pad
  const right = W - inset.right - pad
  const top = inset.top + Math.max(6, Math.min(18, H * 0.02))
  const floor = H - inset.bottom - Math.max(5, H * 0.012)
  const n = v.cols
  const room = floor - top
  // Two cards each side, or the three buttons, whichever is wider.
  const panelOf = (w: number) => Math.max(2 * w + w * 0.12, BUTTON * 2 + 8)
  const needsWide = (w: number) => 2 * panelOf(w) + n * w + (n - 1) * Math.max(4, w * 0.09) + 2 * w * 0.3
  let wide = (right - left) / n
  while (needsWide(wide) > right - left) wide -= 0.25
  // The panels hold two rows of cards; on the left the buttons under them, on the right Burr.
  const panelTall = (w: number) => (v.cells > 0 || v.draw === 3 ? 2 : 1) * w * RATIO + w * 0.12 + 2 * BUTTON + 26
  const w = fit(wide, room, (x) => Math.max(comfort(x), panelTall(x), 2 * x * RATIO + x * 0.12 + 56))
  const h = w * RATIO
  const gap = Math.max(4, w * 0.09)
  const near = w * 0.12
  const panel = panelOf(w)
  const columns = n * w + (n - 1) * gap
  const spare = (right - left - 2 * panel - columns) / 2
  const aisle = Math.min(spare, w * 0.6)
  const x0 = (left + right - columns) / 2
  const lx = x0 - aisle - panel
  const rx = x0 + columns + aisle
  const lc = lx + (panel - (2 * w + near)) / 2
  const rc = rx + (panel - (2 * w + near)) / 2
  const two = (x: number, i: number): Rect => ({ x: x + (i % 2) * (w + near), y: top + Math.floor(i / 2) * (h + near), w, h })
  const has = v.draw > 0 || v.family === "spider"
  const by = floor - BUTTON - 2
  const bx = lx + (panel - (BUTTON * 2 + 8)) / 2
  // Room for three in a row? Then a row; else two and one over them.
  const row = panel >= BUTTON * 3 + 16
  const rowX = lx + (panel - (BUTTON * 3 + 16)) / 2
  const homesEnd = top + 2 * h + near
  const burrH = Math.min(150, floor - homesEnd - 6, panel * 0.8)
  return {
    side: true,
    W,
    H,
    w,
    h,
    gap,
    index: indexSize(w),
    strip: stripFor(w),
    cols: Array.from({ length: n }, (_, i) => ({ x: x0 + i * (w + gap), y: top })),
    floor,
    stock: has ? two(lc, 0) : null,
    waste: v.draw > 0 ? (v.draw === 3 ? { x: lc + w * 0.92, y: top + h + near, w, h } : two(lc, 1)) : null,
    fan: v.draw === 3 ? w * 0.46 : 0,
    cells: Array.from({ length: v.cells }, (_, i) => two(lc, i)),
    homes: [0, 1, 2, 3].map((i) => two(rc, i)),
    buttons: row
      ? [0, 1, 2].map((i) => ({ x: rowX + i * (BUTTON + 8), y: by, w: BUTTON, h: BUTTON }))
      : [
          { x: bx, y: by, w: BUTTON, h: BUTTON },
          { x: bx + BUTTON + 8, y: by - BUTTON - 8, w: BUTTON, h: BUTTON },
          { x: bx + BUTTON + 8, y: by, w: BUTTON, h: BUTTON },
        ],
    burr: { x: rx + panel / 2 - burrH * 0.6, y: floor - burrH, w: burrH * 1.2, h: burrH },
    finish: { x: W / 2 - 105, y: floor - 64, w: 210, h: 56 },
    clock: { x: row ? rowX : bx, y: row ? by - CLOCK.h - 6 : by - BUTTON - 8 + (BUTTON - CLOCK.h) / 2, ...CLOCK, w: row ? CLOCK.w : BUTTON },
  }
}

/** Room for one pile each side, where the frame is tall enough to stack them; null where it is not. */
function towerLayout(W: number, H: number, inset: Insets, v: Variant): Layout | null {
  if (v.cells > 0) return null
  const pad = Math.max(10, Math.min(24, W * 0.016))
  const left = inset.left + pad
  const right = W - inset.right - pad
  const top = inset.top + Math.max(8, Math.min(18, H * 0.02))
  const floor = H - inset.bottom - Math.max(6, H * 0.012)
  const room = floor - top
  const n = v.cols
  const near = (w: number) => w * 0.1
  const fan = v.draw === 3 ? 0.46 : 0
  const panel = (w: number) => Math.max(w * (1 + 2 * fan), BUTTON * 2 + 8)
  const gapOf = (w: number) => Math.max(4, w * 0.09)
  // Side by side: the stock's panel, the columns and the homes, with an aisle between each.
  const across = (w: number) => panel(w) + n * w + (n - 1) * gapOf(w) + w + 2 * w * 0.28
  let wide = (right - left) / n
  while (across(wide) > right - left) wide -= 0.25
  const BURR = 78
  const w = Math.min(
    150,
    fitTo(wide, room, (x) => Math.max(comfort(x), 4 * x * RATIO + 3 * near(x), (v.draw > 0 ? 2 : 1) * (x * RATIO + near(x)) + BURR + 2 * BUTTON + 22)),
  )
  if (w < 70) return null
  const h = w * RATIO
  const gap = gapOf(w)
  const aisle = w * 0.28 + Math.min(w * 0.3, (right - left - across(w)) / 4)
  const total = panel(w) + aisle + n * w + (n - 1) * gap + aisle + w
  const lx = (left + right - total) / 2
  const x0 = lx + panel(w) + aisle
  const rx = x0 + n * w + (n - 1) * gap + aisle
  const pile = (x: number, i: number): Rect => ({ x, y: top + i * (h + near(w)), w, h })
  const by = floor - BUTTON - 2
  const bx = lx + (panel(w) - (BUTTON * 2 + 8)) / 2
  const lowest = top + (v.draw > 0 ? 2 : 1) * (h + near(w))
  const burrH = Math.min(128, panel(w) / 1.2, by - BUTTON - 16 - lowest)
  return {
    side: true,
    W,
    H,
    w,
    h,
    gap,
    index: indexSize(w),
    strip: stripFor(w),
    cols: Array.from({ length: n }, (_, i) => ({ x: x0 + i * (w + gap), y: top })),
    floor,
    stock: v.draw > 0 || v.family === "spider" ? pile(lx + (panel(w) - w) / 2, 0) : null,
    waste: v.draw > 0 ? pile(lx + panel(w) - w - (panel(w) - w * (1 + 2 * fan)) / 2, 1) : null,
    fan: fan * w,
    cells: [],
    homes: [0, 1, 2, 3].map((i) => pile(rx, i)),
    buttons: [
      { x: bx, y: by, w: BUTTON, h: BUTTON },
      { x: bx + BUTTON + 8, y: by - BUTTON - 8, w: BUTTON, h: BUTTON },
      { x: bx + BUTTON + 8, y: by, w: BUTTON, h: BUTTON },
    ],
    burr: { x: lx + panel(w) / 2 - burrH * 0.6, y: by - BUTTON - 12 - burrH, w: burrH * 1.2, h: burrH },
    finish: { x: W / 2 - 105, y: floor - 64, w: 210, h: 56 },
    // Beside the hint, over the menu: the one corner the three buttons leave free.
    clock: { x: bx, y: by - BUTTON - 8 + (BUTTON - CLOCK.h) / 2, ...CLOCK, w: BUTTON },
  }
}

/** How far down its column each card lies, drawn together as far as it must be. */
export function columnOffsets(l: Layout, count: number, down: number): number[] {
  const room = l.floor - (l.cols[0]?.y ?? 0) - l.h
  const under = Math.min(down, Math.max(0, count - 1))
  const open = Math.max(0, count - 1 - under)
  let a = Math.max(4, l.w * 0.1)
  // A tall table spreads its open cards, so each is a larger place to press: as far
  // as a common long column (six hidden, nine open) still fits. Then down to the
  // bare strip when there is no room.
  let b = Math.max(l.strip * 1.3, Math.min(l.strip * 1.9, (room - 6 * a) / 8))
  const needs = () => under * a + open * b
  if (needs() > room) b = Math.max(l.strip, open > 0 ? (room - under * a) / open : b)
  if (needs() > room) a = Math.max(2.5, under > 0 ? (room - open * b) / under : a)
  if (needs() > room) b = Math.max(6, open > 0 ? (room - under * a) / open : b)
  const out: number[] = []
  let y = 0
  for (let i = 0; i < count; i++) {
    out.push(y)
    y += i < under ? a : b
  }
  return out
}
