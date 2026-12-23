// The searcher: counts solutions by trying, with no human technique in it.
// It proves a puzzle has exactly one solution, and finds that solution.

import type { Rng } from "./rng.ts"
import { bitCount, only, type Shape } from "./shape.ts"

export type Search = { readonly count: number; readonly first: number[] | null; readonly nodes: number }

/** Solutions of `grid` (0: empty), stopping at `limit`. With an `rng` the numbers are tried in a shuffled order. */
export function search(shape: Shape, grid: ArrayLike<number>, limit = 2, rng: Rng | null = null, maxNodes = Number.POSITIVE_INFINITY): Search {
  const val = Array.from({ length: shape.cells }, (_, i) => grid[i] as number)
  const used = new Array<number>(shape.units.length).fill(0)
  const empty: number[] = []
  for (let c = 0; c < shape.cells; c++) {
    const v = val[c] as number
    if (v === 0) {
      empty.push(c)
      continue
    }
    for (const u of shape.unitsOf[c] as readonly number[]) {
      if ((used[u] as number) & (1 << (v - 1))) return { count: 0, first: null, nodes: 0 }
      used[u] = (used[u] as number) | (1 << (v - 1))
    }
  }
  let count = 0
  let nodes = 0
  let first: number[] | null = null
  const free = (c: number) => {
    let m = 0
    for (const u of shape.unitsOf[c] as readonly number[]) m |= used[u] as number
    return shape.all & ~m
  }
  const go = (left: number): void => {
    if (nodes++ > maxNodes) return
    if (left === 0) {
      count++
      first ??= [...val]
      return
    }
    // The square with the fewest numbers left goes next.
    let at = -1
    let best = 99
    let bits = 0
    for (let i = 0; i < left; i++) {
      const m = free(empty[i] as number)
      const k = bitCount(m)
      if (k < best) {
        best = k
        at = i
        bits = m
        if (k <= 1) break
      }
    }
    if (best === 0) return
    if (best > 1) {
      // No square is certain: is there a number with one place left in a group, or none?
      for (const [i, u] of shape.units.entries()) {
        let once = 0
        let twice = 0
        for (const c of u.cells) {
          if (val[c]) continue
          const m = free(c)
          twice |= once & m
          once |= m
        }
        if ((once | (used[i] as number)) !== shape.all) return
        const lone = once & ~twice
        if (!lone) continue
        bits = lone & -lone
        at = empty.findIndex((c, k) => k < left && u.cells.includes(c) && (free(c) & bits) !== 0)
        break
      }
    }
    const c = empty[at] as number
    empty[at] = empty[left - 1] as number
    empty[left - 1] = c
    const tries: number[] = []
    for (let m = bits; m; m &= m - 1) tries.push(m & -m)
    if (rng) for (let i = tries.length - 1; i > 0; i--) {
      const j = rng.int(i + 1)
      const t = tries[i] as number
      tries[i] = tries[j] as number
      tries[j] = t
    }
    for (const b of tries) {
      val[c] = only(b)
      for (const u of shape.unitsOf[c] as readonly number[]) used[u] = (used[u] as number) | b
      go(left - 1)
      for (const u of shape.unitsOf[c] as readonly number[]) used[u] = (used[u] as number) & ~b
      if (count >= limit || nodes > maxNodes) break
    }
    val[c] = 0
    empty[left - 1] = empty[at] as number
    empty[at] = c
  }
  go(empty.length)
  return { count, first, nodes }
}
