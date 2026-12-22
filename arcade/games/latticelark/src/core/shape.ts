// A board's geometry: its size, its boxes (or patches), and every group of
// squares that must hold each number once. All the rules, the solver, the
// human techniques and the picture read this and nothing else, so a new
// pattern is only a new list of units.

export type Size = 4 | 6 | 9
export type Pattern = "plain" | "cross" | "patch" | "panes"
export type UnitKind = "row" | "col" | "box" | "diag" | "pane"

export type Unit = { readonly kind: UnitKind; readonly index: number; readonly cells: readonly number[] }

export type Shape = {
  readonly n: Size
  readonly pattern: Pattern
  readonly cells: number
  /** Each square's box (or patch). */
  readonly box: readonly number[]
  readonly units: readonly Unit[]
  /** The units each square is in. */
  readonly unitsOf: readonly (readonly number[])[]
  /** Every other square a square shares a unit with. */
  readonly peers: readonly (readonly number[])[]
  readonly sees: readonly (readonly boolean[])[]
  /** All the numbers, as bits: bit 0 is the number 1. */
  readonly all: number
}

export const SIZES: readonly Size[] = [4, 6, 9]
export const PATTERNS: readonly Pattern[] = ["plain", "cross", "patch", "panes"]

/** Box width and height: 2x2, 3x2, 3x3. */
export const boxSize = (n: Size): readonly [number, number] => (n === 4 ? [2, 2] : n === 6 ? [3, 2] : [3, 3])

export function plainBoxes(n: Size): number[] {
  const [bw, bh] = boxSize(n)
  const across = n / bw
  return Array.from({ length: n * n }, (_, c) => Math.floor(Math.floor(c / n) / bh) * across + Math.floor((c % n) / bw))
}

const cache = new Map<string, Shape>()

/** `regions`: the patches of a "patch" board, one letter a square. */
export function makeShape(n: Size, pattern: Pattern, regions = ""): Shape {
  const key = `${n}${pattern}${regions}`
  const known = cache.get(key)
  if (known) return known
  const cells = n * n
  const box = pattern === "patch" ? [...regions].map((ch) => ch.charCodeAt(0) - 97) : plainBoxes(n)
  if (box.length !== cells) throw new Error(`a ${n}x${n} patch board needs ${cells} letters, not ${box.length}`)
  const units: Unit[] = []
  const add = (kind: UnitKind, index: number, list: number[]) => {
    if (list.length !== n) throw new Error(`${kind} ${index} has ${list.length} squares, not ${n}`)
    units.push({ kind, index, cells: list })
  }
  const line = Array.from({ length: n }, (_, i) => i)
  for (const r of line) add("row", r, line.map((c) => r * n + c))
  for (const c of line) add("col", c, line.map((r) => r * n + c))
  for (const b of line) add("box", b, box.flatMap((x, i) => (x === b ? [i] : [])))
  if (pattern === "cross") {
    add("diag", 0, line.map((i) => i * n + i))
    add("diag", 1, line.map((i) => i * n + (n - 1 - i)))
  }
  if (pattern === "panes") {
    if (n !== 9) throw new Error("four panes need a 9x9 board")
    ;[1, 5].forEach((r0, i) => {
      ;[1, 5].forEach((c0, j) => {
        add("pane", i * 2 + j, [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => (r0 + r) * 9 + c0 + c)))
      })
    })
  }
  const unitsOf: number[][] = Array.from({ length: cells }, () => [])
  units.forEach((u, i) => {
    for (const c of u.cells) (unitsOf[c] as number[]).push(i)
  })
  const sees = Array.from({ length: cells }, () => new Array<boolean>(cells).fill(false))
  for (const u of units) for (const a of u.cells) for (const b of u.cells) if (a !== b) (sees[a] as boolean[])[b] = true
  const peers = sees.map((row) => row.flatMap((yes, i) => (yes ? [i] : [])))
  // A patch may be a plain box or even a row; two units with the same squares would teach the same thing twice, and harm nothing.
  const shape: Shape = { n, pattern, cells, box, units, unitsOf, peers, sees, all: (1 << n) - 1 }
  cache.set(key, shape)
  return shape
}

export const bitCount = (m: number): number => {
  let n = 0
  for (let x = m; x; x &= x - 1) n++
  return n
}
/** The numbers in a set of bits, 1 first. */
export const digitsOf = (m: number): number[] => {
  const out: number[] = []
  for (let d = 1; m >> (d - 1); d++) if ((m >> (d - 1)) & 1) out.push(d)
  return out
}
export const bit = (d: number): number => 1 << (d - 1)
/** The one number in a set of one. */
export const only = (m: number): number => 32 - Math.clz32(m)
