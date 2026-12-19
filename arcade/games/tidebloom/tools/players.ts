#!/usr/bin/env node
// Simulated children on every level and in endless (`src/core/players.ts`):
//
//   careless: a young child: takes a clear it can see half the time, else
//             drops a piece anywhere it fits. Many runs a level.
//   middle:   takes the biggest clear it sees most of the time, else puts a
//             piece snugly, toward full lines. No lookahead. Many runs.
//   careful:  thinks one placement ahead (the hint). Levels deal the same
//             hand for the same moves, so one run.
//
//     node tools/players.ts            every level, then endless
//     node tools/players.ts 1-10       some levels
//     node tools/players.ts endless
//
// A level is never lost: when nothing fits the tide comes in, and each tide
// costs a shell. Prints, per level: the lines (three shells within the first,
// two within the second), and each player's finishes, moves, tides and
// shells; then each world's mean shells.

import { Board } from "../src/core/board.ts"
import { Game } from "../src/core/game.ts"
import { LEVELS, type LevelRef, levelSetup, shellsFor, twoLine, WORLDS } from "../src/core/levels.ts"
import { carefulMove, carelessMove, middleMove } from "../src/core/players.ts"
import { Rng } from "../src/core/rng.ts"
import { POOLS } from "../src/core/shapes.ts"

const RUNS = { careless: 60, middle: 40 }
const MAX_MOVES = 400

function range(arg: string | undefined): LevelRef[] {
  if (!arg) return [...LEVELS]
  const [a, b] = arg.split("-").map(Number) as [number, number | undefined]
  return LEVELS.filter((l) => l.number >= a && l.number <= (b ?? a))
}

function playLevel(level: LevelRef, pick: (g: Game) => ReturnType<typeof carefulMove>): Game {
  const game = new Game(levelSetup(level))
  for (let i = 0; i < MAX_MOVES && !game.over; i++) {
    const m = pick(game)
    if (!m) break
    game.playAhead(m[0], m[1], m[2])
  }
  return game
}

type Tally = { runs: number; won: number; moves: number[]; tides: number[]; shells: number[] }
const tally = (): Tally => ({ runs: 0, won: 0, moves: [], tides: [], shells: [] })
const mid = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y)
  return s.length === 0 ? 0 : (s[s.length >> 1] as number)
}
const mean = (a: number[]) => (a.length === 0 ? 0 : a.reduce((x, y) => x + y, 0) / a.length)
const pct = (n: number, of: number) => `${Math.round((n / Math.max(1, of)) * 100)}%`

function record(t: Tally, level: LevelRef, g: Game): void {
  t.runs += 1
  t.moves.push(g.moves)
  t.tides.push(g.tides)
  if (g.over === "won") {
    t.won += 1
    t.shells.push(shellsFor(level, g.moves, g.tides))
  }
}

const share = (t: Tally, n: number) => pct(t.shells.filter((s) => s === n).length, t.runs).padStart(4)

const levels = process.argv[2] === "endless" ? [] : range(process.argv[2])
if (levels.length > 0) {
  console.log("level  name                 3sh 2sh | careless: done moves tides(max) shells | middle: done moves tides  3sh  2sh  1sh | careful: moves tides shells")
}
const worlds = new Map<number, { careless: number[]; middle: number[]; careful: number[] }>()
let worst = { tides: 0, level: 0 }
for (const level of levels) {
  const careless = tally()
  const middle = tally()
  for (let r = 0; r < RUNS.careless; r++) {
    const rng = new Rng(1000 + r * 7919)
    record(careless, level, playLevel(level, (g) => carelessMove(g, rng)))
  }
  for (let r = 0; r < RUNS.middle; r++) {
    const rng = new Rng(3000 + r * 6151)
    record(middle, level, playLevel(level, (g) => middleMove(g, rng)))
  }
  const careful = tally()
  record(careful, level, playLevel(level, carefulMove))
  const w = worlds.get(level.world) ?? { careless: [], middle: [], careful: [] }
  w.careless.push(...careless.shells, ...Array(careless.runs - careless.won).fill(0))
  w.middle.push(...middle.shells, ...Array(middle.runs - middle.won).fill(0))
  w.careful.push(...careful.shells, ...Array(careful.runs - careful.won).fill(0))
  worlds.set(level.world, w)
  const maxTides = Math.max(...careless.tides)
  if (mid(careless.tides) > worst.tides) worst = { tides: mid(careless.tides), level: level.number }
  const three = level.budget ?? 0
  console.log(
    [
      String(level.number).padStart(5),
      ` ${level.data.name.padEnd(20)}`,
      String(three).padStart(3),
      String(twoLine(three)).padStart(3),
      "|",
      pct(careless.won, careless.runs).padStart(14),
      String(mid(careless.moves)).padStart(5),
      `${mid(careless.tides)}(${maxTides})`.padStart(9),
      mean(careless.shells).toFixed(1).padStart(6),
      "|",
      pct(middle.won, middle.runs).padStart(12),
      String(mid(middle.moves)).padStart(5),
      String(mid(middle.tides)).padStart(5),
      share(middle, 3),
      share(middle, 2),
      share(middle, 1),
      "|",
      String(careful.moves[0]).padStart(15),
      String(careful.tides[0]).padStart(5),
      String(careful.shells[0] ?? "-").padStart(6),
    ].join(" "),
  )
}
if (levels.length > 0) {
  console.log("\nworld                 mean shells: careless  middle  careful")
  for (const [w, s] of [...worlds].sort((a, b) => a[0] - b[0])) {
    console.log(`  ${(WORLDS[w]?.name ?? String(w)).padEnd(28)} ${mean(s.careless).toFixed(2).padStart(9)} ${mean(s.middle).toFixed(2).padStart(7)} ${mean(s.careful).toFixed(2).padStart(8)}`)
  }
  const all = [...worlds.values()]
  const finished = all.flatMap((w) => w.careless).filter((s) => s > 0).length
  const runs = all.flatMap((w) => w.careless).length
  console.log(`careless finished ${finished} of ${runs} runs; the most tides a careless child needs (median) is ${worst.tides}, on level ${worst.level}`)
}

if (!process.argv[2] || process.argv[2] === "endless") {
  // Endless: how long a run lasts and what it scores.
  const ENDLESS = 40
  for (const who of ["careless", "middle", "careful"] as const) {
    const scores: number[] = []
    const lengths: number[] = []
    let ms = 0
    for (let r = 0; r < (who === "careful" ? ENDLESS / 4 : ENDLESS); r++) {
      const rng = new Rng(77 + r * 104729)
      const game = new Game({ mode: "endless", board: new Board(8, 8), goals: [], budget: null, pool: POOLS.easy, seed: 5000 + r })
      const t = performance.now()
      for (let i = 0; i < 2000 && !game.over; i++) {
        const m = who === "careful" ? carefulMove(game) : who === "middle" ? middleMove(game, rng) : carelessMove(game, rng)
        if (!m) break
        game.playAhead(m[0], m[1], m[2])
      }
      ms += performance.now() - t
      scores.push(game.score)
      lengths.push(game.moves)
    }
    scores.sort((a, b) => a - b)
    lengths.sort((a, b) => a - b)
    console.log(
      `endless ${who.padEnd(8)}: ${scores.length} runs, moves median ${mid(lengths)} (min ${lengths[0]}, max ${lengths.at(-1)}), points median ${mid(scores)} (min ${scores[0]}, max ${scores.at(-1)})${who === "careful" ? `, ${(ms / lengths.reduce((a, b) => a + b, 0)).toFixed(1)} ms a hint` : ""}`,
    )
  }
}
