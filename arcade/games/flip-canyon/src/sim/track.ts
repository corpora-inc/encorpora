// Levels are data. This file turns a level's list of pieces into the track the
// simulation drives on: line segments for collision, chains for drawing,
// moving and crumbling things, gates, checkpoints, the finish.
//
// The format is documented in the game's README ("The level format"). Every
// number here comes from the level and from deterministic math, so a track is
// built bit-for-bit the same on every device.

import { clamp, dcos, degrees, dsin, dtan, PI } from "./dmath.ts"

// ─── The data format ─────────────────────────────────────────────────────────

export type PieceOptions = {
  /** Slippery: the tyres grip about a tenth as well. */
  ice?: boolean
  /** A boost pad covers the piece. */
  boost?: boolean
}

export type Piece =
  | readonly ["flat", number, PieceOptions?]
  | readonly ["up", number, number, PieceOptions?]
  | readonly ["down", number, number, PieceOptions?]
  | readonly ["curve", number, number, number, PieceOptions?]
  | readonly ["hill", number, number, PieceOptions?]
  | readonly ["dip", number, number, PieceOptions?]
  | readonly ["bumps", number, number, number, PieceOptions?]
  | readonly ["kicker", number, number, number]
  | readonly ["gap", number, number, number?]
  | readonly ["loop", number]
  | readonly ["bridge", number, number?]
  | readonly ["ferry", number, number, number]
  | readonly ["lift", number, number, number]
  | readonly ["seesaw", number]
  | readonly ["spring", number, number]
  | readonly ["boost", number]
  | readonly ["checkpoint"]
  | readonly ["flipgate"]
  | readonly ["finish"]

export type LevelData = {
  readonly name: string
  /** Seconds for three stars and for two. */
  readonly stars: readonly [number, number]
  /** Multiplies the world's gravity. */
  readonly gravity?: number
  readonly track: readonly Piece[]
}

export type WorldData = {
  readonly id: string
  readonly name: string
  /** The look: canyon, frost or moon. */
  readonly look: "canyon" | "frost" | "moon"
  /** 1 is Earth-like; the moon is lighter. */
  readonly gravity: number
  readonly levels: readonly LevelData[]
}

// ─── What the simulation drives on ───────────────────────────────────────────

export const SURFACE = { ground: 0, ice: 1, boost: 2, spring: 3 } as const
export type Surface = (typeof SURFACE)[keyof typeof SURFACE]

/** Collision layers: 0 is everywhere; a loop's rising and falling halves are 1 and 2. */
export type Layer = 0 | 1 | 2

export type Segment = {
  ax: number
  ay: number
  bx: number
  by: number
  layer: Layer
  surface: Surface
  /** Index into track.springs for a spring pad, else -1. */
  pad: number
}

export type Chain = {
  readonly points: number[]
  /** ground: solid below; ring: a band drawn as a thick line (loops). */
  readonly kind: "ground" | "ring"
  /** Per point after the first: the surface of the segment that ends there. */
  readonly surfaces: Surface[]
}

/** A plank of a crumbling bridge: one segment that drops after it is touched. */
export type Plank = { readonly ax: number; readonly bx: number; readonly y: number; readonly delay: number }

/** A moving platform: a box whose top is driven on, moving along a path. */
export type Mover = {
  readonly x: number
  readonly y: number
  readonly width: number
  /** How far it travels from (x, y) at the far end of its path. */
  readonly dx: number
  readonly dy: number
  /** Seconds for a whole there-and-back. */
  readonly period: number
}

export type Seesaw = {
  readonly px: number
  readonly py: number
  readonly half: number
  /** The sine of the largest tilt either way. It starts tilted up toward the far side. */
  readonly limit: number
}

export type Spring = { readonly x: number; readonly y: number; readonly power: number }

/** Entering the box sets the vehicle's layer. */
export type Gate = { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly layer: 1 | 2 }

export type Feature = {
  readonly kind: "gap" | "loop" | "bridge" | "ferry" | "lift" | "seesaw" | "spring" | "boost" | "kicker"
  readonly x: number
  readonly y: number
  /** For a crossing (gap, ferry, lift): where the far side begins. */
  readonly to?: { readonly x: number; readonly y: number }
}

export type Track = {
  readonly segments: readonly Segment[]
  /** Segment indices by column (CELL metres wide), offset by cellBase. */
  readonly cells: readonly (readonly number[])[]
  readonly cellBase: number
  /** The highest point of any segment in each column: a buggy flying over it touches nothing there. */
  readonly cellTops: readonly number[]
  readonly chains: readonly Chain[]
  readonly planks: readonly Plank[]
  readonly movers: readonly Mover[]
  readonly seesaws: readonly Seesaw[]
  readonly springs: readonly Spring[]
  readonly gates: readonly Gate[]
  readonly checkpoints: readonly { readonly x: number; readonly y: number }[]
  /** Gates across the road that a flip opens. */
  readonly flipGates: readonly { readonly x: number; readonly y: number }[]
  readonly features: readonly Feature[]
  readonly start: { readonly x: number; readonly y: number }
  readonly finishX: number
  readonly finishY: number
  readonly endX: number
  readonly killY: number
  readonly minY: number
  readonly maxY: number
  /** m/s², world gravity times the level's. */
  readonly gravity: number
}

export const CELL = 4
/** How far a landing's lip reaches back into its gap, and how far down. */
export const LIP_RUN = 3
export const LIP_DROP = 1.5
export const GRAVITY = 20
const STEP = 0.5

// ─── Building ────────────────────────────────────────────────────────────────

export function buildTrack(level: LevelData, world: { gravity: number }): Track {
  const segments: Segment[] = []
  const chains: Chain[] = []
  const planks: Plank[] = []
  const movers: Mover[] = []
  const seesaws: Seesaw[] = []
  const springs: Spring[] = []
  const gates: Gate[] = []
  const checkpoints: { x: number; y: number }[] = []
  const flipGates: { x: number; y: number }[] = []
  const features: Feature[] = []

  let x = 0
  let y = 0
  let m = 0
  let finishX = Number.NaN
  let finishY = 0
  let minY = 0
  let maxY = 0

  // The chain being drawn now.
  let points: number[] = []
  let surfaces: Surface[] = []
  const track = (py: number) => {
    if (py < minY) minY = py
    if (py > maxY) maxY = py
  }

  const segment = (ax: number, ay: number, bx: number, by: number, layer: Layer = 0, surface: Surface = SURFACE.ground, pad = -1) => {
    segments.push({ ax, ay, bx, by, layer, surface, pad })
  }

  /** Add a point to the ground chain and the segment that reaches it. */
  const push = (px: number, py: number, surface: Surface, pad = -1) => {
    const n = points.length
    if (n >= 2) segment(points[n - 2] as number, points[n - 1] as number, px, py, 0, surface, pad)
    if (n >= 2) surfaces.push(surface)
    points.push(px, py)
    track(py)
  }

  /** A cliff face: a wall from a chain's end down out of the world. */
  const cliff = (px: number, py: number) => segment(px, py, px, py - 60)

  const endChain = (withCliff: boolean) => {
    if (points.length >= 4) {
      chains.push({ points, kind: "ground", surfaces })
      if (withCliff) cliff(points[points.length - 2] as number, points[points.length - 1] as number)
    }
    points = []
    surfaces = []
  }

  const startChain = (px: number, py: number, withCliff: boolean, lip = false) => {
    points = []
    surfaces = []
    if (lip) {
      // A landing's lip leans back into the gap: a wheel that comes in a
      // little short meets a slope and rolls up, instead of a wall.
      push(px - LIP_RUN, py - LIP_DROP, SURFACE.ground)
      if (withCliff) cliff(px - LIP_RUN, py - LIP_DROP)
      push(px, py, SURFACE.ground)
      return
    }
    points.push(px, py)
    track(py)
    if (withCliff) cliff(px, py)
  }

  const surfaceOf = (options: PieceOptions | undefined): Surface =>
    options?.boost ? SURFACE.boost : options?.ice ? SURFACE.ice : SURFACE.ground

  /** A cubic Hermite from here to (x + length, y + dy) arriving at slope `end`. */
  const hermite = (length: number, dy: number, end: number, surface: Surface) => {
    if (length <= 0) return
    const x0 = x
    const y0 = y
    const m0 = m
    const y1 = y + dy
    const steep = 1 + Math.max(Math.abs(m0), Math.abs(end))
    const n = Math.max(2, Math.ceil((length / STEP) * Math.min(steep, 3)))
    for (let i = 1; i <= n; i++) {
      const t = i / n
      const t2 = t * t
      const t3 = t2 * t
      const h00 = 2 * t3 - 3 * t2 + 1
      const h10 = t3 - 2 * t2 + t
      const h01 = -2 * t3 + 3 * t2
      const h11 = t3 - t2
      const py = h00 * y0 + h10 * length * m0 + h01 * y1 + h11 * length * end
      push(x0 + length * t, py, surface)
    }
    x = x0 + length
    y = y1
    m = end
  }

  const flatRun = (length: number, surface: Surface, pad = -1) => {
    const n = Math.max(1, Math.ceil(length / STEP))
    const x0 = x
    for (let i = 1; i <= n; i++) push(x0 + (length * i) / n, y, surface, pad)
    x = x0 + length
    m = 0
  }

  // The start: a wall behind, a pad to sit on.
  x = -8
  startChain(x, 0, false)
  segment(x, -60, x, 40)
  flatRun(8, SURFACE.ground)
  x = 0

  for (const piece of level.track) {
    switch (piece[0]) {
      case "flat": {
        const [, length, options] = piece
        hermite(length, 0, 0, surfaceOf(options))
        if (options?.boost) features.push({ kind: "boost", x: x - length, y })
        break
      }
      case "up":
      case "down": {
        const [kind, length, height, options] = piece
        hermite(length, kind === "up" ? height : -height, 0, surfaceOf(options))
        if (options?.boost) features.push({ kind: "boost", x: x - length, y })
        break
      }
      case "curve": {
        const [, length, dy, endDegrees, options] = piece
        hermite(length, dy, dtan(degrees(endDegrees)), surfaceOf(options))
        break
      }
      case "hill":
      case "dip": {
        const [kind, length, height, options] = piece
        const h = kind === "hill" ? height : -height
        hermite(length / 2, h, 0, surfaceOf(options))
        hermite(length / 2, -h, 0, surfaceOf(options))
        break
      }
      case "bumps": {
        const [, length, height, count, options] = piece
        const surface = surfaceOf(options)
        // Ease into level ground first, then rounded bumps that start and end flat.
        hermite(Math.min(2, length / 4), 0, 0, surface)
        const run = length - Math.min(2, length / 4)
        const n = Math.max(2, Math.ceil(run / (STEP * 0.6)))
        const x0 = x
        const y0 = y
        for (let i = 1; i <= n; i++) {
          const t = i / n
          push(x0 + run * t, y0 + height * 0.5 * (1 - dcos(t * count * 2 * PI)), surface)
        }
        x = x0 + run
        m = 0
        break
      }
      case "kicker": {
        const [, length, height, angle] = piece
        features.push({ kind: "kicker", x, y })
        hermite(length, height, dtan(degrees(angle)), SURFACE.ground)
        break
      }
      case "gap": {
        const [, length, dy, landing = 0] = piece
        features.push({ kind: "gap", x, y, to: { x: x + length, y: y + dy } })
        endChain(true)
        x += length
        y += dy
        m = dtan(degrees(landing))
        startChain(x, y, true, true)
        break
      }
      case "loop": {
        const [, radius] = piece
        // Lead in, then the loop's bottom at cx. See the README: the rising
        // half is layer 1, the falling half and the way out are layer 2.
        // Loops carry their own boost: the run-in and the ring push, so a loop
        // never asks for more speed than holding gas gives.
        hermite(radius + 2, 0, 0, SURFACE.boost)
        const cx = x
        const cy = y + radius
        features.push({ kind: "loop", x: cx, y: cy })
        const n = Math.max(48, Math.ceil((2 * PI * radius) / 0.4))
        const ring: number[] = []
        for (let i = 0; i <= n; i++) {
          const angle = -PI / 2 + (2 * PI * i) / n
          ring.push(cx + radius * dcos(angle), cy + radius * dsin(angle))
        }
        // The rising half is layer 1 and the falling half layer 2; the top
        // third of the ring is on both, so the switch happens on track.
        for (let i = 0; i < n; i++) {
          const middle = (360 * (i + 0.5)) / n - 90
          const layer: Layer = middle < 60 ? 1 : middle <= 120 ? 0 : 2
          segment(ring[i * 2] as number, ring[i * 2 + 1] as number, ring[i * 2 + 2] as number, ring[i * 2 + 3] as number, layer, SURFACE.boost)
        }
        chains.push({ points: ring, kind: "ring", surfaces: new Array(n).fill(SURFACE.boost) })
        track(cy + radius)
        // The way out, on layer 2, then common ground again. The ground chain
        // continues underneath for drawing.
        // The rising half (layer 1) leaves the ground at cx, so the ground
        // from there to the way out is layer 2.
        const out = radius + 2
        const before = segments.length
        flatRun(out, SURFACE.ground)
        for (let i = before; i < segments.length; i++) (segments[i] as Segment).layer = 2
        gates.push({ x0: cx - radius - 6, x1: cx - radius - 1, y0: y - 3, y1: y + 4, layer: 1 })
        gates.push({ x0: cx - radius - 1, x1: cx + radius * 0.2, y0: cy + radius * 0.4, y1: cy + radius + 3, layer: 2 })
        gates.push({ x0: cx + radius + 1, x1: cx + radius + 6, y0: y - 3, y1: y + 6, layer: 1 })
        break
      }
      case "bridge": {
        const [, length, delay = 0.35] = piece
        features.push({ kind: "bridge", x, y })
        endChain(true)
        const count = Math.max(2, Math.round(length / 1.6))
        for (let i = 0; i < count; i++) {
          planks.push({ ax: x + (length * i) / count, bx: x + (length * (i + 1)) / count, y, delay })
        }
        x += length
        m = 0
        startChain(x, y, true)
        break
      }
      case "ferry": {
        const [, gap, width, period] = piece
        features.push({ kind: "ferry", x, y, to: { x: x + gap, y } })
        endChain(true)
        movers.push({ x, y, width, dx: gap - width, dy: 0, period })
        x += gap
        m = 0
        startChain(x, y, true)
        break
      }
      case "lift": {
        // A shaft as wide as the platform: it carries the buggy up to the ground beyond.
        const [, width, rise, period] = piece
        features.push({ kind: "lift", x, y, to: { x: x + width, y: y + rise } })
        endChain(true)
        movers.push({ x, y, width, dx: 0, dy: rise, period })
        x += width
        y += rise
        m = 0
        startChain(x, y, true)
        break
      }
      case "seesaw": {
        const [, length] = piece
        features.push({ kind: "seesaw", x, y })
        endChain(true)
        const half = length / 2 + 0.6
        const lift = 1.1
        seesaws.push({ px: x + length / 2, py: y + lift, half, limit: clamp(lift / half, 0, 0.6) })
        x += length
        m = 0
        startChain(x, y, true)
        break
      }
      case "spring": {
        const [, length, power] = piece
        features.push({ kind: "spring", x: x + length / 2, y })
        hermite(Math.max(0.5, length / 2 - 1.2), 0, 0, SURFACE.ground)
        springs.push({ x: x + 1.2, y, power })
        flatRun(2.4, SURFACE.spring, springs.length - 1)
        hermite(Math.max(0.5, length / 2 - 1.2), 0, 0, SURFACE.ground)
        break
      }
      case "boost": {
        const [, length] = piece
        features.push({ kind: "boost", x, y })
        hermite(length, 0, 0, SURFACE.boost)
        break
      }
      case "checkpoint": {
        checkpoints.push({ x, y })
        break
      }
      case "flipgate": {
        flipGates.push({ x, y })
        break
      }
      case "finish": {
        finishX = x + 3
        finishY = y
        hermite(40, 0, 0, SURFACE.ground)
        break
      }
    }
  }
  if (Number.isNaN(finishX)) throw new Error(`level "${level.name}" has no finish`)
  const endX = x
  segment(endX, y - 60, endX, y + 40)
  endChain(false)

  // Columns for collision queries.
  let lo = Number.POSITIVE_INFINITY
  let hi = Number.NEGATIVE_INFINITY
  for (const s of segments) {
    lo = Math.min(lo, Math.floor(Math.min(s.ax, s.bx) / CELL))
    hi = Math.max(hi, Math.floor(Math.max(s.ax, s.bx) / CELL))
  }
  const cells: number[][] = []
  for (let i = lo; i <= hi; i++) cells.push([])
  segments.forEach((s, index) => {
    const a = Math.floor(Math.min(s.ax, s.bx) / CELL)
    const b = Math.floor(Math.max(s.ax, s.bx) / CELL)
    for (let c = a; c <= b; c++) (cells[c - lo] as number[]).push(index)
  })
  const cellTops = cells.map((cell) => cell.reduce((top, i) => Math.max(top, (segments[i] as Segment).ay, (segments[i] as Segment).by), Number.NEGATIVE_INFINITY))

  return {
    segments,
    cells,
    cellBase: lo,
    cellTops,
    chains,
    planks,
    movers,
    seesaws,
    springs,
    gates,
    checkpoints,
    flipGates,
    features,
    start: { x: 0, y: 0 },
    finishX,
    finishY,
    endX,
    killY: minY - 14,
    minY,
    maxY,
    gravity: GRAVITY * world.gravity * (level.gravity ?? 1),
  }
}

/** The highest ground at x (for drawing and checks), or null over a gap. */
export function groundAt(track: Track, x: number): number | null {
  const cell = track.cells[Math.floor(x / CELL) - track.cellBase]
  if (!cell) return null
  let best: number | null = null
  for (const index of cell) {
    const s = track.segments[index] as Segment
    if (s.layer !== 0 || s.ax === s.bx) continue
    const lo = Math.min(s.ax, s.bx)
    const hi = Math.max(s.ax, s.bx)
    if (x < lo || x > hi) continue
    const t = (x - s.ax) / (s.bx - s.ax)
    const gy = s.ay + (s.by - s.ay) * t
    if (best === null || gy > best) best = gy
  }
  return best
}
