#!/usr/bin/env node
// Simulated children on every level and in endless:
//
//   careless: a young child: takes a clear it can see half the time, else
//             drops a piece anywhere it fits. Many runs a level.
//   careful:  an older child who thinks one placement ahead (the hint).
//             Levels deal the same hand for the same moves, so one run.
//
//     node tools/players.ts            every level, then endless
//     node tools/players.ts 1-10       some levels
//
// Prints, per level: the careless child's wins (out of moves, no room) and
// shells, and the careful child's moves against the par and budget.

import { Board } from "../src/core/board.ts"
import { Game } from "../src/core/game.ts"
import { LEVELS, type LevelRef, levelSetup, shellsFor } from "../src/core/levels.ts"
import { carefulMove, carelessMove } from "../src/core/players.ts"
import { Rng } from "../src/core/rng.ts"
import { POOLS } from "../src/core/shapes.ts"

const RUNS = 60

function range(arg: string | undefined): LevelRef[] {
  if (!arg) return [...LEVELS]
  const [a, b] = arg.split("-").map(Number) as [number, number | undefined]
  return LEVELS.filter((l) => l.number >= a && l.number <= (b ?? a))
}

function playLevel(level: LevelRef, pick: (g: Game) => ReturnType<typeof carefulMove>): Game {
  const game = new Game(levelSetup(level))
  for (let i = 0; i < 200 && !game.over; i++) {
    const m = pick(game)
    if (!m) break
    game.playAhead(m[0], m[1], m[2])
  }
  return game
}

const pct = (n: number, of: number) => `${Math.round((n / of) * 100)}%`.padStart(4)

let carelessWins = 0
let carelessRuns = 0
let carefulWins = 0
const levels = process.argv[2] === "endless" ? [] : range(process.argv[2])
console.log("level  name                 par budget | careless: won  moves-out stuck  shells | careful: moves shells")
for (const level of levels) {
  let won = 0
  let out = 0
  let stuck = 0
  let shells = 0
  for (let r = 0; r < RUNS; r++) {
    const rng = new Rng(1000 + r * 7919)
    const g = playLevel(level, (game) => carelessMove(game, rng))
    if (g.over === "won") {
      won += 1
      shells += shellsFor(level, g.moves)
    } else if (g.over === "moves") out += 1
    else stuck += 1
  }
  carelessWins += won
  carelessRuns += RUNS
  const careful = playLevel(level, carefulMove)
  if (careful.over === "won") carefulWins += 1
  const cShells = careful.over === "won" ? String(shellsFor(level, careful.moves)) : careful.over === "moves" ? "out of moves" : "no room"
  console.log(
    `${String(level.number).padStart(5)}  ${level.data.name.padEnd(20)} ${String(level.par ?? "-").padStart(3)} ${String(level.budget ?? "-").padStart(6)} | ${pct(won, RUNS)} ${pct(out, RUNS).padStart(10)} ${pct(stuck, RUNS).padStart(5)} ${(won > 0 ? (shells / won).toFixed(1) : "-").padStart(7)} | ${String(careful.moves).padStart(13)} ${cShells}`,
  )
}
console.log(`careless: ${carelessWins} of ${carelessRuns} runs won (${pct(carelessWins, carelessRuns).trim()}); careful: ${carefulWins} of ${levels.length} levels won`)

if (!process.argv[2] || process.argv[2] === "endless") {
  // Endless: how long a run lasts and what it scores.
  const ENDLESS = 40
  for (const who of ["careless", "careful"] as const) {
    const scores: number[] = []
    const lengths: number[] = []
    let ms = 0
    for (let r = 0; r < (who === "careful" ? ENDLESS / 4 : ENDLESS); r++) {
      const rng = new Rng(77 + r * 104729)
      const game = new Game({ mode: "endless", board: new Board(8, 8), goals: [], budget: null, pool: POOLS.easy, seed: 5000 + r })
      const t = performance.now()
      for (let i = 0; i < 2000 && !game.over; i++) {
        const m = who === "careful" ? carefulMove(game) : carelessMove(game, rng)
        if (!m) break
        game.playAhead(m[0], m[1], m[2])
      }
      ms += performance.now() - t
      scores.push(game.score)
      lengths.push(game.moves)
    }
    scores.sort((a, b) => a - b)
    lengths.sort((a, b) => a - b)
    const mid = (a: number[]) => a[a.length >> 1]
    console.log(
      `endless ${who.padEnd(8)}: ${scores.length} runs, moves median ${mid(lengths)} (min ${lengths[0]}, max ${lengths.at(-1)}), points median ${mid(scores)} (min ${scores[0]}, max ${scores.at(-1)})${who === "careful" ? `, ${(ms / lengths.reduce((a, b) => a + b, 0)).toFixed(1)} ms a hint` : ""}`,
    )
  }
}
