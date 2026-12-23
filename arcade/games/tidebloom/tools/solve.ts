#!/usr/bin/env node
// Prove the levels: the solver plays each one, dealer and all, and its
// winning line goes to src/core/proofs.json as the par. The careful player
// (always the hint's move) plays it too, and its count is kept as `hint`.
// The move budget comes from both (`budgetFor` in levels.ts). `npm test`
// replays both lines.
//
//     node tools/solve.ts            every level
//     node tools/solve.ts 3 7 12     only these (the rest of the file is kept)
//     node tools/solve.ts --beam 400

import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { Game } from "../src/core/game.ts"
import { budgetFor, LEVELS, levelSetup, type Proof, seaBudget } from "../src/core/levels.ts"
import { carefulMove } from "../src/core/players.ts"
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

const proofs: Record<string, Proof> = { ...(PROOFS as Record<string, Proof>) }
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
  const careful = new Game(levelSetup(level, null))
  for (let i = 0; i < 300 && !careful.over; i++) {
    const m = carefulMove(careful)
    if (!m) break
    careful.playAhead(m[0], m[1], m[2])
  }
  if (careful.over !== "won") {
    console.log(`  ${String(level.number).padStart(2)}  ${level.data.name.padEnd(18)} the hints do not win it (${careful.over ?? "unfinished"})`)
    failed++
    continue
  }
  const hint = careful.moves
  proofs[String(level.number)] = { moves: found.moves.map((m) => [...m]), score: found.score, hint }
  console.log(`  ${String(level.number).padStart(2)}  ${level.data.name.padEnd(18)} par ${String(par).padStart(2)}  hint ${String(hint).padStart(2)}  budget ${level.data.fixed ? seaBudget(par) : budgetFor(par, hint, level.data.room)}  (${ms} ms)`)
}
const sorted: typeof proofs = {}
for (const key of Object.keys(proofs).sort((a, b) => Number(a) - Number(b))) sorted[key] = proofs[key] as (typeof proofs)[string]
writeFileSync(OUT, `${JSON.stringify(sorted, (_k, v) => (Array.isArray(v) && v.every((x) => typeof x === "number") ? JSON.stringify(v) : v), 1).replace(/"\[([\d,]*)\]"/g, "[$1]")}\n`)
if (failed > 0) {
  console.log(`${failed} not solved.`)
  process.exit(1)
}
