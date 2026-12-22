// Makes a puzzle of an asked grade from a seed: a full board, then squares
// opened one by one while the puzzle can still be solved by the techniques of
// that grade. A puzzle solved by logic has one solution; `tools/bank.ts`
// checks that again with the searcher before a puzzle is kept.

import { Rng } from "./rng.ts"
import { search } from "./solve.ts"
import { plainBoxes, type Shape, type Size } from "./shape.ts"
import { grade, type Tier } from "./teach.ts"

/** The fewest givens to leave: an easy board stays full enough to be easy. */
const FLOOR: Readonly<Record<Size, readonly [number, number, number, number, number]>> = {
  4: [5, 4, 0, 0, 0],
  6: [17, 12, 8, 0, 0],
  9: [38, 31, 26, 0, 0],
}

function shuffled(n: number, rng: Rng): number[] {
  const a = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = rng.int(i + 1)
    const t = a[i] as number
    a[i] = a[j] as number
    a[j] = t
  }
  return a
}

export function fullBoard(shape: Shape, rng: Rng): number[] | null {
  return search(shape, new Array(shape.cells).fill(0), 1, rng, 4000).first
}

/** One try. Null when it does not come out at the asked grade. */
export function makePuzzle(shape: Shape, tier: Tier, seed: number): number[] | null {
  const rng = new Rng(seed)
  const full = fullBoard(shape, rng)
  if (!full) return null
  const grid = [...full]
  // The smallest boards come fuller and emptier, so one grade has room to grow in.
  const floor = (FLOOR[shape.n][tier - 1] as number) + (shape.n === 4 && tier === 1 ? seed % 4 : 0)
  let givens = shape.cells
  for (const c of shuffled(shape.cells, rng)) {
    if (givens <= floor) break
    const keep = grid[c] as number
    grid[c] = 0
    if (grade(shape, grid, tier).solved) givens--
    else grid[c] = keep
  }
  return grade(shape, grid, tier).tier === tier ? grid : null
}

/** Whether every patch is one piece. */
export function connected(n: number, box: readonly number[]): boolean {
  for (let b = 0; b < n; b++) {
    const cells = box.flatMap((x, i) => (x === b ? [i] : []))
    if (cells.length !== n) return false
    const seen = new Set([cells[0] as number])
    const todo = [cells[0] as number]
    while (todo.length > 0) {
      const c = todo.pop() as number
      for (const d of beside(n, c)) {
        if (box[d] !== b || seen.has(d)) continue
        seen.add(d)
        todo.push(d)
      }
    }
    if (seen.size !== n) return false
  }
  return true
}

const beside = (n: number, c: number): number[] => {
  const x = c % n
  const out: number[] = []
  if (x > 0) out.push(c - 1)
  if (x < n - 1) out.push(c + 1)
  if (c >= n) out.push(c - n)
  if (c < n * (n - 1)) out.push(c + n)
  return out
}

/** Patches: the plain boxes with squares traded over their edges, each still one piece. */
export function makePatches(n: Size, seed: number): string {
  const rng = new Rng(seed)
  const box = plainBoxes(n)
  let trades = 0
  for (let i = 0; i < 6000 && trades < n * 5; i++) {
    const a = rng.int(n * n)
    const b = rng.int(n * n)
    const pa = box[a] as number
    const pb = box[b] as number
    if (pa === pb || !beside(n, a).some((c) => box[c] === pb) || !beside(n, b).some((c) => box[c] === pa)) continue
    box[a] = pb
    box[b] = pa
    if (connected(n, box)) trades++
    else {
      box[a] = pa
      box[b] = pb
    }
  }
  return box.map((b) => String.fromCharCode(97 + b)).join("")
}


