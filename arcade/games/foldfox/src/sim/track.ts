// The endless track: pieces laid one after another as the runner goes, from
// one seed, so the same seed always builds the same track.

import { airTime, BLOCK_H, jumpSpeed, gravity, laneX, type Move, type Obstacle, speedAt } from "./physics.ts"
import { PIECES, type Piece, RAMP, readPiece, type Row, tierAt } from "./pieces.ts"
import { Rng } from "./rng.ts"

export type PowerKind = "plane" | "fan" | "crane" | "gold"
export const POWERS: readonly PowerKind[] = ["plane", "fan", "crane", "gold"]

/** What a sheet of paper folds into: each a way to go. */
export type Form = "plane" | "boat" | "hopper"
export const FORMS: readonly Form[] = ["plane", "boat", "hopper"]

/** A sheet of paper hung across the road: whoever reaches it folds it. */
export type Sheet = { readonly z: number; readonly form: Form; taken: boolean }

/** A star, or (`pal`) a piece of a paper pal: one a land, on a risky line. */
export type Star = { readonly z: number; readonly lane: number; readonly y: number; taken: boolean; readonly pal?: true }
export type Item = { readonly z: number; readonly lane: number; readonly y: number; readonly kind: PowerKind; taken: boolean }

/** Metres of open running at the start of every run. */
export const RUNWAY = 50
/** The track's biomes change this often. */
export const BIOME_LEN = 400
export const BIOMES = 5
export const biomeAt = (z: number): number => Math.floor(Math.max(0, z) / BIOME_LEN)
/** A land's pal piece is laid on the first risky line this far into it, or later. */
export const PAL_INTO = 130

/** The first sheet of a run hangs about here, past the first lessons; then one every so often, metres. */
export const FIRST_SHEET = 150
export const SHEET_EVERY = 420

/** How much the rows of a piece spread out at a speed: a little less than the speed grows. */
export const stretch = (speed: number): number => (speed / 12) ** 0.7

/** Seconds of open track between pieces: long at the start, shorter later. */
export function gapTime(distance: number, ease = 0): number {
  const t = Math.min(1, distance / 2600)
  return (1.45 - 0.6 * t) * (1 + 0.35 * ease)
}

const PARSED = new WeakMap<Piece, Row[]>()
export function rowsOf(piece: Piece): Row[] {
  let rows = PARSED.get(piece)
  if (!rows) {
    rows = readPiece(piece)
    PARSED.set(piece, rows)
  }
  return rows
}

export type TrackOptions = {
  /** Lay these pieces first, in order, after the runway (teaching a new player). */
  readonly intro?: readonly string[]
  /** Where the track starts (stress starts deep in a run). */
  readonly from?: number
  /** Only these pieces (tests prove one at a time). */
  readonly only?: readonly Piece[]
  /** No power-ups. */
  readonly noItems?: boolean
  /** Lay every piece mirrored, or never (tests prove both); at random by default. */
  readonly mirror?: boolean
  /** No pal pieces (the stress load). */
  readonly noPals?: boolean
  /** Quiet help for a child whose runs have been short, 0 to 1. */
  readonly ease?: number
  /** What the sheets may fold into; none, no sheets. */
  readonly forms?: readonly Form[]
}

export class Track {
  readonly obstacles: Obstacle[] = []
  readonly stars: Star[] = []
  readonly items: Item[] = []
  readonly sheets: Sheet[] = []
  readonly ease: number
  /** Where the track is laid to. */
  end: number
  private readonly rng: Rng
  private readonly recent: string[] = []
  private readonly intro: string[]
  private readonly only: readonly Piece[] | null
  private readonly noItems: boolean
  private readonly mirror: boolean | null
  private nextItem: number
  private readonly forms: readonly Form[]
  private nextSheet: number
  private lastForm: Form | null = null
  /** Where the next pal piece may go: one a land. */
  private nextPal: number
  private nextId = 1
  /** The first obstacle that may still matter; everything before it is behind. */
  private first = 0
  /** Longest obstacle so far, for searches by z. */
  private longest = 4

  constructor(seed: number, options: TrackOptions = {}) {
    this.rng = new Rng(seed)
    this.intro = [...(options.intro ?? [])]
    this.only = options.only ?? null
    this.noItems = options.noItems ?? false
    this.mirror = options.mirror ?? null
    this.ease = options.ease ?? 0
    this.forms = options.forms ?? []
    const from = options.from ?? 0
    this.nextSheet = from + FIRST_SHEET
    this.end = from + RUNWAY
    this.nextItem = from + 260
    this.nextPal = options.noPals ? Number.POSITIVE_INFINITY : Math.max(from + RUNWAY + 40, biomeAt(from) * BIOME_LEN + PAL_INTO)
    // The runway: a line of stars down the middle.
    for (let z = from + 18; z < from + RUNWAY - 6; z += 2.6) this.stars.push({ z, lane: 1, y: 0.9, taken: false })
  }

  /** Lay pieces until the track reaches z. */
  extend(z: number): void {
    while (this.end < z) this.layNext()
  }

  private readonly buffer: Obstacle[] = []

  /**
   * Obstacles whose span meets [zMin, zMax]. The list is reused by the next
   * call: read it before asking again.
   */
  near = (zMin: number, zMax: number): readonly Obstacle[] => {
    const list = this.obstacles
    const out = this.buffer
    out.length = 0
    // Obstacles are kept in order of their front; skip to the first that could reach zMin.
    let lo = this.first
    let hi = list.length
    const from = zMin - this.longest
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if ((list[mid] as Obstacle).z < from) lo = mid + 1
      else hi = mid
    }
    for (let i = lo; i < list.length; i++) {
      const o = list[i] as Obstacle
      if (o.z > zMax) break
      if (o.z + o.len >= zMin) out.push(o)
    }
    return out
  }

  /** Forget what is well behind z (keeps memory flat on a long run). */
  forget(z: number): void {
    const behind = z - 60
    while (this.first < this.obstacles.length && (this.obstacles[this.first] as Obstacle).z + this.longest < behind) this.first++
    if (this.first > 400) {
      this.obstacles.splice(0, this.first)
      this.first = 0
    }
    const cut = (list: { z: number }[]) => {
      let n = 0
      while (n < list.length && (list[n] as { z: number }).z < behind) n++
      if (n > 200) list.splice(0, n)
    }
    cut(this.stars)
    cut(this.items)
    while (this.sheets.length > 0 && (this.sheets[0] as Sheet).z < behind) this.sheets.shift()
  }

  private choose(distance: number): Piece {
    const intro = this.intro.shift()
    if (intro) {
      const p = PIECES.find((x) => x.id === intro)
      if (p) return p
    }
    if (this.only) return this.rng.pick(this.only)
    const tier = tierAt(distance, this.ease)
    const options = PIECES.filter((p) => p.tiers[0] <= tier && tier <= p.tiers[1] && !this.recent.includes(p.id))
    // Newer, harder pieces a little more often than older ones.
    const weight = (p: Piece) => p.weight * (p.tiers[0] === tier ? 1.4 : 1)
    let total = 0
    for (const p of options) total += weight(p)
    let r = this.rng.next() * total
    for (const p of options) {
      r -= weight(p)
      if (r <= 0) return p
    }
    return options[options.length - 1] as Piece
  }

  private layNext(): void {
    const speed = speedAt(this.end, this.ease)
    if (this.forms.length > 0 && this.end >= this.nextSheet) this.placeSheet(speed)
    const start = this.end + gapTime(this.end, this.ease) * speed
    const piece = this.choose(start)
    this.recent.push(piece.id)
    if (this.recent.length > 3) this.recent.shift()
    const flip = this.rng.chance(0.5)
    const mirror = this.mirror ?? flip
    const k = stretch(speedAt(start, this.ease))
    const rows = rowsOf(piece)
    const minDz = Math.min(...rows.map((r) => r.dz))
    const base = start - minDz * k
    let end = start
    const laid: Obstacle[] = []
    const pending: { row: Row; lane: number; z: number }[] = []
    for (const row of rows) {
      const z = base + row.dz * k
      for (let c = 0; c < 3; c++) {
        const cell = row.cells[c] as Row["cells"][number]
        const lane = mirror ? 2 - c : c
        if (cell.obstacle) {
          const o: Obstacle = {
            id: this.nextId++,
            kind: cell.obstacle.kind,
            lane,
            z,
            len: cell.obstacle.kind === "block" ? cell.obstacle.len * k : cell.obstacle.len,
            ramp: cell.obstacle.ramp > 0 ? RAMP * k : 0,
            teach: teachOf(piece, cell.obstacle.kind),
            broken: false,
          }
          laid.push(o)
          this.longest = Math.max(this.longest, o.len)
          end = Math.max(end, o.z + o.len)
        }
        pending.push({ row, lane, z })
        end = Math.max(end, z)
      }
    }
    laid.sort((a, b) => a.z - b.z)
    for (const o of laid) insertSorted(this.obstacles, o)
    // Stars and items after the obstacles, so they can sit on top of blocks.
    for (const { row, lane, z } of pending) {
      const cell = row.cells[mirror ? 2 - lane : lane] as Row["cells"][number]
      const block = laid.find((o) => o.kind === "block" && o.lane === lane && Math.abs(o.z - z) < 0.01)
      if (cell.stars) end = Math.max(end, this.placeStars(cell, lane, z, k, block ?? null, laid))
      if (cell.item) {
        const y = block ? BLOCK_H + 0.9 : 0.9
        const iz = block ? block.z + block.ramp + (block.len - block.ramp) * 0.5 : z
        if (!this.noItems && iz >= this.nextItem) this.placeItem(iz, lane, y)
        else this.stars.push({ z: iz, lane, y, taken: false })
      }
    }
    this.stars.sort((a, b) => a.z - b.z)
    // A power-up in the open, when one is due and the piece offered none.
    if (!this.noItems && end >= this.nextItem) {
      const lane = this.rng.int(0, 2)
      const gapEnd = end + gapTime(end, this.ease) * speedAt(end, this.ease)
      this.placeItem((end + gapEnd) / 2, lane, 0.9)
    }
    this.end = end
  }

  /** A sheet in the open, with room before it and after. */
  private placeSheet(speed: number): void {
    const others = this.forms.length > 1 ? this.forms.filter((f) => f !== this.lastForm) : this.forms
    const form = this.rng.pick(others)
    this.lastForm = form
    const z = this.end + speed * 0.8
    this.sheets.push({ z, form, taken: false })
    this.end = z
    this.nextSheet = z + this.rng.range(SHEET_EVERY, SHEET_EVERY + 130)
  }

  private placeItem(z: number, lane: number, y: number): void {
    const kind = this.rng.pick(POWERS)
    this.items.push({ z, lane, y, kind, taken: false })
    this.items.sort((a, b) => a.z - b.z)
    this.nextItem = z + this.rng.range(300, 460)
  }

  /** Stars for one cell. Returns how far they reach. */
  private placeStars(cell: Row["cells"][number], lane: number, z: number, k: number, block: Obstacle | null, laid: readonly Obstacle[]): number {
    const stars = cell.stars
    if (!stars) return z
    // Risky lines (over a jump, along a rooftop) may carry the land's pal piece, in the middle.
    const risky = stars.kind === "arc" || (stars.kind === "top" && block !== null)
    const palHere = risky && z >= this.nextPal
    let n = 0
    const middle = stars.kind === "arc" ? 2 : 1
    const add = (sz: number, y: number) => {
      if (palHere && n++ === middle) {
        this.stars.push({ z: sz, lane, y, taken: false, pal: true })
        this.nextPal = (biomeAt(sz) + 1) * BIOME_LEN + PAL_INTO
      } else this.stars.push({ z: sz, lane, y, taken: false })
    }
    const speed = speedAt(z, this.ease)
    if (stars.kind === "line") {
      const gap = 2.4 * k
      for (let i = 0; i < stars.count; i++) {
        const sz = z + i * gap
        add(sz, surfaceUnder(laid, lane, sz) + 0.9)
      }
      return z + stars.count * gap
    }
    if (stars.kind === "arc") {
      // Along a jump that clears the obstacle at z: take off half a flight before it.
      const t = airTime(speed)
      const v0 = jumpSpeed(speed)
      const g = gravity(speed)
      const center = z + 0.4
      for (let i = 0; i < 5; i++) {
        const f = 0.12 + (0.76 * i) / 4
        const tt = f * t
        add(center + (f - 0.5) * t * speed, v0 * tt - 0.5 * g * tt * tt + 0.7)
      }
      return center + t * speed * 0.5
    }
    if (stars.kind === "low") {
      for (let i = -1; i <= 1; i++) add(z + 0.3 + i * 1.6, 0.4)
      return z + 2
    }
    // Along the top of a block.
    if (!block) return z
    for (let sz = block.z + block.ramp + 2; sz < block.z + block.len - 1; sz += 3.2) add(sz, BLOCK_H + 0.9)
    return block.z + block.len
  }
}

function teachOf(piece: Piece, kind: Obstacle["kind"]): Move | null {
  if (!piece.teach) return null
  if (piece.teach === "jump" && kind === "hedge") return "jump"
  if (piece.teach === "slide" && kind === "arch") return "slide"
  if (piece.teach === "lane" && kind === "wall") return "lane"
  if (piece.teach === "ramp" && kind === "block") return "ramp"
  // Beside the first ramp stand walls: a child in their lanes is shown the way to it.
  if (piece.teach === "ramp" && kind === "wall") return "lane"
  return null
}

function surfaceUnder(laid: readonly Obstacle[], lane: number, z: number): number {
  for (const o of laid) {
    if (o.kind !== "block" || o.lane !== lane || z < o.z || z > o.z + o.len) continue
    if (o.ramp > 0 && z < o.z + o.ramp) return (BLOCK_H * (z - o.z)) / o.ramp
    return BLOCK_H
  }
  return 0
}

function insertSorted(list: Obstacle[], o: Obstacle): void {
  let i = list.length
  while (i > 0 && (list[i - 1] as Obstacle).z > o.z) i--
  list.splice(i, 0, o)
}

/** The x of a lane, for drawing and pickups. */
export const starX = (lane: number): number => laneX(lane)
