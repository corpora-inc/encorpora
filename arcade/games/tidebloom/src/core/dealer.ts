// The fair dealer. Three pieces wash in at a time, and the tray fills again
// when all three are placed.
//
// The promise: the dealer never deals three pieces that cannot all be placed
// while some three from the same pool could be. It draws a few weighted
// triples at random and keeps the first that can all be placed, in some
// order, with the clears each placement makes on the way. If none of those
// can, it searches every triple the pool holds, in an order the seed
// shuffles, and deals the first that can. Only when no triple in the pool can
// be placed in full does it deal one that cannot, and then it puts in the
// pieces that still fit. `dealer.test.ts` checks this over many seeded runs,
// with a separate exhaustive search at every deal that could not be placed.
//
// "Gentle" (the first levels, the opening of endless) also prefers a triple
// that offers a clear right now, so a new player meets the good part early.

import type { Grid } from "./grid.ts"
import type { Rng } from "./rng.ts"
import { type Pool, PUFFER, poolShapes, SHAPES } from "./shapes.ts"

/** Random triples tried before the exhaustive search. */
const TRIES = 24

const scratch: Grid[] = []

function scratchAt(depth: number, like: Grid): Grid {
  let g = scratch[depth]
  if (!g || g.w !== like.w || g.h !== like.h || g.rock !== like.rock) {
    g = like.clone()
    scratch[depth] = g
  } else g.copyFrom(like)
  return g
}

/** Whether every piece can be placed, in some order, with the clears in between. */
export function canPlaceAll(grid: Grid, pieces: readonly number[], depth = 0): boolean {
  if (pieces.length === 0) return true
  const tried: number[] = []
  for (let i = 0; i < pieces.length; i++) {
    const id = pieces[i] as number
    if (tried.includes(id)) continue
    tried.push(id)
    const shape = SHAPES[id]
    if (!shape) continue
    const rest = pieces.filter((_, j) => j !== i)
    for (let y = 0; y + shape.h <= grid.h; y++) {
      for (let x = 0; x + shape.w <= grid.w; x++) {
        if (!grid.fits(shape, x, y)) continue
        if (rest.length === 0) return true
        const next = scratchAt(depth, grid)
        next.place(shape, x, y)
        if (canPlaceAll(next, rest, depth + 1)) return true
      }
    }
  }
  return false
}

/** Whether a piece placed now can clear a line. */
export function clearsNow(grid: Grid, id: number): boolean {
  const shape = SHAPES[id]
  if (!shape || shape.special) return false
  for (let y = 0; y + shape.h <= grid.h; y++) {
    for (let x = 0; x + shape.w <= grid.w; x++) {
      if (!grid.fits(shape, x, y)) continue
      const g = scratchAt(3, grid)
      g.place(shape, x, y)
      if (g.lines > 0) return true
    }
  }
  return false
}

export type DealOptions = {
  readonly pool: Pool
  /** A hand-made deal for this turn, used when it can be placed in full. */
  readonly script?: readonly number[] | undefined
  readonly gentle?: boolean
  /** The chance a puffer washes in with a deal. */
  readonly puffer?: number
}

export type DealKind = "script" | "random" | "searched" | "partial" | "none"

function weighted(rng: Rng, table: readonly { shape: number; weight: number }[], total: number): number {
  let r = rng.next() * total
  for (const t of table) {
    r -= t.weight
    if (r < 0) return t.shape
  }
  return (table[table.length - 1] as { shape: number }).shape
}

/** Three pieces for the tray, and how they were chosen. */
export function deal(grid: Grid, rng: Rng, options: DealOptions): { pieces: number[]; kind: DealKind } {
  const table = poolShapes(options.pool)
  const total = table.reduce((s, t) => s + t.weight, 0)
  const withPuffer = (pieces: number[]): number[] => {
    const chance = options.puffer ?? 0
    if (chance <= 0) return pieces
    if (rng.next() >= chance) return pieces
    const slot = rng.int(3)
    const swapped = pieces.map((p, i) => (i === slot ? PUFFER : p))
    return canPlaceAll(grid, swapped) ? swapped : pieces
  }

  if (options.script && options.script.length === 3 && canPlaceAll(grid, options.script)) return { pieces: [...options.script], kind: "script" }

  let firstFair: number[] | null = null
  for (let t = 0; t < TRIES; t++) {
    const a = weighted(rng, table, total)
    const b = weighted(rng, table, total)
    let c = weighted(rng, table, total)
    const fam = (id: number) => SHAPES[id]?.family
    if (fam(a) === fam(b) && fam(b) === fam(c)) c = weighted(rng, table, total)
    const pieces = [a, b, c]
    if (!canPlaceAll(grid, pieces)) continue
    if (!options.gentle) return { pieces: withPuffer(pieces), kind: "random" }
    if (pieces.some((p) => clearsNow(grid, p))) return { pieces: withPuffer(pieces), kind: "random" }
    firstFair ??= pieces
  }
  if (firstFair) return { pieces: withPuffer(firstFair), kind: "random" }

  // Every triple of the pool, in an order the seed shuffles.
  const ids = table.map((t) => t.shape)
  for (let i = ids.length - 1; i > 0; i--) {
    const j = rng.int(i + 1)
    const tmp = ids[i] as number
    ids[i] = ids[j] as number
    ids[j] = tmp
  }
  const fitting = ids.filter((id) => grid.anyFit(SHAPES[id] as (typeof SHAPES)[number]))
  if (fitting.length === 0) return { pieces: [ids[0] as number, ids[1 % ids.length] as number, ids[2 % ids.length] as number], kind: "none" }
  const found = searchAll(grid, ids, fitting)
  if (found) return { pieces: found, kind: "searched" }
  // None can be placed in full: deal what still fits.
  const pieces = [fitting[0] as number, fitting[1 % fitting.length] as number, fitting[2 % fitting.length] as number]
  return { pieces, kind: "partial" }
}

/**
 * The first triple (as a multiset) that can be placed in full, or null. At
 * least one of its pieces fits now, so the search starts from those.
 */
export function searchAll(grid: Grid, ids: readonly number[], fitting: readonly number[] = ids.filter((id) => grid.anyFit(SHAPES[id] as (typeof SHAPES)[number]))): number[] | null {
  const seen = new Set<string>()
  for (const first of fitting) {
    for (let j = 0; j < ids.length; j++) {
      for (let k = j; k < ids.length; k++) {
        const triple = [first, ids[j] as number, ids[k] as number]
        const key = [...triple].sort((p, q) => p - q).join(",")
        if (seen.has(key)) continue
        seen.add(key)
        if (canPlaceAll(grid, triple)) return triple
      }
    }
  }
  return null
}
