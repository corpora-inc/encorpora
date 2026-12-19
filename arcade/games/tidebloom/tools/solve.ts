#!/usr/bin/env node
// Prove the levels: the solver plays each one, dealer and all, and its
// winning line goes to src/core/proofs.json. A level's move budget is then
// its moves plus slack (`slackFor` in levels.ts). `npm test` replays every
// proof.
//
//     node tools/solve.ts            every level
//     node tools/solve.ts 3 7 12     only these (the rest of the file is kept)
//     node tools/solve.ts --beam 400

import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { Game } from "../src/core/game.ts"
import { LEVELS, levelSetup, slackFor } from "../src/core/levels.ts"
import PROOFS from "../src/core/proofs.json" with { type: "json" }
import { solve } from "../src/core/solver.ts"

const OUT = fileURLToPath(new URL("../src/core/proofs.json", import.meta.url))

const args = process.argv.slice(2)
let beam = 200
const only = new Set<number>()
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--beam") beam = Number(args[++i])
  else only.add(Number(args[i]))
}

const proofs: Record<string, { moves: number[][]; score: number }> = { ...(PROOFS as Record<string, { moves: number[][]; score: number }>) }
let failed = 0
for (const level of LEVELS) {
  if (only.size > 0 && !only.has(level.number)) continue
  const started = performance.now()
  const game = new Game(levelSetup(level, null))
  // Try a narrow beam first: a short proof from a light search is a fair par; widen if it fails.
  let found = null
  for (const width of [beam, beam * 3]) {
    found = solve(game, { beam: width, maxMoves: 60 })
    if (found) break
  }
  const ms = Math.round(performance.now() - started)
  if (!found) {
    console.log(`  ${String(level.number).padStart(2)}  ${level.data.name.padEnd(18)} NOT SOLVED (${ms} ms)`)
    failed++
    continue
  }
  const par = found.moves.length
  proofs[String(level.number)] = { moves: found.moves.map((m) => [...m]), score: found.score }
  console.log(`  ${String(level.number).padStart(2)}  ${level.data.name.padEnd(18)} par ${String(par).padStart(2)}  budget ${level.data.teach ? "none" : par + slackFor(par, level.world)}  score ${found.score}  (${ms} ms)`)
}
const sorted: typeof proofs = {}
for (const key of Object.keys(proofs).sort((a, b) => Number(a) - Number(b))) sorted[key] = proofs[key] as (typeof proofs)[string]
writeFileSync(OUT, `${JSON.stringify(sorted, (_k, v) => (Array.isArray(v) && v.every((x) => typeof x === "number") ? JSON.stringify(v) : v), 1).replace(/"\[([\d,]*)\]"/g, "[$1]")}\n`)
if (failed > 0) {
  console.log(`${failed} not solved.`)
  process.exit(1)
}
