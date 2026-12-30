// The human techniques, easiest first, each as a step a child could be shown:
// where to look, which squares prove it, and what follows. The grade of a
// puzzle is the hardest tier it cannot be solved without; the hint is the
// next step in the child's own grid.
//
//   tier 1 Seed    the last square of a group; the only place in a box
//   tier 2 Sprout  the only place in a line; the only number that fits
//   tier 3 Bud     a number locked in a line of a box; two squares sharing two numbers
//   tier 4 Bloom   three squares sharing three; two or three numbers with only two or three places
//   tier 5 Briar   X-wing, swordfish, and three squares in a chain (XY-wing)

import { bit, bitCount, digitsOf, only, type Shape } from "./shape.ts"

export type Tier = 1 | 2 | 3 | 4 | 5
export type Technique = "last" | "box" | "line" | "only" | "locked" | "pair" | "triple" | "hiddenPair" | "hiddenTriple" | "xwing" | "swordfish" | "xywing"

export const TIER: Readonly<Record<Technique, Tier>> = { last: 1, box: 1, line: 2, only: 2, locked: 3, pair: 3, triple: 4, hiddenPair: 4, hiddenTriple: 4, xwing: 5, swordfish: 5, xywing: 5 }

export type Step = {
  readonly tech: Technique
  /** A number put in a square, or null for a step that only rules numbers out. */
  readonly put: { readonly cell: number; readonly digit: number } | null
  /** Numbers ruled out, as bits, by square. */
  readonly out: readonly { readonly cell: number; readonly bits: number }[]
  /** The units to look at. */
  readonly units: readonly number[]
  /** The squares that prove it. */
  readonly because: readonly number[]
  /** The numbers it is about, as bits. */
  readonly digits: number
}

export type Grid = { readonly val: number[]; readonly cand: number[] }

/** What could still go in each square, from the numbers on the board, less what earlier steps ruled out. */
export function candidates(shape: Shape, val: ArrayLike<number>, removed?: ArrayLike<number>): number[] {
  const used = shape.units.map((u) => u.cells.reduce((m, c) => m | ((val[c] as number) ? bit(val[c] as number) : 0), 0))
  return Array.from({ length: shape.cells }, (_, c) => {
    if (val[c]) return 0
    let m = shape.all & ~((removed?.[c] as number | undefined) ?? 0)
    for (const u of shape.unitsOf[c] as readonly number[]) m &= ~(used[u] as number)
    return m
  })
}

const outs = (g: Grid, cells: Iterable<number>, bits: number) => {
  const list: { cell: number; bits: number }[] = []
  for (const cell of cells) {
    const b = (g.cand[cell] as number) & bits
    if (b) list.push({ cell, bits: b })
  }
  return list
}

function* combos(n: number, k: number): Generator<number[]> {
  const pick = Array.from({ length: k }, (_, i) => i)
  if (k > n) return
  while (true) {
    yield pick
    let i = k - 1
    while (i >= 0 && pick[i] === n - k + i) i--
    if (i < 0) return
    pick[i] = (pick[i] as number) + 1
    for (let j = i + 1; j < k; j++) pick[j] = (pick[j - 1] as number) + 1
  }
}

const place = (tech: Technique, cell: number, digit: number, units: number[], because: number[]): Step => ({ tech, put: { cell, digit }, out: [], units, because, digits: bit(digit) })

/** The squares holding `digit` that keep it out of the other empty squares of a unit. */
function blockers(shape: Shape, g: Grid, unit: number, cell: number, digit: number): number[] {
  const found = new Set<number>()
  for (const c of (shape.units[unit] as Shape["units"][number]).cells) {
    if (c === cell || g.val[c]) continue
    const by = (shape.peers[c] as readonly number[]).find((p) => g.val[p] === digit)
    if (by !== undefined) found.add(by)
  }
  return [...found]
}

function* last(shape: Shape, g: Grid): Generator<Step> {
  for (const [i, u] of shape.units.entries()) {
    const empty = u.cells.filter((c) => !g.val[c])
    if (empty.length !== 1) continue
    const cell = empty[0] as number
    const m = g.cand[cell] as number
    if (bitCount(m) === 1) yield place("last", cell, only(m), [i], u.cells.filter((c) => c !== cell))
  }
}

function* single(shape: Shape, g: Grid, box: boolean): Generator<Step> {
  for (const [i, u] of shape.units.entries()) {
    if ((u.kind === "box") !== box) continue
    let once = 0
    let twice = 0
    for (const c of u.cells) {
      const m = g.cand[c] as number
      twice |= once & m
      once |= m
    }
    for (const d of digitsOf(once & ~twice)) {
      const cell = u.cells.find((c) => (g.cand[c] as number) & bit(d)) as number
      yield place(box ? "box" : "line", cell, d, [i], blockers(shape, g, i, cell, d))
    }
  }
}

function* onlyFit(shape: Shape, g: Grid): Generator<Step> {
  for (let c = 0; c < shape.cells; c++) {
    const m = g.cand[c] as number
    if (bitCount(m) !== 1) continue
    const seen = new Set<number>()
    const because = (shape.peers[c] as readonly number[]).filter((p) => {
      const v = g.val[p] as number
      if (!v || seen.has(v)) return false
      seen.add(v)
      return true
    })
    yield place("only", c, only(m), [...(shape.unitsOf[c] as readonly number[])], because)
  }
}

function* locked(shape: Shape, g: Grid): Generator<Step> {
  for (const [i, u] of shape.units.entries()) {
    for (const [j, v] of shape.units.entries()) {
      if (i === j) continue
      const both = u.cells.filter((c) => v.cells.includes(c))
      if (both.length < 2 || both.length === shape.n) continue
      let inside = 0
      for (const c of both) inside |= g.cand[c] as number
      for (const c of u.cells) if (!both.includes(c)) inside &= ~(g.cand[c] as number)
      for (const d of digitsOf(inside)) {
        const out = outs(g, v.cells.filter((c) => !both.includes(c)), bit(d))
        if (out.length > 0) yield { tech: "locked", put: null, out, units: [i, j], because: both.filter((c) => (g.cand[c] as number) & bit(d)), digits: bit(d) }
      }
    }
  }
}

function* naked(shape: Shape, g: Grid, k: 2 | 3): Generator<Step> {
  for (const [i, u] of shape.units.entries()) {
    const open = u.cells.filter((c) => {
      const n = bitCount(g.cand[c] as number)
      return n >= 2 && n <= k
    })
    for (const pick of combos(open.length, k)) {
      const cells = pick.map((p) => open[p] as number)
      const m = cells.reduce((x, c) => x | (g.cand[c] as number), 0)
      if (bitCount(m) !== k) continue
      const out = outs(g, u.cells.filter((c) => !cells.includes(c)), m)
      if (out.length > 0) yield { tech: k === 2 ? "pair" : "triple", put: null, out, units: [i], because: cells, digits: m }
    }
  }
}

function* hidden(shape: Shape, g: Grid, k: 2 | 3): Generator<Step> {
  for (const [i, u] of shape.units.entries()) {
    const places = Array.from({ length: shape.n }, (_, d) => u.cells.filter((c) => (g.cand[c] as number) & (1 << d)))
    const open = places.flatMap((p, d) => (p.length >= 2 && p.length <= k ? [d] : []))
    for (const pick of combos(open.length, k)) {
      const ds = pick.map((p) => open[p] as number)
      const cells = [...new Set(ds.flatMap((d) => places[d] as number[]))]
      if (cells.length !== k) continue
      const m = ds.reduce((x, d) => x | (1 << d), 0)
      const out = outs(g, cells, shape.all & ~m)
      if (out.length > 0) yield { tech: k === 2 ? "hiddenPair" : "hiddenTriple", put: null, out, units: [i], because: cells, digits: m }
    }
  }
}

function* fish(shape: Shape, g: Grid, k: 2 | 3): Generator<Step> {
  const n = shape.n
  for (const byRow of [true, false]) {
    const at = (line: number, i: number) => (byRow ? line * n + i : i * n + line)
    for (let d = 1; d <= n; d++) {
      const where = Array.from({ length: n }, (_, line) => {
        let m = 0
        for (let i = 0; i < n; i++) if ((g.cand[at(line, i)] as number) & bit(d)) m |= 1 << i
        return m
      })
      const open = where.flatMap((m, line) => (bitCount(m) >= 2 && bitCount(m) <= k ? [line] : []))
      for (const pick of combos(open.length, k)) {
        const lines = pick.map((p) => open[p] as number)
        const cover = lines.reduce((x, l) => x | (where[l] as number), 0)
        if (bitCount(cover) !== k) continue
        const across = digitsOf(cover).map((x) => x - 1)
        const rest = Array.from({ length: n }, (_, l) => l).filter((l) => !lines.includes(l))
        const out = outs(g, rest.flatMap((l) => across.map((i) => at(l, i))), bit(d))
        if (out.length === 0) continue
        const because = lines.flatMap((l) => across.map((i) => at(l, i))).filter((c) => (g.cand[c] as number) & bit(d))
        yield { tech: k === 2 ? "xwing" : "swordfish", put: null, out, units: lines.map((l) => (byRow ? l : n + l)), because, digits: bit(d) }
      }
    }
  }
}

function* xywing(shape: Shape, g: Grid): Generator<Step> {
  const two = g.cand.flatMap((m, c) => (bitCount(m) === 2 ? [c] : []))
  for (const hinge of two) {
    const h = g.cand[hinge] as number
    const near = two.filter((c) => (shape.sees[hinge] as readonly boolean[])[c] && bitCount((g.cand[c] as number) & h) === 1)
    for (const pick of combos(near.length, 2)) {
      const a = near[pick[0] as number] as number
      const b = near[pick[1] as number] as number
      const z = (g.cand[a] as number) & (g.cand[b] as number) & ~h
      if (!z || ((g.cand[a] as number) & h) === ((g.cand[b] as number) & h)) continue
      const both = (shape.peers[a] as readonly number[]).filter((c) => c !== hinge && (shape.sees[b] as readonly boolean[])[c])
      const out = outs(g, both, z)
      if (out.length > 0) yield { tech: "xywing", put: null, out, units: [], because: [hinge, a, b], digits: z }
    }
  }
}

const FINDERS: readonly { readonly tier: Tier; readonly find: (shape: Shape, g: Grid) => Generator<Step> }[] = [
  { tier: 1, find: last },
  { tier: 1, find: (s, g) => single(s, g, true) },
  { tier: 2, find: (s, g) => single(s, g, false) },
  { tier: 2, find: onlyFit },
  { tier: 3, find: locked },
  { tier: 3, find: (s, g) => naked(s, g, 2) },
  { tier: 4, find: (s, g) => hidden(s, g, 2) },
  { tier: 4, find: (s, g) => naked(s, g, 3) },
  { tier: 4, find: (s, g) => hidden(s, g, 3) },
  { tier: 5, find: (s, g) => fish(s, g, 2) },
  { tier: 5, find: xywing },
  { tier: 5, find: (s, g) => fish(s, g, 3) },
]

/** Every step there is now, easiest first, up to a tier. */
export function* steps(shape: Shape, g: Grid, max: Tier = 5): Generator<Step> {
  for (const f of FINDERS) if (f.tier <= max) yield* f.find(shape, g)
}

export function firstStep(shape: Shape, g: Grid, max: Tier = 5): Step | null {
  for (const s of steps(shape, g, max)) return s
  return null
}

export function apply(shape: Shape, g: Grid, step: Step): void {
  if (step.put) {
    const { cell, digit } = step.put
    g.val[cell] = digit
    g.cand[cell] = 0
    for (const p of shape.peers[cell] as readonly number[]) g.cand[p] = (g.cand[p] as number) & ~bit(digit)
  }
  for (const o of step.out) g.cand[o.cell] = (g.cand[o.cell] as number) & ~o.bits
}

export type Grade = {
  /** Solved by the techniques up to `max`. A puzzle solved this way has exactly one solution: no step guesses. */
  readonly solved: boolean
  readonly tier: Tier
  readonly count: Readonly<Partial<Record<Technique, number>>>
  readonly val: number[]
}

/** Solve as a person would, always by the easiest step there is. */
export function grade(shape: Shape, givens: ArrayLike<number>, max: Tier = 5): Grade {
  const val = Array.from({ length: shape.cells }, (_, i) => givens[i] as number)
  const g: Grid = { val, cand: candidates(shape, val) }
  let left = val.filter((v) => !v).length
  let tier: Tier = 1
  const count: Partial<Record<Technique, number>> = {}
  while (left > 0) {
    const s = firstStep(shape, g, max)
    if (!s) return { solved: false, tier, count, val }
    apply(shape, g, s)
    if (s.put) left--
    count[s.tech] = (count[s.tech] ?? 0) + 1
    if (TIER[s.tech] > tier) tier = TIER[s.tech]
  }
  return { solved: true, tier, count, val }
}

/**
 * The step to show a child: a number to put in if there is one; else the
 * step that opens one, if a single step does; else the easiest there is.
 */
export function nextStep(shape: Shape, val: ArrayLike<number>, removed: ArrayLike<number>): Step | null {
  const g: Grid = { val: Array.from(val), cand: candidates(shape, val, removed) }
  const first = firstStep(shape, g)
  if (!first || first.put) return first
  let tries = 0
  for (const s of steps(shape, g)) {
    if (s.put) return s
    if (tries++ > 10) break
    const after: Grid = { val: g.val, cand: [...g.cand] }
    apply(shape, after, s)
    if (firstStep(shape, after, 2)) return s
  }
  return first
}
