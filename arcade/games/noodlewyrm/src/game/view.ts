// Where things are: the bowl, the four pads and the guest's wish in any frame;
// and the wyrm's body as one line of points, smooth between two steps.

import type { Insets, Rect } from "../../../../parts/shell/index.ts"
import { isWide } from "../../../../parts/shell/index.ts"
import { SIZE } from "../core/gardens.ts"
import type { Dir, Run } from "../core/run.ts"
import type { P } from "./art.ts"

/** The rim's thickness, in cells. */
export const RIM = 0.44
/** Points of the body to a cell. */
export const PER = 5

export type Field = { readonly x: number; readonly y: number; readonly c: number }
export type View = { readonly wide: boolean; readonly bar: Rect; readonly strip: Rect; readonly field: Field; /** Up, right, down, left. */ readonly pads: readonly Rect[]; readonly wish: Rect }

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
/** The soup's corner and its cell, for a bowl `outer` across. */
const bowl = (x: number, y: number, outer: number): Field => {
  const c = outer / (SIZE + RIM * 2)
  return { x: x + c * RIM, y: y + c * RIM, c }
}
const cross = (cx: number, cy: number, s: number): Rect[] => [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => ({ x: cx + (dx as number) * s - s / 2, y: cy + (dy as number) * s - s / 2, w: s, h: s }))

export function playView(w: number, h: number, inset: Insets): View {
  const [x0, y0, W, H] = [inset.left, inset.top, w - inset.left - inset.right, h - inset.top - inset.bottom]
  if (isWide(w, h, inset)) {
    const col = clamp(W * 0.2, 112, 250)
    const outer = Math.min(H - 14, W - col - 3 * 48 - 24)
    const rest = W - col - outer
    const s = clamp((rest - 22) / 3, 46, 96)
    const bar = { x: x0 + 8, y: y0 + 8, w: col - 14, h: H - 16 }
    const side = Math.min(col - 16, H * 0.44, 210)
    return {
      wide: true,
      bar,
      strip: bar,
      field: bowl(x0 + col, y0 + (H - outer) / 2 - 1, outer),
      pads: cross(x0 + col + outer + rest / 2 + 2, y0 + H - s * 1.5 - Math.max(8, (H - s * 3) * 0.36), s),
      wish: { x: x0 + 8, y: y0 + H - side - 10, w: side, h: side },
    }
  }
  const barH = clamp(H * 0.115, 62, 104)
  const room = H - barH - 6
  const outer = Math.min(W - 10, room - 3 * 48 - 10)
  const rest = room - outer
  const s = clamp((rest - 12) / 3, 48, 92)
  const wide = Math.min(210, Math.max(128, W * 0.42))
  return {
    wide: false,
    bar: { x: x0 + 7, y: y0 + 4, w: W - wide - 18, h: barH - 6 },
    strip: { x: x0 + 7, y: y0 + H - 10, w: W - 14, h: 6 },
    field: bowl(x0 + (W - outer) / 2, y0 + barH, outer),
    pads: cross(x0 + W / 2, y0 + barH + outer + rest / 2 + 1, s),
    wish: { x: x0 + W - wide - 6, y: y0 + 4, w: wide, h: barH - 8 },
  }
}
/** The bowl on the title, in its room. */
export function titleField(area: Rect): Field {
  const outer = Math.max(60, Math.min(area.w, area.h))
  return bowl(area.x + (area.w - outer) / 2, area.y + (area.h - outer) / 2, outer)
}

export const VEC: Readonly<Record<Dir, P>> = { 0: { x: 0, y: -1 }, 1: { x: 1, y: 0 }, 2: { x: 0, y: 1 }, 3: { x: -1, y: 0 } }

/** A stretch of the body that lies in one piece on the soup: from which point, and where. */
export type Stretch = { readonly from: number; readonly pts: P[] }
export type Line = { readonly head: P; readonly total: number; readonly stretches: readonly Stretch[] }

/**
 * The body between two steps, in cells from the soup's corner. `t` is how far
 * the last step is drawn, 0 to 1; `grew`: its tail stayed where it was.
 */
export function lineOf(run: Pick<Run, "body" | "moves" | "beside">, t: number, grew: boolean): Line {
  const n = run.body.length
  // Where each cell is, walking back from the head as if the soup had no edge; it starts again behind a whirl.
  const at: P[] = []
  const jump: boolean[] = []
  for (let i = 0; i <= n; i++) {
    const cell = run.body[i]
    const last = at[i - 1]
    const v = VEC[(run.moves[Math.max(0, i - 1)] ?? 1) as Dir]
    if (!last) {
      at.push(centre(cell as number))
      continue
    }
    const joined = cell === undefined || run.beside(cell, run.moves[i - 1] as Dir) === run.body[i - 1]
    jump.push(!joined)
    at.push(joined ? { x: last.x - v.x, y: last.y - v.y } : centre(cell))
  }
  const s0 = 1 - t
  const s1 = n - 1 + (grew ? 0 : 1 - t)
  const total = Math.max(2, Math.round((s1 - s0) * PER) + 1)
  const straight = (s: number): P => {
    const i = Math.min(n - 1, Math.floor(s))
    const u = s - i
    const [a, b] = [at[i] as P, at[i + 1] as P]
    if (jump[i]) {
      const v = VEC[run.moves[i] as Dir]
      return u < 0.5 ? { x: a.x - v.x * u, y: a.y - v.y * u } : { x: b.x + v.x * (1 - u), y: b.y + v.y * (1 - u) }
    }
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }
  }
  const point = (s: number): P => {
    const i = Math.round(s)
    // The corners are rounded, more the farther they are behind: the head itself goes by the cells, and never jumps.
    const half = 0.46 * clamp((i - s0) * 1.3, 0, 1)
    if (i <= 0 || i >= n || half < 0.02 || Math.abs(s - i) >= half || jump[i - 1] || jump[i]) return straight(s)
    const u = (s - i + half) / (2 * half)
    const [a, m, b] = [straight(i - half), at[i] as P, straight(i + half)]
    return { x: (1 - u) ** 2 * a.x + 2 * u * (1 - u) * m.x + u * u * b.x, y: (1 - u) ** 2 * a.y + 2 * u * (1 - u) * m.y + u * u * b.y }
  }
  const stretches: Stretch[] = []
  let open = new Map<string, Stretch>()
  let before = -1
  for (let k = 0; k < total; k++) {
    const s = Math.min(s1, s0 + k / PER)
    const cut = Math.floor(s - 0.5)
    if (cut !== before && jump[cut]) open = new Map()
    before = cut
    const p = point(s)
    const still = new Map<string, Stretch>()
    // On a soup with no edge it is seen wherever it is, or nearly is.
    for (const ox of shifts(p.x)) for (const oy of shifts(p.y)) {
      const key = `${ox},${oy}`
      const one = open.get(key) ?? { from: k, pts: [] }
      if (one.pts.length === 0) stretches.push(one)
      one.pts.push({ x: p.x + ox, y: p.y + oy })
      still.set(key, one)
    }
    open = still
  }
  const h = point(s0)
  return { head: { x: mod(h.x), y: mod(h.y) }, total, stretches }
}
export const centre = (cell: number): P => ({ x: (cell % SIZE) + 0.5, y: Math.floor(cell / SIZE) + 0.5 })
const mod = (v: number) => ((v % SIZE) + SIZE) % SIZE
const EDGE = 0.75
/** What to add so that `v` is on the soup: one way, or two where it crosses the edge. */
export function shifts(v: number): number[] {
  // Whole soups, exactly: the same for every point of one stretch.
  const by = -SIZE * Math.floor(v / SIZE)
  const m = v + by
  return m < EDGE ? [by, by + SIZE] : m > SIZE - EDGE ? [by, by - SIZE] : [by]
}
