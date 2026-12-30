#!/usr/bin/env node
// Finds the puzzle book and writes src/core/book.ts: eight chapters of eight.
//
//     node tools/puzzles.ts
//
// For each place in a chapter it finds six proven puzzles and keeps the one
// with the most going on (frogs given, frogs hopped, wrong turns on offer).

import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { CHAPTER_SIZE, CHAPTERS, Finder, mainLine, type Puzzle, puzzleRules, puzzleText, type Wish } from "../src/core/puzzles.ts"
import { hashSeed, Rng } from "../src/core/rng.ts"
import { type Board, movesFor, readBoard } from "../src/core/rules.ts"

const interest = (p: Puzzle): number => {
  const rules = puzzleRules(p)
  const b = readBoard(p.board, p.board.length) as Board
  const line = mainLine(rules, b, p.n)
  const mine = line.filter((_, i) => i % 2 === 0).map((m) => m.caps.length)
  return mine.reduce((a, n) => a + n * n, 0) + line.filter((m, i) => i % 2 === 1 && m.caps.length > 0).length * 3 + Math.min(8, movesFor(rules, b, 1).length)
}

const out: string[] = []
for (const [c, chapter] of CHAPTERS.entries()) {
  const found: { p: Puzzle; hard: number }[] = []
  for (let i = 0; i < CHAPTER_SIZE; i++) {
    const wish = chapter.wishes[i % chapter.wishes.length] as Wish
    const finder = new Finder(wish, new Rng(hashSeed(`book ${c} ${i}`)))
    let best: Puzzle | null = null
    let top = -1
    for (let k = 0; k < 6; k++) {
      let p: Puzzle | null = null
      while (!p) p = finder.step()
      const s = interest(p)
      if (s > top) {
        top = s
        best = p
      }
    }
    const p = best as Puzzle
    found.push({ p, hard: p.n * 100 + movesFor(puzzleRules(p), readBoard(p.board, p.board.length) as Board, 1).length })
  }
  found.sort((a, b) => a.hard - b.hard)
  out.push(`  // ${chapter.name}`, ...found.map((f) => `  "${puzzleText(f.p)}",`))
  console.log(`${chapter.name}: ${found.map((f) => f.p.board).join(" ")}`)
}
writeFileSync(
  fileURLToPath(new URL("../src/core/book.ts", import.meta.url)),
  `// Written by tools/puzzles.ts; proven by puzzles.test.ts. The kind of pond, the moves to the win, the board.\n\nexport const BOOK: readonly string[] = [\n${out.join("\n")}\n]\n`,
)
