// The tide pool: the grid's occupancy, and what lives in each cell. A sea
// friend asleep under the sand wakes when its cell is cleared; a coral bud
// blooms; a pearl is picked up. Tiles remember which piece they came from,
// so a piece stays one thing on the board until a clear breaks it.

import { Grid } from "./grid.ts"
import { CRUST, type Shape } from "./shapes.ts"

export const NONE = 0
export const SLEEPER = 1
export const BUD = 2
export const PEARL = 3

export type Cell = { readonly x: number; readonly y: number }

/** What one placement did, for the score, the goals and the show. */
export type Outcome = {
  readonly placed: readonly Cell[]
  readonly rows: readonly number[]
  readonly cols: readonly number[]
  /** Tiles that went, with what they were. */
  readonly removed: readonly (Cell & { readonly mat: number; readonly pid: number })[]
  /** Crusts that cracked and stayed. */
  readonly cracked: readonly Cell[]
  readonly freed: readonly (Cell & { readonly who: number })[]
  readonly bloomed: readonly Cell[]
  readonly pearls: readonly Cell[]
  readonly kelpCut: readonly Cell[]
  /** Where a puffer puffed. */
  readonly puff: Cell | null
}

export type BoardData = {
  w: number
  h: number
  /** Per cell, row by row: material (0 empty), piece id, what is under, which friend, kelp, hard, rock, bloomed. */
  mat: number[]
  pid: number[]
  under: number[]
  who: number[]
  kelp: number[]
  hard: number[]
  rock: number[]
  bloom: number[]
  next: number
}

export class Board {
  readonly grid: Grid
  readonly w: number
  readonly h: number
  readonly mat: Uint8Array
  readonly pid: Uint16Array
  readonly under: Uint8Array
  /** The sleeping friend's species, plus one (0: none). */
  readonly who: Uint8Array
  /** Coral that bloomed here: drawn on the sand, nothing else. */
  readonly bloom: Uint8Array
  nextPid = 1

  constructor(w: number, h: number, rock?: Uint16Array) {
    this.grid = new Grid(w, h, rock)
    this.w = w
    this.h = h
    const n = w * h
    this.mat = new Uint8Array(n)
    this.pid = new Uint16Array(n)
    this.under = new Uint8Array(n)
    this.who = new Uint8Array(n)
    this.bloom = new Uint8Array(n)
  }

  clone(): Board {
    const b = new Board(this.w, this.h, this.grid.rock)
    b.grid.copyFrom(this.grid)
    b.mat.set(this.mat)
    b.pid.set(this.pid)
    b.under.set(this.under)
    b.who.set(this.who)
    b.bloom.set(this.bloom)
    b.nextPid = this.nextPid
    return b
  }

  index(x: number, y: number): number {
    return y * this.w + x
  }

  /** Put a tile down outside play (a level's start, a test). */
  setTile(x: number, y: number, mat: number, pid = 0, hard = false): void {
    const i = this.index(x, y)
    this.mat[i] = mat
    this.pid[i] = pid
    const bit = 1 << x
    this.grid.solid[y] = (this.grid.solid[y] as number) | bit
    if (hard) this.grid.hard[y] = (this.grid.hard[y] as number) | bit
  }

  setKelp(x: number, y: number): void {
    this.grid.kelp[y] = (this.grid.kelp[y] as number) | (1 << x)
  }

  setUnder(x: number, y: number, kind: number, who = 0): void {
    const i = this.index(x, y)
    this.under[i] = kind
    this.who[i] = kind === SLEEPER ? who + 1 : 0
  }

  fits(shape: Shape, x: number, y: number): boolean {
    return this.grid.fits(shape, x, y)
  }

  /** Place a shape that fits, clear what it completes, and say what happened. */
  place(shape: Shape, x: number, y: number): Outcome {
    if (!this.grid.fits(shape, x, y)) throw new Error(`tidebloom: ${shape.name} does not fit at ${x},${y}`)
    const g = this.grid
    const placed: Cell[] = []
    let puff: Cell | null = null
    if (shape.special === "puffer") puff = { x, y }
    else {
      const pid = this.nextPid++
      if (this.nextPid > 60000) this.nextPid = 1
      for (const [dx, dy] of shape.cells) {
        const i = this.index(x + dx, y + dy)
        this.mat[i] = shape.material
        this.pid[i] = pid
        placed.push({ x: x + dx, y: y + dy })
      }
    }
    const hardBefore = Uint16Array.from(g.hard)
    const kelpBefore = Uint16Array.from(g.kelp)
    const solidBefore = Uint16Array.from(g.solid)
    if (shape.special !== "puffer") for (let i = 0; i < shape.rows.length; i++) solidBefore[y + i] = (solidBefore[y + i] as number) | ((shape.rows[i] as number) << x)
    g.place(shape, x, y)
    const rows: number[] = []
    const cols: number[] = []
    for (let r = 0; r < this.h; r++) if ((g.rowsHit >> r) & 1) rows.push(r)
    for (let c = 0; c < this.w; c++) if ((g.colsHit >> c) & 1) cols.push(c)
    return this.collect(placed, rows, cols, hardBefore, kelpBefore, solidBefore, puff)
  }

  /** The tide washes an area (rows of cell bits) as a clear would: tiles go, friends wake, buds bloom. */
  sweep(area: Uint16Array): Outcome {
    const g = this.grid
    const hardBefore = Uint16Array.from(g.hard)
    const kelpBefore = Uint16Array.from(g.kelp)
    const solidBefore = Uint16Array.from(g.solid)
    g.sweep(area)
    return this.collect([], [], [], hardBefore, kelpBefore, solidBefore, null)
  }

  /** After the grid cleared: what went, what woke. */
  private collect(placed: Cell[], rows: number[], cols: number[], hardBefore: Uint16Array, kelpBefore: Uint16Array, solidBefore: Uint16Array, puff: Cell | null): Outcome {
    const g = this.grid
    const removed: (Cell & { mat: number; pid: number })[] = []
    const cracked: Cell[] = []
    const freed: (Cell & { who: number })[] = []
    const bloomed: Cell[] = []
    const pearls: Cell[] = []
    const kelpCut: Cell[] = []
    for (let r = 0; r < this.h; r++) {
      const c = g.cleared[r] as number
      for (let x0 = 0; x0 < this.w; x0++) {
        const bit = 1 << x0
        const i = this.index(x0, r)
        if ((kelpBefore[r] as number) & bit && !((g.kelp[r] as number) & bit)) kelpCut.push({ x: x0, y: r })
        if (!(c & bit)) continue
        const wasSolid = ((solidBefore[r] as number) & bit) !== 0
        if ((hardBefore[r] as number) & bit) {
          cracked.push({ x: x0, y: r })
          continue
        }
        if (wasSolid) {
          removed.push({ x: x0, y: r, mat: this.mat[i] as number, pid: this.pid[i] as number })
          this.mat[i] = 0
          this.pid[i] = 0
        }
        const u = this.under[i] as number
        if (u === SLEEPER) freed.push({ x: x0, y: r, who: (this.who[i] as number) - 1 })
        else if (u === BUD) {
          bloomed.push({ x: x0, y: r })
          this.bloom[i] = 1
        } else if (u === PEARL) pearls.push({ x: x0, y: r })
        this.under[i] = 0
        this.who[i] = 0
      }
    }
    return { placed, rows, cols, removed, cracked, freed, bloomed, pearls, kelpCut, puff }
  }

  count(kind: number): number {
    let n = 0
    for (const u of this.under) if (u === kind) n++
    return n
  }

  crusts(): number {
    let n = 0
    for (const m of this.mat) if (m === CRUST) n++
    return n
  }

  kelpCells(): number {
    let n = 0
    for (const k of this.grid.kelp) for (let v = k; v > 0; v &= v - 1) n++
    return n
  }

  isHard(x: number, y: number): boolean {
    return (((this.grid.hard[y] as number) >> x) & 1) === 1
  }

  toData(): BoardData {
    const cells = (f: (x: number, y: number, i: number) => number) => {
      const out: number[] = []
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) out.push(f(x, y, this.index(x, y)))
      return out
    }
    const g = this.grid
    return {
      w: this.w,
      h: this.h,
      mat: [...this.mat],
      pid: [...this.pid],
      under: [...this.under],
      who: [...this.who],
      kelp: cells((x, y) => (g.isKelp(x, y) ? 1 : 0)),
      hard: cells((x, y) => (this.isHard(x, y) ? 1 : 0)),
      rock: cells((x, y) => (g.isRock(x, y) ? 1 : 0)),
      bloom: [...this.bloom],
      next: this.nextPid,
    }
  }

  /** A board from saved data, or null if the data does not make one. */
  static fromData(data: unknown): Board | null {
    if (typeof data !== "object" || data === null) return null
    const d = data as Record<string, unknown>
    const w = d["w"]
    const h = d["h"]
    if (typeof w !== "number" || typeof h !== "number" || !Number.isInteger(w) || !Number.isInteger(h) || w < 3 || h < 3 || w > 10 || h > 10) return null
    const n = w * h
    const arr = (key: string, max: number): number[] | null => {
      const v = d[key]
      if (!Array.isArray(v) || v.length !== n) return null
      const out = v.map((x) => (typeof x === "number" && Number.isInteger(x) && x >= 0 && x <= max ? x : -1))
      return out.includes(-1) ? null : out
    }
    const mat = arr("mat", 8)
    const pid = arr("pid", 65535)
    const under = arr("under", 3)
    const who = arr("who", 64)
    const kelp = arr("kelp", 1)
    const hard = arr("hard", 1)
    const rock = arr("rock", 1)
    const bloom = arr("bloom", 1)
    if (!mat || !pid || !under || !who || !kelp || !hard || !rock || !bloom) return null
    const rocks = new Uint16Array(h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rock[y * w + x]) rocks[y] = (rocks[y] as number) | (1 << x)
    const b = new Board(w, h, rocks)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        if (rock[i]) continue
        if ((mat[i] as number) > 0) b.setTile(x, y, mat[i] as number, pid[i] as number, hard[i] === 1)
        if (kelp[i]) b.setKelp(x, y)
        b.under[i] = under[i] as number
        b.who[i] = who[i] as number
        b.bloom[i] = bloom[i] as number
      }
    }
    const next = d["next"]
    b.nextPid = typeof next === "number" && Number.isInteger(next) && next > 0 && next <= 60000 ? next : 1
    return b
  }
}
