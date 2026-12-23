#!/usr/bin/env node
// Find the deals a won pool is played again with: for each hand-drawn pool
// past the teaching ones, seeds the careful player wins inside the three-shell
// line with no tide. Written to src/core/deals.json, so nothing is searched
// for while a child waits.
//
//     node tools/deals.ts

import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { Game } from "../src/core/game.ts"
import { LEVELS } from "../src/core/levels.ts"
import { carefulMove } from "../src/core/players.ts"
import { Rng } from "../src/core/rng.ts"
import { dealSetup } from "../src/replay.ts"

const EACH = 24
const out: Record<string, number[]> = {}
for (const level of LEVELS) {
  if (level.data.teach || level.data.fixed || level.budget === null) continue
  const rng = new Rng(level.number * 7919)
  const good: number[] = []
  const hands = new Set<string>()
  for (let t = 0; t < 20_000 && good.length < EACH; t++) {
    const seed = 1 + rng.int(0x7ffffffe)
    const g = new Game(dealSetup(level, seed))
    const hand = g.tray.join()
    if (hands.has(hand)) continue
    while (!g.over && g.tides === 0 && g.moves < level.budget) {
      const m = carefulMove(g)
      if (!m) break
      g.playAhead(m[0], m[1], m[2])
    }
    if (g.over !== "won" || g.tides > 0) continue
    hands.add(hand)
    good.push(seed)
  }
  console.log(`  ${String(level.number).padStart(2)}  ${level.data.name.padEnd(18)} ${good.length} deals`)
  out[String(level.number)] = good
}
writeFileSync(fileURLToPath(new URL("../src/core/deals.json", import.meta.url)), `{\n${Object.entries(out).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(",\n")}\n}\n`)
