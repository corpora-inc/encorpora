// Where everything is, for any frame. Pure, so a test can try every size.
//
// Tall frames: the lark and its words on top, the board, the number pad, the
// tools, down where a thumb is. Wide frames: the board as tall as the frame
// allows, and the rest beside it.
//
// The one thing that cannot be 44 px is a square of a 9x9 board on a phone.
// The board there takes every px of the frame's width (or height), and
// core/pick.ts makes up for the rest. Every button is 44 px or more, always.

import type { Size } from "../core/shape.ts"

export type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type Insets = { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number }
export type Board = { readonly x: number; readonly y: number; readonly cell: number; readonly n: Size; readonly size: number; readonly edge: number }

export type PlayLayout = {
  readonly wide: boolean
  readonly board: Board
  readonly menu: Rect
  readonly clock: Rect | null
  /** The lark's feet and its height. */
  readonly lark: { readonly x: number; readonly y: number; readonly s: number }
  readonly bubble: Rect
  /** The keys 1 to n, in order. */
  readonly keys: readonly Rect[]
  readonly erase: Rect
  readonly undo: Rect
  readonly notes: Rect
  readonly hint: Rect
}

export const MIN = 44
/** The largest a square is worth making. */
const MAX_CELL: Readonly<Record<Size, number>> = { 4: 132, 6: 108, 9: 84 }
/** Beside its keys, on a wide frame, a small board may be larger. */
const MAX_WIDE: Readonly<Record<Size, number>> = { 4: 168, 6: 122, 9: 90 }
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const rect = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h })
/** The frame round the squares. */
const edgeOf = (short: number) => clamp(short * 0.018, 5, 16)

/** The words stop short of whatever stands beside them. On a small frame that is not the clock: it steps aside while they are said. */
const beside = (b: Rect, ...others: (Rect | null)[]): Rect => {
  let right = b.x + b.w
  for (const o of others) if (o && o.y < b.y + b.h + 3 && o.y + o.h > b.y - 3) right = Math.min(right, o.x - 6)
  return rect(b.x, b.y, right - b.x, b.h)
}

/** `count` boxes of one row, `gap` apart. */
const row = (x: number, y: number, w: number, h: number, count: number, gap: number): Rect[] => {
  const each = (w - gap * (count - 1)) / count
  return Array.from({ length: count }, (_, i) => rect(x + i * (each + gap), y, each, h))
}

export function playLayout(w: number, h: number, inset: Insets, n: Size, clock: boolean): PlayLayout {
  const X = inset.left
  const Y = inset.top
  const W = w - inset.left - inset.right
  const H = h - inset.top - inset.bottom
  return W > H * 1.08 ? wideLayout(X, Y, W, H, n, clock) : tallLayout(X, Y, W, H, n, clock)
}

function tallLayout(X: number, Y: number, W: number, H: number, n: Size, clock: boolean): PlayLayout {
  const edge = edgeOf(Math.min(W, H))
  const rows = n === 4 ? 1 : 2
  const gap = clamp(H * 0.009, 5, 12)
  const least = 48 + rows * 50 + (rows - 1) * gap + 46 + gap * 4
  const size = Math.min(W - 2 * edge, H - least - 2 * edge, MAX_CELL[n] * n)
  const cell = size / n
  // What is left over goes to bigger keys, then to the lark's garden.
  let spare = H - least - 2 * edge - size
  const key = 50 + clamp(spare * 0.3, 0, 30 / rows + 10)
  spare -= (key - 50) * rows
  const tool = 46 + clamp(spare * 0.16, 0, 18)
  spare -= tool - 46
  const top = 48 + clamp(spare * 0.66, 0, 170)
  spare -= top - 48
  // The rest is air: under the tools a little more than between.
  const air = Math.max(0, spare) / 4
  let y = Y + gap * 0.6 + air * 0.4
  const topY = y
  y += top + gap * 0.4
  const board: Board = { x: X + (W - size) / 2, y: y + edge, cell, n, size, edge }
  y += size + 2 * edge + gap + air
  const padW = Math.min(W - 2 * Math.max(6, edge), 620, Math.max(size, 420))
  const padX = X + (W - padW) / 2
  const kgap = clamp(padW * 0.016, 5, 10)
  let keys: Rect[]
  let erase: Rect
  if (n === 4) {
    const r = row(padX, y, padW, key, 5, kgap)
    keys = r.slice(0, 4)
    erase = r[4] as Rect
    y += key
  } else {
    const across = n === 6 ? 4 : 5
    const a = row(padX, y, padW, key, across, kgap)
    const b = row(padX, y + key + kgap, padW, key, across, kgap)
    if (n === 6) {
      keys = [...a.slice(0, 3), ...b.slice(0, 3)]
      const e = a[3] as Rect
      erase = rect(e.x, e.y, e.w, key * 2 + kgap)
    } else {
      keys = [...a, ...b.slice(0, 4)]
      erase = b[4] as Rect
    }
    y += key * 2 + kgap
  }
  y += gap
  const tools = row(padX, y, padW, tool, 3, kgap)
  const s = clamp(top * 0.98, 46, 168)
  const barX = X + Math.max(6, edge)
  const barW = W - 2 * Math.max(6, edge)
  const menu = rect(barX, topY, MIN + 2, MIN + 2)
  const time = clock ? rect(barX + barW - 58, topY + 6, 58, 32) : null
  // A tall top gives the lark the frame to perch on and the words a place beside its head.
  const roomy = top > 92
  const larkX = roomy ? Math.max(barX + s * 0.5, barX + MIN + 2 + s * 0.42) : menu.x + menu.w + 4 + s * 0.42
  const bx = larkX + s * (roomy ? 0.52 : 0.5)
  const right = barX + barW
  const bh = clamp(top - (roomy ? 34 : 2), 46, 78)
  const bw = Math.min(right - bx, 420)
  return {
    wide: false,
    board,
    menu,
    clock: time,
    lark: { x: larkX, y: board.y - edge + 1, s },
    bubble: beside(rect(bx, roomy ? board.y - edge - bh - Math.max(8, (top - bh) * 0.35) : topY, bw, bh), roomy ? time : null),
    keys,
    erase,
    undo: tools[0] as Rect,
    notes: tools[1] as Rect,
    hint: tools[2] as Rect,
  }
}

function wideLayout(X: number, Y: number, W: number, H: number, n: Size, clock: boolean): PlayLayout {
  const edge = edgeOf(Math.min(W, H))
  // A phone on its side: every px of its short side goes to the squares.
  const pad = H < 430 ? 2 : clamp(H * 0.02, 5, 28)
  const gap = clamp(H * 0.014, 5, 14)
  const size = Math.min(H - 2 * (edge + pad), W * 0.6, MAX_WIDE[n] * n)
  const cell = size / n
  const outer = size + 2 * edge
  const between = clamp(W * 0.03, 8, 56)
  const panelW = Math.min(W - outer - between - 2 * pad, 440)
  const left = X + (W - outer - between - panelW) / 2
  const board: Board = { x: left + edge, y: Y + (H - size) / 2, cell, n, size, edge }
  const px = left + outer + between
  const panelH = Math.min(H - 2 * pad, Math.max(outer, 480), 720)
  const py = Y + (H - panelH) / 2
  const across = n === 4 ? 2 : 3
  const down = n === 9 ? 3 : 2
  const low = panelH < 430
  const top = low ? 50 : clamp(panelH * 0.27, 110, 190)
  const menu = rect(px + panelW - MIN - 2, py, MIN + 2, MIN + 2)
  const time = clock ? rect(menu.x - 64, py + 7, 58, 32) : null
  const s = low ? 50 : Math.min(top * 0.92, 160)
  const larkX = px + s * 0.45
  const bx = larkX + s * 0.5
  const bubbleRight = px + panelW
  const bh = low ? 50 : 72
  const bubble = beside(rect(bx, low ? py : py + top - bh - 12, bubbleRight - bx, bh), menu, low ? null : time)
  const y = py + top + gap
  const rest = panelH - top - gap
  let keysX = px
  let keysW = panelW
  let keyH: number
  let tools: Rect[]
  if (low) {
    // Tools stand in a column beside the numbers: two by two where that keeps them 44 px.
    const toolGap = 5
    const four = (rest - toolGap * 3) / 4 >= MIN
    const tw = clamp(panelW * 0.22, 50, 84)
    const cols = four ? 1 : 2
    const lines = four ? 4 : 2
    const each = (rest - toolGap * (lines - 1)) / lines
    const colW = cols * tw + (cols - 1) * toolGap
    keysW = panelW - colW - gap - 2
    tools = Array.from({ length: 4 }, (_, i) => rect(px + keysW + gap + 2 + (i % cols) * (tw + toolGap), y + Math.floor(i / cols) * (each + toolGap), tw, each))
    keyH = (rest - gap * (down - 1)) / down
  } else {
    const th = clamp(rest * 0.17, 54, 68)
    keyH = Math.min((rest - th - gap * 1.6 - gap * (down - 1)) / down, 104)
    tools = row(px, y + keyH * down + gap * (down - 1) + gap * 1.6, panelW, th, 4, gap)
  }
  const keyW = Math.min((keysW - gap * (across - 1)) / across, 150)
  keysX += (keysW - keyW * across - gap * (across - 1)) / 2
  const keys = Array.from({ length: n }, (_, i) => rect(keysX + (i % across) * (keyW + gap), y + Math.floor(i / across) * (keyH + gap), keyW, keyH))
  return {
    wide: true,
    board,
    menu,
    clock: time,
    lark: { x: larkX, y: py + top - (low ? 1 : 0), s },
    bubble,
    keys,
    undo: tools[0] as Rect,
    erase: tools[1] as Rect,
    notes: tools[2] as Rect,
    hint: tools[3] as Rect,
  }
}

export type HomeLayout = { readonly wide: boolean; readonly logo: Rect; readonly board: Board; readonly lark: { readonly x: number; readonly y: number; readonly s: number }; readonly play: Rect; readonly sizes: Rect; readonly tiles: Rect; readonly badge: Rect }

export function homeLayout(w: number, h: number, inset: Insets, n: Size): HomeLayout {
  const X = inset.left
  const Y = inset.top
  const W = w - inset.left - inset.right
  const H = h - inset.top - inset.bottom
  const edge = edgeOf(Math.min(W, H))
  const pad = clamp(Math.min(W, H) * 0.025, 6, 28)
  if (W > H * 1.08) {
    const size = Math.min(H - 2 * (edge + pad) - H * (H < 430 ? 0.15 : 0.12), W * 0.48, 600)
    const colW = Math.min(W - size - 2 * edge - pad * 4, 460)
    const total = size + 2 * edge + colW + pad * 3
    const x = X + (W - total) / 2
    const bx = x + colW + pad * 3 + edge
    const tilesH = clamp(H * 0.24, 66, 92)
    const playH = clamp(H * 0.24, 56, 84)
    const sizesH = clamp(H * 0.16, 46, 60)
    const logoH = clamp(H * 0.24, 46, 130)
    const gap = clamp((H - pad * 2 - tilesH - playH - sizesH - logoH) / 3, 4, 26)
    let y = Y + (H - tilesH - playH - sizesH - logoH - gap * 3) / 2
    const logo = rect(x, y, colW, logoH)
    y += logoH + gap
    const play = rect(x, y, colW, playH)
    y += playH + gap
    const sizes = rect(x, y, colW, sizesH)
    y += sizesH + gap
    const s = clamp(size * 0.34, 74, 190)
    // The bird stands on the frame with its whole head in sight.
    const by = H < 430 ? Y + H - size - edge - pad : Y + (H - size) / 2 + H * 0.055
    return { wide: true, logo, play, sizes, tiles: rect(x, y, colW, tilesH), board: { x: bx, y: by, cell: size / n, n, size, edge }, lark: { x: bx + size * 0.76, y: by - edge + 1, s: Math.min(s, (by - edge - Y) * 0.94) }, badge: rect(0, 0, 0, 0) }
  }
  const logoH = clamp(H * 0.11, 50, 118)
  const tilesH = clamp(H * 0.13, 70, 98)
  const playH = clamp(H * 0.105, 60, 88)
  const sizesH = clamp(H * 0.08, 46, 62)
  const gap = clamp(H * 0.014, 5, 20)
  const colW = Math.min(W - pad * 2, 560)
  const x = X + (W - colW) / 2
  const perch = clamp(H * 0.09, 50, 104)
  const room = H - logoH - tilesH - playH - sizesH - gap * 5 - perch - pad
  const size = Math.min(W * 0.84, room - 2 * edge, 560)
  const slack = Math.max(0, room - size - 2 * edge)
  let y = Y + gap + slack * 0.2
  const logo = rect(x, y, colW, logoH)
  y += logoH + perch + slack * 0.25
  const board: Board = { x: X + (W - size) / 2, y: y + edge, cell: size / n, n, size, edge }
  y += size + 2 * edge + gap * 2 + slack * 0.3
  const play = rect(x, y, colW, playH)
  y += playH + gap
  const sizes = rect(x, y, colW, sizesH)
  y += sizesH + gap
  return { wide: false, logo, board, lark: { x: board.x + size * 0.74, y: board.y - edge + 1, s: perch * 1.22 }, play, sizes, tiles: rect(x, y, colW, tilesH), badge: rect(0, 0, 0, 0) }
}

/** The room a bird `s` tall takes, standing at x, y: its wings, its tail and the longest beak. */
export const birdBox = (x: number, y: number, s: number): Rect => rect(x - s * 0.62, y - s * 1.08, s * 1.24, s * 1.1)
const meet = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
/** Of the places a bird could stand on a shelf, those where it covers no words. */
export const clearPerches = <T extends { readonly x: number; readonly y: number }>(spots: readonly T[], s: number, words: readonly Rect[]): T[] => spots.filter((p) => !words.some((w) => meet(birdBox(p.x, p.y, s), w)))
