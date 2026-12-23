#!/usr/bin/env node
// Makes the bank of puzzles (src/core/bank.json) and proves each one as it is
// kept: the searcher finds exactly one solution, and the techniques of one
// tier less do not solve it. Deterministic: the same command, the same bank.
//
//     node tools/bank.ts            prints how many of each kind, writes the bank (about seven minutes)
//     node tools/bank.ts 4-plain-1  only that kind, the others kept as they are

import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { type BankData, type Kind, kindKey, pack } from "../src/core/bank.ts"
import { makePatches, makePuzzle } from "../src/core/maker.ts"
import { hashSeed } from "../src/core/rng.ts"
import { search } from "../src/core/solve.ts"
import { makeShape, PATTERNS, type Pattern, SIZES, type Size } from "../src/core/shape.ts"
import { grade, type Tier } from "../src/core/teach.ts"

const WANT: Record<Size, Partial<Record<Pattern, readonly [number, number, number, number, number]>>> = {
  4: { plain: [80, 0, 0, 0, 0], cross: [30, 30, 0, 0, 0], patch: [30, 30, 0, 0, 0] },
  6: { plain: [60, 60, 60, 0, 0], cross: [0, 40, 40, 30, 0], patch: [40, 40, 40, 30, 0] },
  9: { plain: [70, 80, 80, 70, 60], cross: [0, 40, 40, 40, 0], patch: [0, 40, 40, 40, 0], panes: [0, 40, 40, 40, 0] },
}
const LAYOUTS: Record<Size, number> = { 4: 6, 6: 14, 9: 24 }
/** Stop looking for a kind after this many tries in a row with nothing. */
const PATIENCE = 4000

const OUT = fileURLToPath(new URL("../src/core/bank.json", import.meta.url))
const asked = process.argv.slice(2)
const kept: BankData | null = asked.length > 0 ? (JSON.parse(readFileSync(OUT, "utf8")) as BankData) : null

const patches: Record<string, string[]> = {}
for (const n of SIZES) {
  const list = new Set<string>()
  for (let s = 1; list.size < LAYOUTS[n] && s < 2000; s++) {
    const regions = makePatches(n, hashSeed(`patch ${n} ${s}`))
    const seen = search(makeShape(n, "patch", regions), new Array(n * n).fill(0), 1, null, 20000)
    if (seen.count > 0) list.add(regions)
  }
  patches[String(n)] = [...list]
}

const puzzles: Record<string, string> = {}
for (const size of SIZES) {
  for (const pattern of PATTERNS) {
    const want = WANT[size][pattern]
    if (!want) continue
    for (const [i, count] of want.entries()) {
      if (count === 0) continue
      const tier = (i + 1) as Tier
      const kind: Kind = { size, pattern, tier }
      if (kept && !asked.includes(kindKey(kind))) {
        const same = kept.puzzles[kindKey(kind)]
        if (same) puzzles[kindKey(kind)] = same
        continue
      }
      const started = Date.now()
      const kinds = new Set<string>()
      let dry = 0
      let tries = 0
      let clues = 0
      while (kinds.size < count && dry < PATIENCE) {
        tries++
        dry++
        const layout = tries % (patches[String(size)]?.length ?? 1)
        const regions = pattern === "patch" ? (patches[String(size)]?.[layout] as string) : ""
        const shape = makeShape(size, pattern, regions)
        const grid = makePuzzle(shape, tier, hashSeed(`${kindKey(kind)} ${tries}`))
        if (!grid) continue
        if (search(shape, grid, 2).count !== 1) throw new Error(`${kindKey(kind)}: not one solution`)
        if (tier > 1 && grade(shape, grid, (tier - 1) as Tier).solved) throw new Error(`${kindKey(kind)}: easier than its grade`)
        const text = (pattern === "patch" ? `${layout}:` : "") + pack(grid)
        if (kinds.has(text)) continue
        kinds.add(text)
        clues += grid.filter(Boolean).length
        dry = 0
      }
      console.log(`${kindKey(kind).padEnd(12)} ${String(kinds.size).padStart(3)} of ${count}, ${tries} tries, ${(clues / Math.max(1, kinds.size)).toFixed(1)} givens, ${((Date.now() - started) / 1000).toFixed(1)} s`)
      if (kinds.size >= Math.min(12, count)) puzzles[kindKey(kind)] = [...kinds].join(" ")
    }
  }
}
writeFileSync(OUT, `${JSON.stringify({ patches, puzzles }, null, 1)}\n`)
