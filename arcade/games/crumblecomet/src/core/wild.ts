// Walls made from a seed: the same both sides, as a baker would lay them. One
// rule says where there are blocks and another of which kind, so that two
// walls differ in shape and not only in kind. A seed is the same wall for ever.

import { stream } from "../../../../parts/rng/index.ts"
import { COLS, freePieces, type Kind, SKIES } from "./bakes.ts"

type Rule = (x: number, y: number, a: number, b: number) => boolean
/** `x` counts from the middle out, 0 to 4; `y` down from the top. */
const SHAPES: readonly Rule[] = [
  (x, y, a) => (x + y + a) % 3 !== 0,
  (x, y, a) => y <= 2 + a || x >= 2,
  (x, y, _a, b) => x + Math.abs(y - 3) <= 4 && x + Math.abs(y - 3) !== b,
  (x, y, a) => (y + a) % 2 === 0 || x === a + 1,
  (x, y, a) => x % 2 === a % 2 || y === 2 || y === 5,
  (x, y) => y >= x - 1 && y <= x + 3,
  (x, y, a) => Math.floor((x + a) / 2) % 2 === Math.floor(y / 2) % 2 || y === 0,
  (x, y, _a, b) => Math.max(x * 1.3, Math.abs(y - 3)) >= 1.6 + b * 0.4,
  (x, y, a) => (x * x + y * (a + 2)) % 5 !== 0,
  (x, y) => y !== 3 && !(x === 0 && y > 3),
]
const LAID: readonly Rule[] = [
  (_x, y, a) => y === a + 1,
  (x, _y, a) => x === a,
  (x, y, a) => (x + y) % 3 === a % 3,
  (x, y, a, b) => x + Math.abs(y - 3) === 1 + ((a + b) % 3),
  (x, y) => x % 2 === 1 && y % 2 === 1,
]

export const WILD_LEAST = 24
export const WILD_MOST = 40

export function wild(seed: number, sky: number): string[] {
  const rng = stream(seed, "wall")
  const place = SKIES[sky] ?? (SKIES[0] as (typeof SKIES)[number])
  const extra = place.kinds.filter((k) => k !== "b" && k !== "j")
  for (;;) {
    const rows = rng.between(5, 7)
    const shape = rng.pick(SHAPES)
    const [a, b] = [rng.int(3), rng.int(3)]
    const half: (Kind | null)[][] = Array.from({ length: rows }, (_, y) => Array.from({ length: COLS / 2 }, (_, x) => (shape(x, y, a, b) ? "b" : null)))
    const cells = half.flatMap((row, y) => row.flatMap((k, x) => (k ? [[x, y] as const] : [])))
    if (cells.length * 2 < WILD_LEAST || cells.length * 2 > WILD_MOST || freePieces(half.map((row) => [...[...row].reverse(), ...row].map((k) => k ?? ".").join(""))) > 0) continue
    // Two of the sky's kinds at most, or the wall says nothing.
    for (const kind of rng.shuffle([...extra]).slice(0, 2)) {
      const laid = rng.pick(LAID)
      const [c, d] = [rng.int(3), rng.int(3)]
      let most = kind === "k" ? 3 : kind === "p" ? 3 : 8
      for (const [x, y] of cells) if (most > 0 && laid(x, y, c, d)) {
        ;(half[y] as (Kind | null)[])[x] = kind
        most -= 1
      }
    }
    const [jx, jy] = rng.pick(cells)
    ;(half[jy] as (Kind | null)[])[jx] = "j"
    return half.map((row) => [...[...row].reverse(), ...row].map((k) => k ?? ".").join(""))
  }
}
