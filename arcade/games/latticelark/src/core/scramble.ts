// Deals a puzzle from the bank: the numbers renamed, the board turned or
// mirrored, rows and columns swapped where the pattern allows it. None of
// this changes how many solutions a puzzle has or which techniques it needs,
// because no rule and no technique knows one number, row or side from
// another (`bank.test.ts` checks that on scrambled boards).

import { type Base, entries, type Kind, readEntry } from "./bank.ts"
import { lessonFor } from "./reason.ts"
import { hashSeed, Rng } from "./rng.ts"
import { boxSize, makeShape, type Pattern, type Shape, type Size } from "./shape.ts"
import { grade } from "./teach.ts"

export type Puzzle = { readonly kind: Kind; readonly shape: Shape; readonly regions: string; readonly givens: readonly number[]; readonly solution: readonly number[] }

const shuffle = <T>(list: T[], rng: Rng): T[] => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng.int(i + 1)
    const t = list[i] as T
    list[i] = list[j] as T
    list[j] = t
  }
  return list
}

/** Lines in bands of `band`: the bands shuffled, and the lines inside each. */
const bands = (n: number, band: number, rng: Rng): number[] =>
  shuffle(Array.from({ length: n / band }, (_, i) => i), rng).flatMap((b) => shuffle(Array.from({ length: band }, (_, i) => b * band + i), rng))

/** An order of the lines, used for rows and columns alike, that keeps both diagonals (and the panes) where they are. */
function mirrorOrder(n: Size, pattern: Pattern, rng: Rng): number[] {
  const order = Array.from({ length: n }, (_, i) => i)
  const swap = (a: number, b: number) => {
    const t = order[a] as number
    order[a] = order[b] as number
    order[b] = t
  }
  if (pattern === "panes") {
    if (rng.int(2)) swap(1, 2)
    if (rng.int(2)) swap(6, 7)
    return order
  }
  if (n === 6) {
    if (rng.int(2)) {
      swap(0, 1)
      swap(4, 5)
    }
    return order
  }
  const band = n === 9 ? 3 : 2
  const first = shuffle(Array.from({ length: band }, (_, i) => i), rng)
  first.forEach((x, i) => {
    order[i] = x
    order[n - 1 - i] = n - 1 - x
  })
  if (n === 9 && rng.int(2)) swap(3, 5)
  return order
}

export function scramble(size: Size, pattern: Pattern, base: Base, seed: number): Base {
  const rng = new Rng(seed)
  const n = size
  const [bw, bh] = boxSize(n)
  let rows = Array.from({ length: n }, (_, i) => i)
  let cols = [...rows]
  if (pattern === "plain") {
    rows = bands(n, bh, rng)
    cols = bands(n, bw, rng)
  } else if (pattern !== "patch") {
    rows = mirrorOrder(n, pattern, rng)
    cols = rows
  }
  if (rng.int(2)) rows = [...rows].reverse()
  if (rng.int(2)) cols = [...cols].reverse()
  // Turning a 6x6 board would stand its boxes on end.
  const turn = rng.int(2) === 1 && (bw === bh || pattern === "patch")
  const names = shuffle(Array.from({ length: n }, (_, i) => i + 1), rng)
  const from = (c: number) => {
    const r = Math.floor(c / n)
    const x = c % n
    return turn ? (rows[x] as number) * n + (cols[r] as number) : (rows[r] as number) * n + (cols[x] as number)
  }
  const givens = Array.from({ length: n * n }, (_, c) => {
    const v = base.givens[from(c)] as number
    return v === 0 ? 0 : (names[v - 1] as number)
  })
  let regions = ""
  if (base.regions) {
    // Patches are named afresh in reading order, so the same layout always reads the same.
    const order = new Map<string, string>()
    for (let c = 0; c < n * n; c++) {
      const ch = base.regions[from(c)] as string
      if (!order.has(ch)) order.set(ch, String.fromCharCode(97 + order.size))
      regions += order.get(ch)
    }
  }
  return { givens, regions }
}

/** The puzzle a seed names, the same on every device. `turn` walks the bank, so none comes back until all have been dealt. */
export function deal(kind: Kind, turn: number, seed: number): Puzzle {
  const list = entries(kind)
  if (list.length === 0) throw new Error(`no puzzles of the kind ${kind.size} ${kind.pattern} ${kind.tier}`)
  const start = hashSeed(`start ${seed}`) % list.length
  // A stride that shares no factor with the length visits every entry.
  let stride = 1 + (hashSeed(`stride ${seed}`) % list.length)
  while (gcd(stride, list.length) !== 1) stride++
  const base = readEntry(kind, list[(start + turn * stride) % list.length] as string)
  const { givens, regions } = scramble(kind.size, kind.pattern, base, hashSeed(`deal ${seed} ${turn} ${kind.size}${kind.pattern}${kind.tier}`))
  const shape = makeShape(kind.size, kind.pattern, regions)
  // Solved by its own techniques, a few ms at most: the searcher can take longer on a sparse board.
  const { solved, val } = grade(shape, givens, kind.tier)
  if (!solved) throw new Error("a dealt puzzle must be solved by its own techniques")
  return { kind, shape, regions, givens, solution: val }
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))

/** For a child's very first puzzle: the next one on their walk that begins with a group only one square short, so that the first thing shown is the plainest. */
export function firstTurn(kind: Kind, turn: number, salt: number): number {
  for (let t = turn; t < turn + 60; t++) {
    const p = deal(kind, t, salt)
    let val = [...p.givens]
    const kinds = new Set<string>()
    let shown = true
    for (let first = true; val.includes(0); first = false) {
      const l = lessonFor(p.shape, val, kinds)
      if (!l || (first && l.kind === "all")) {
        shown = false
        break
      }
      kinds.add(l.kind)
      val = val.map((v, c) => (c === l.goal ? l.digit : v))
    }
    if (shown && kinds.has("row") && kinds.has("col") && kinds.has("box")) return t
  }
  return turn
}
