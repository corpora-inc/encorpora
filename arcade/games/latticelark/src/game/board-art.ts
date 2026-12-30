// The lattice: painted wood, panes of light between, and what stands in them.
// It draws from plain numbers (values, notes, what is chosen) and keeps none.

import { bit, type Shape } from "../core/shape.ts"
import { drawGlyph } from "./glyphs.ts"
import { drawHead } from "./plant-art.ts"
import type { Board } from "./layout.ts"
import { drawSymbol } from "./symbols.ts"
import { fade, mix, type Theme } from "./themes.ts"

type G = CanvasRenderingContext2D
const TAU = Math.PI * 2

export function roundRect(g: G, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath()
  g.roundRect(x, y, w, h, Math.max(0, r))
}

export type Look = { readonly theme: Theme; /** The picture set, or null for numerals. */ readonly pics: string | null }

export type Marks = {
  readonly val: readonly number[]
  readonly note: readonly number[]
  readonly given: readonly number[]
  readonly clash: readonly boolean[]
  /** Squares the lark points out. */
  readonly slip: readonly boolean[]
  readonly chosen: number
  /** The number to light everywhere: the chosen square's, or the one in hand. */
  readonly lit: number
  /** 0 to 1 by square: how far a number has popped in; the shine passing over it. */
  readonly pop: Float32Array
  readonly shine: Float32Array
  readonly hint: { readonly cells: ReadonlySet<number>; readonly because: ReadonlySet<number>; readonly targets: ReadonlySet<number>; readonly notes: ReadonlyMap<number, number>; readonly digits: number; readonly put: number } | null
}

/** Colours for patches so that no two that touch are the same. */
export function patchTints(shape: Shape): number[] {
  const { n, box } = shape
  const near = Array.from({ length: n }, () => new Set<number>())
  for (let c = 0; c < shape.cells; c++) {
    for (const d of [c % n < n - 1 ? c + 1 : -1, c + n < shape.cells ? c + n : -1]) {
      if (d < 0 || box[c] === box[d]) continue
      near[box[c] as number]?.add(box[d] as number)
      near[box[d] as number]?.add(box[c] as number)
    }
  }
  const tint = new Array<number>(n).fill(-1)
  const go = (b: number): boolean => {
    if (b === n) return true
    for (let k = 0; k < 4; k++) {
      const c = (k + b) % 4
      if ([...(near[b] as Set<number>)].some((x) => tint[x] === c)) continue
      tint[b] = c
      if (go(b + 1)) return true
    }
    tint[b] = -1
    return false
  }
  if (!go(0)) return tint.map((_, i) => i % 4)
  return tint
}

const tintCache = new Map<Shape, number[]>()
const tintsOf = (shape: Shape) => {
  let t = tintCache.get(shape)
  if (!t) {
    if (tintCache.size > 8) tintCache.clear()
    t = patchTints(shape)
    tintCache.set(shape, t)
  }
  return t
}

function paneColor(shape: Shape, c: number, t: Theme): string {
  const special = shape.units.some((u) => (u.kind === "diag" || u.kind === "pane") && u.cells.includes(c))
  if (shape.pattern === "patch") return t.tints[tintsOf(shape)[shape.box[c] as number] as number] as string
  if (special) return t.special
  const across = shape.n === 6 ? 2 : Math.round(Math.sqrt(shape.n))
  const b = shape.box[c] as number
  return (Math.floor(b / across) + (b % across)) % 2 ? t.paneAlt : t.pane
}

/** A weave for each colour of patch, so that a patch is seen without its colour: plain, slanted, dotted, level. */
function texture(g: G, b: Board, shape: Shape, t: Theme): void {
  const { x, y, cell, n } = b
  const tint = tintsOf(shape)
  g.save()
  g.strokeStyle = fade(t.ink, t.dark ? 0.17 : 0.13)
  g.fillStyle = fade(t.ink, t.dark ? 0.2 : 0.15)
  g.lineWidth = Math.max(0.8, cell * 0.02)
  for (let c = 0; c < shape.cells; c++) {
    const kind = tint[shape.box[c] as number] as number
    if (kind === 0) continue
    const x0 = x + (c % n) * cell
    const y0 = y + Math.floor(c / n) * cell
    const k = cell / 4
    g.beginPath()
    if (kind === 1) {
      for (let i = 1; i < 8; i += 2) {
        const a = Math.max(0, i - 4)
        g.moveTo(x0 + Math.min(4, i) * k, y0 + a * k)
        g.lineTo(x0 + a * k, y0 + Math.min(4, i) * k)
      }
      g.stroke()
    } else if (kind === 2) {
      for (let i = 0; i < 16; i++) {
        const px = x0 + ((i % 4) + 0.5) * k
        const py = y0 + (Math.floor(i / 4) + 0.5) * k
        g.moveTo(px, py)
        g.arc(px, py, Math.max(0.7, cell * 0.024), 0, TAU)
      }
      g.fill()
    } else {
      for (let i = 0; i < 4; i++) {
        g.moveTo(x0 + k * 0.3, y0 + (i + 0.5) * k)
        g.lineTo(x0 + cell - k * 0.3, y0 + (i + 0.5) * k)
      }
      g.stroke()
    }
  }
  g.restore()
}

/** The wood and the empty panes: painted once for a puzzle and a size. */
export function paintLattice(g: G, b: Board, shape: Shape, t: Theme): void {
  const { x, y, size, cell, n, edge } = b
  const r = Math.min(16, edge * 1.6)
  // A soft shadow under the whole frame.
  g.save()
  g.shadowColor = t.dark ? "rgba(0,0,0,0.5)" : fade(mix(t.hills[2], "#0b2030", 0.6), 0.4)
  g.shadowBlur = edge * 2.4
  g.shadowOffsetY = edge * 0.8
  const wood = g.createLinearGradient(0, y - edge, 0, y + size + edge)
  wood.addColorStop(0, t.wood[0])
  wood.addColorStop(1, t.wood[1])
  g.fillStyle = wood
  roundRect(g, x - edge, y - edge, size + edge * 2, size + edge * 2, r)
  g.fill()
  g.restore()
  g.strokeStyle = fade(t.wood[2], 0.8)
  g.lineWidth = 1
  roundRect(g, x - edge + 0.5, y - edge + 0.5, size + edge * 2 - 1, size + edge * 2 - 1, r)
  g.stroke()
  g.fillStyle = t.line
  roundRect(g, x, y, size, size, Math.min(6, cell * 0.12))
  g.fill()
  // Panes.
  // Patches have no straight sides to go by: their edges are drawn heavier.
  const thick = Math.max(3, cell * (n === 9 ? 0.095 : 0.075)) * (shape.pattern === "patch" ? 1.4 : 1)
  const hair = Math.max(0.5, cell * 0.012)
  const corner = Math.max(2, cell * 0.09)
  for (let c = 0; c < shape.cells; c++) {
    const cx = c % n
    const cy = Math.floor(c / n)
    g.fillStyle = paneColor(shape, c, t)
    roundRect(g, x + cx * cell + hair, y + cy * cell + hair, cell - hair * 2, cell - hair * 2, corner)
    g.fill()
  }
  if (shape.pattern === "patch") texture(g, b, shape, t)
  if (shape.pattern === "cross") {
    g.strokeStyle = fade(t.accent, t.dark ? 0.34 : 0.36)
    g.lineWidth = Math.max(1.5, cell * 0.05)
    g.lineCap = "round"
    g.beginPath()
    g.moveTo(x + cell * 0.12, y + cell * 0.12)
    g.lineTo(x + size - cell * 0.12, y + size - cell * 0.12)
    g.moveTo(x + size - cell * 0.12, y + cell * 0.12)
    g.lineTo(x + cell * 0.12, y + size - cell * 0.12)
    g.stroke()
  }
  // Slats between the boxes, with a lit edge.
  const slats = new Path2D()
  for (let c = 0; c < shape.cells; c++) {
    const cx = c % n
    const cy = Math.floor(c / n)
    if (cx < n - 1 && shape.box[c] !== shape.box[c + 1]) {
      slats.moveTo(x + (cx + 1) * cell, y + cy * cell)
      slats.lineTo(x + (cx + 1) * cell, y + (cy + 1) * cell)
    }
    if (cy < n - 1 && shape.box[c] !== shape.box[c + n]) {
      slats.moveTo(x + cx * cell, y + (cy + 1) * cell)
      slats.lineTo(x + (cx + 1) * cell, y + (cy + 1) * cell)
    }
  }
  g.lineCap = "round"
  g.strokeStyle = t.wood[2]
  g.lineWidth = thick
  g.stroke(slats)
  g.strokeStyle = t.dark ? t.wood[0] : t.wood[1]
  g.lineWidth = Math.max(1, thick * 0.44)
  g.stroke(slats)
  if (shape.pattern === "panes") {
    g.strokeStyle = t.accent
    g.lineWidth = Math.max(1.6, cell * 0.055)
    for (const [r0, c0] of [[1, 1], [1, 5], [5, 1], [5, 5]] as const) {
      const k = cell * 0.07
      roundRect(g, x + c0 * cell + k, y + r0 * cell + k, cell * 3 - k * 2, cell * 3 - k * 2, cell * 0.2)
      g.stroke()
    }
  }
}

const ease = (p: number) => {
  // Out and a little past, then home.
  const q = p - 1
  return 1 + 2.2 * q * q * q + 1.2 * q * q
}

/** Notes keep one place each, so a child reads them by where they are. */
export function notePlace(n: number, d: number): readonly [number, number] {
  const across = n === 4 ? 2 : 3
  const down = n === 9 ? 3 : 2
  return [(((d - 1) % across) + 0.5) / across, (Math.floor((d - 1) / across) + 0.5) / down]
}

/** What stands in the panes, and what is lit. */
export function drawMarks(g: G, b: Board, shape: Shape, m: Marks, look: Look): void {
  const { x, y, cell, n } = b
  const t = look.theme
  const inset = Math.max(1, cell * 0.03)
  const corner = Math.max(2, cell * 0.09)
  const pane = (c: number, color: string) => {
    g.fillStyle = color
    roundRect(g, x + (c % n) * cell + inset, y + Math.floor(c / n) * cell + inset, cell - inset * 2, cell - inset * 2, corner)
    g.fill()
  }
  const hint = m.hint
  if (hint) {
    for (const c of hint.cells) pane(c, t.peer)
    for (const c of hint.because) pane(c, t.same)
  } else if (m.chosen >= 0) {
    for (const c of shape.peers[m.chosen] as readonly number[]) pane(c, t.peer)
  }
  for (let c = 0; c < shape.cells; c++) {
    const v = m.val[c] as number
    if (!hint && v !== 0 && v === m.lit && c !== m.chosen) pane(c, t.same)
    if (m.clash[c] || m.slip[c]) pane(c, t.clash)
    const shine = m.shine[c] as number
    if (shine > 0) pane(c, fade(t.accent, 0.42 * Math.sin(Math.min(1, shine) * Math.PI)))
  }
  if (m.chosen >= 0 && !hint) pane(m.chosen, m.clash[m.chosen] || m.slip[m.chosen] ? t.clash : t.chosen)

  for (let c = 0; c < shape.cells; c++) {
    const cx = x + ((c % n) + 0.5) * cell
    const cy = y + (Math.floor(c / n) + 0.5) * cell
    const v = m.val[c] as number
    if (v !== 0) {
      const pop = m.pop[c] as number
      const scale = pop > 0 && pop < 1 ? Math.max(0.2, ease(pop)) : 1
      const given = m.given[c] !== 0
      if (look.pics) {
        if (!given) {
          g.strokeStyle = fade(m.clash[c] || m.slip[c] ? t.clashInk : t.mine, 0.55)
          g.lineWidth = Math.max(1.5, cell * 0.025)
          roundRect(g, cx - cell * 0.41, cy - cell * 0.41, cell * 0.82, cell * 0.82, cell * 0.16)
          g.stroke()
        }
        drawSymbol(g, look.pics, v, cx, cy, cell * 0.66 * scale)
      } else drawGlyph(g, v, cx, cy, cell * 0.68 * scale, m.clash[c] || m.slip[c] ? t.clashInk : given ? t.ink : t.mine, given ? 0.15 : 0.125)
      // A slip has a mark as well as a colour.
      if (m.clash[c] || m.slip[c]) {
        g.strokeStyle = t.clashInk
        g.lineWidth = Math.max(1.4, cell * 0.04)
        g.lineCap = "round"
        g.beginPath()
        const wy = cy + cell * 0.41
        for (let i = 0; i <= 8; i++) {
          const wx = cx - cell * 0.26 + (i / 8) * cell * 0.52
          const yy = wy + (i % 2 ? -1 : 1) * cell * 0.025
          if (i === 0) g.moveTo(wx, yy)
          else g.lineTo(wx, yy)
        }
        g.stroke()
      }
      continue
    }
    const notes = hint?.notes.get(c) ?? (hint?.targets.has(c) && hint.put ? 0 : (m.note[c] as number))
    if (notes) {
      const small = n === 9 ? cell * 0.315 : cell * (n === 6 ? 0.31 : 0.36)
      for (let d = 1; d <= n; d++) {
        if (!(notes & bit(d))) continue
        const [px, py] = notePlace(n, d)
        const nx = cx + (px - 0.5) * cell * 0.88
        const ny = cy + (py - 0.5) * cell * 0.86
        const key = hint !== null && (hint.digits & bit(d)) !== 0 && hint.notes.has(c)
        const gone = key && hint.targets.has(c) && !hint.because.has(c)
        const hot = (m.lit === d && !hint) || key
        if (hot) {
          g.fillStyle = gone ? t.clash : fade(t.accent, 0.5)
          g.beginPath()
          g.arc(nx, ny, small * 0.56, 0, TAU)
          g.fill()
        }
        if (look.pics) drawSymbol(g, look.pics, d, nx, ny, small * 0.98)
        else drawGlyph(g, d, nx, ny, small * 0.94, gone ? t.clashInk : hot ? t.ink : t.note, 0.14)
        if (gone) {
          g.strokeStyle = t.clashInk
          g.lineWidth = Math.max(1.2, small * 0.12)
          g.lineCap = "round"
          g.beginPath()
          g.moveTo(nx - small * 0.42, ny + small * 0.36)
          g.lineTo(nx + small * 0.42, ny - small * 0.36)
          g.stroke()
        }
      }
    }
  }
}

/** The ring round the chosen square: never covered, the same for touch, mouse and keys. */
export function drawRing(g: G, b: Board, c: number, t: Theme, beat: number): void {
  if (c < 0) return
  const { x, y, cell, n } = b
  const k = -Math.max(1, cell * 0.02) * (1 + beat)
  const lw = Math.max(2.6, cell * 0.075)
  g.lineJoin = "round"
  g.strokeStyle = t.dark ? "rgba(0,0,0,0.45)" : "rgba(255,255,255,0.95)"
  g.lineWidth = lw + 2.4
  roundRect(g, x + (c % n) * cell + k, y + Math.floor(c / n) * cell + k, cell - k * 2, cell - k * 2, cell * 0.17)
  g.stroke()
  g.strokeStyle = t.accent
  g.lineWidth = lw
  g.stroke()
}

/** The vine that climbs the frame as the board fills, with a flower for each group finished. */
export function drawVine(g: G, b: Board, t: Theme, grown: number, blooms: readonly { readonly side: number; readonly at: number; readonly hue: number; readonly size: number }[], time: number): void {
  const { x, y, size, edge, cell } = b
  const e = edge * 0.5
  const L = size + edge
  const half = L * 2
  // Two shoots, from the bottom left, up the left and along the bottom.
  const at = (d: number, way: number): readonly [number, number, number] => {
    const u = Math.min(half, d)
    if (way === 0) return u <= L ? [x - e, y + size + e - u, -Math.PI / 2] : [x - e + (u - L), y - e, 0]
    return u <= L ? [x - e + u, y + size + e, 0] : [x + size + e, y + size + e - (u - L), -Math.PI / 2]
  }
  const wave = edge * 0.3
  const step = Math.max(9, edge * 1.7)
  for (const way of [0, 1]) {
    const end = half * grown
    if (end < 2) continue
    g.strokeStyle = t.vine
    g.lineWidth = Math.max(1.8, edge * 0.26)
    g.lineCap = "round"
    g.beginPath()
    for (let d = 0; ; d += 6) {
      const q = Math.min(d, end)
      const [px, py, a] = at(q, way)
      const o = Math.sin(q / 9) * wave
      const vx = px + Math.cos(a + Math.PI / 2) * o
      const vy = py + Math.sin(a + Math.PI / 2) * o
      if (d === 0) g.moveTo(vx, vy)
      else g.lineTo(vx, vy)
      if (d >= end) break
    }
    g.stroke()
    let i = 0
    for (let d = step * 0.6; d < end; d += step, i++) {
      const [px, py, a] = at(d, way)
      const s = Math.min(1, (end - d) / 40) * Math.max(6, edge * 0.95)
      const turn = a + (i % 2 ? 0.9 : -0.9) + Math.sin(time * 1.2 + i) * 0.06
      g.save()
      g.translate(px, py)
      g.rotate(turn)
      g.fillStyle = i % 3 ? t.vine : mix(t.vine, "#ffffff", 0.22)
      g.beginPath()
      g.moveTo(0, 0)
      g.quadraticCurveTo(s * 0.5, -s * 0.5, s, 0)
      g.quadraticCurveTo(s * 0.5, s * 0.42, 0, 0)
      g.fill()
      g.restore()
    }
  }
  const colors = ["#ff7f9b", "#ffc247", "#8b7bf2", "#5cc8ee", "#ff9a5c", "#e58be0", "#7ccf6a", "#ffffff", "#f2606b"]
  const heads = ["daisy", "star", "puff", "lily", "rose"] as const
  for (const f of blooms) {
    if (f.size <= 0) continue
    // Sides: 0 left, 1 right, 2 top, 3 bottom.
    const u = f.at * cell
    const [fx, fy] = f.side === 0 ? [x - e, y + u] : f.side === 1 ? [x + size + e, y + u] : f.side === 2 ? [x + u, y - e] : [x + u, y + size + e]
    const r = Math.min(cell * 0.24, edge * 1.12 + 1.5) * f.size
    g.save()
    g.translate(fx, fy)
    g.rotate(Math.sin(time + f.at * 3) * 0.12)
    drawHead(g, heads[f.hue % heads.length] as (typeof heads)[number], r, colors[f.hue % colors.length] as string, "#ffe27a")
    g.restore()
  }
}
