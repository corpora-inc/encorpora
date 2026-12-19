// The tide pool's occupancy as bit masks, one number per row: what the
// dealer, the solver and the hint search with. The full board (`board.ts`)
// keeps what lives in each cell on top of this and uses the same clear, so
// the two never disagree.
//
// A row or column clears when every real cell in it is solid. Rocks are not
// cells: a line runs around them. Kelp blocks a cell without filling it, so a
// line with kelp in it cannot clear until the kelp is cut, and kelp is cut
// when a cell beside it clears. A hard crust takes two clears: the first
// cracks it and leaves it standing.

import type { Shape } from "./shapes.ts"

export const MAX_SIDE = 10

export class Grid {
  readonly w: number
  readonly h: number
  readonly full: number
  /** Rocks: not part of the pool. Shared between clones; never changes. */
  readonly rock: Uint16Array
  /** Filled cells, rocks included. */
  readonly solid: Uint16Array
  /** Kelp: blocks a cell, fills nothing. */
  readonly kelp: Uint16Array
  /** Crusts that take one more clear before they go. */
  readonly hard: Uint16Array
  /** After `place`: the cells each row cleared (or cracked), and which lines. */
  readonly cleared: Uint16Array
  rowsHit = 0
  colsHit = 0
  /** Lines in the last placement (a puff counts as none). */
  lines = 0
  /** Real cells per row; columns with at least one real cell. */
  private readonly realCols: number

  constructor(w: number, h: number, rock?: Uint16Array) {
    if (w < 3 || h < 3 || w > MAX_SIDE || h > MAX_SIDE) throw new Error(`tidebloom: a pool is 3 to ${MAX_SIDE} cells a side, not ${w}x${h}`)
    this.w = w
    this.h = h
    this.full = (1 << w) - 1
    this.rock = rock ?? new Uint16Array(h)
    this.solid = new Uint16Array(h)
    for (let r = 0; r < h; r++) this.solid[r] = this.rock[r] as number
    this.kelp = new Uint16Array(h)
    this.hard = new Uint16Array(h)
    this.cleared = new Uint16Array(h)
    let cols = this.full
    for (let r = 0; r < h; r++) cols &= this.rock[r] as number
    this.realCols = this.full & ~cols
  }

  clone(): Grid {
    const g = new Grid(this.w, this.h, this.rock)
    g.solid.set(this.solid)
    g.kelp.set(this.kelp)
    g.hard.set(this.hard)
    return g
  }

  copyFrom(other: Grid): void {
    this.solid.set(other.solid)
    this.kelp.set(other.kelp)
    this.hard.set(other.hard)
  }

  isRock(x: number, y: number): boolean {
    return (((this.rock[y] as number) >> x) & 1) === 1
  }
  isSolid(x: number, y: number): boolean {
    return (((this.solid[y] as number) >> x) & 1) === 1
  }
  isKelp(x: number, y: number): boolean {
    return (((this.kelp[y] as number) >> x) & 1) === 1
  }
  /** A cell a piece could cover: real, empty, no kelp. */
  isOpen(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && !this.isSolid(x, y) && !this.isKelp(x, y)
  }

  fits(shape: Shape, x: number, y: number): boolean {
    if (x < 0 || y < 0 || x + shape.w > this.w || y + shape.h > this.h) return false
    const rows = shape.rows
    for (let i = 0; i < rows.length; i++) {
      const r = y + i
      if ((((this.solid[r] as number) | (this.kelp[r] as number)) & ((rows[i] as number) << x)) !== 0) return false
    }
    return true
  }

  /** Every place a shape fits, as y * 16 + x. */
  placements(shape: Shape, out: number[] = []): number[] {
    out.length = 0
    for (let y = 0; y + shape.h <= this.h; y++) {
      for (let x = 0; x + shape.w <= this.w; x++) if (this.fits(shape, x, y)) out.push(y * 16 + x)
    }
    return out
  }

  anyFit(shape: Shape): boolean {
    for (let y = 0; y + shape.h <= this.h; y++) {
      for (let x = 0; x + shape.w <= this.w; x++) if (this.fits(shape, x, y)) return true
    }
    return false
  }

  /**
   * Put a shape down (it must fit) and clear what it completes, or puff a
   * puffer. Fills `cleared`, `rowsHit`, `colsHit` and `lines`.
   */
  place(shape: Shape, x: number, y: number): void {
    const h = this.h
    this.cleared.fill(0)
    this.rowsHit = 0
    this.colsHit = 0
    this.lines = 0
    if (shape.special === "puffer") {
      for (let r = Math.max(0, y - 1); r <= Math.min(h - 1, y + 1); r++) {
        const area = ((0b111 << Math.max(0, x - 1)) >> (x === 0 ? 1 : 0)) & this.full & ~(this.rock[r] as number)
        this.cleared[r] = area
      }
      this.wash()
      return
    }
    for (let i = 0; i < shape.rows.length; i++) this.solid[y + i] = (this.solid[y + i] as number) | ((shape.rows[i] as number) << x)
    let cols = this.realCols
    for (let r = 0; r < h; r++) cols &= this.solid[r] as number
    let rows = 0
    for (let r = 0; r < h; r++) {
      if (this.solid[r] === this.full && this.rock[r] !== this.full) rows |= 1 << r
    }
    if (rows === 0 && cols === 0) return
    this.rowsHit = rows
    this.colsHit = cols
    let n = 0
    for (let c = cols; c > 0; c &= c - 1) n++
    for (let r = rows; r > 0; r &= r - 1) n++
    this.lines = n
    for (let r = 0; r < h; r++) this.cleared[r] = (((rows >> r) & 1 ? this.full : 0) | cols) & ~(this.rock[r] as number)
    this.wash()
  }

  /** The tide: clear an area as a clear would (a hard crust cracks, kelp beside it is cut). Fills `cleared`. */
  sweep(area: Uint16Array): void {
    this.cleared.fill(0)
    this.rowsHit = 0
    this.colsHit = 0
    this.lines = 0
    for (let r = 0; r < this.h; r++) this.cleared[r] = (area[r] as number) & this.full & ~(this.rock[r] as number)
    this.wash()
  }

  /** Apply `cleared`: tiles go (a hard crust cracks instead), kelp beside a cleared cell is cut. */
  private wash(): void {
    const h = this.h
    const full = this.full
    for (let r = 0; r < h; r++) {
      const c = this.cleared[r] as number
      if (c === 0) continue
      const hard = this.hard[r] as number
      this.solid[r] = (this.solid[r] as number) & ~(c & ~hard)
      this.hard[r] = hard & ~c
    }
    for (let r = 0; r < h; r++) {
      const k = this.kelp[r] as number
      if (k === 0) continue
      const c = this.cleared[r] as number
      const near = ((c << 1) | (c >> 1) | c | (r > 0 ? (this.cleared[r - 1] as number) : 0) | (r + 1 < h ? (this.cleared[r + 1] as number) : 0)) & full
      this.kelp[r] = k & ~near
    }
  }

  /** Empty real cells. */
  openCells(): number {
    let n = 0
    for (let r = 0; r < this.h; r++) {
      for (let v = this.full & ~((this.solid[r] as number) | (this.kelp[r] as number)); v > 0; v &= v - 1) n++
    }
    return n
  }

  /** A key for the occupancy, for deduplicating search states. */
  key(): string {
    let s = ""
    for (let r = 0; r < this.h; r++) s += String.fromCharCode(this.solid[r] as number, this.kelp[r] as number, this.hard[r] as number)
    return s
  }
}
