#!/usr/bin/env node
// Makes the pack: node tools/puzzles.ts writes src/core/puzzles.json, 120
// puzzles in five baskets of 24, easier first. Each is proven as it is made,
// and proven again by src/core/puzzles.test.ts.

import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { type Puzzle, type PuzzleKind, PuzzleMaker, SAVE_DEPTH } from "../src/core/puzzles.ts"

const BASKETS: readonly (readonly (readonly [PuzzleKind, number, number])[])[] = [
  [["win", 1, 6], ["win", 2, 18]],
  [["win", 2, 18], ["save", SAVE_DEPTH, 6]],
  [["win", 3, 24]],
  [["win", 3, 14], ["save", SAVE_DEPTH, 10]],
  [["win", 4, 24]],
]

const seen = new Set<string>()
const out: Puzzle[] = []
let seed = 1
for (const basket of BASKETS) {
  const list: Puzzle[] = []
  for (const [kind, n, count] of basket) {
    const some: Puzzle[] = []
    while (some.length < count) {
      const p = new PuzzleMaker(seed++, kind, n).finish()
      // No two alike, and no one column the answer to everything.
      if (seen.has(p.moves) || some.slice(-2).filter((q) => q.key === p.key).length === 2) continue
      seen.add(p.moves)
      some.push(p)
    }
    // Fuller trellises are harder to read.
    list.push(...some.sort((a, b) => a.moves.length - b.moves.length))
  }
  out.push(...list)
}
writeFileSync(fileURLToPath(new URL("../src/core/puzzles.json", import.meta.url)), `[\n${out.map((p) => JSON.stringify([p.kind === "save" ? "s" : "w", p.n, p.moves, p.key])).join(",\n")}\n]\n`)
console.log(`${out.length} puzzles, from ${seed - 1} seeds`)
