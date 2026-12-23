#!/usr/bin/env node
// How long a run lasts, how far up the chain it gets and what it scores, for a
// careful older child, a middling one, a clumsy young one, and for taps
// scattered with no thought at all, in every jar. Through the real physics, at
// 60 frames a second, with the pilot's own timing.
//
//     node tools/runs.ts [seeds]
//     node tools/runs.ts career [children]   runs until a child's first dragon, through the nest

import { Game } from "../src/sim/game.ts"
import { JARS } from "../src/sim/jars.ts"
import { nameOf } from "../src/sim/kinds.ts"
import { hatchedNest, type Nest, nestReady, warmed, warmthOf } from "../src/sim/nest.ts"
import { Pilot, type Style } from "../src/sim/pilot.ts"

export type RunResult = { seconds: number; highest: number; score: number; drops: number; bestChain: number; bestMatch: number; dragons: number; nestHatched: boolean }

/** Play one run to its overflow (or a cap), as a child of this style would. */
export function playRun(jarIndex: number, style: Style, seed: number, capSeconds = 900, nest = false): RunResult {
  const game = new Game({ jar: JARS[jarIndex] as (typeof JARS)[number], seed, nest })
  const pilot = new Pilot(style, seed * 7 + 1)
  const dt = 1 / 60
  while (!game.over && game.seconds < capSeconds) {
    pilot.play(game, dt)
    game.update(dt)
    game.events.length = 0
  }
  const s = game.stats
  return { seconds: game.seconds, highest: s.highest, score: s.score, drops: s.drops, bestChain: s.bestChain, bestMatch: s.bestMatch, dragons: s.dragons, nestHatched: game.nestHatched }
}

/** One child from a new save, run after run in the Pantry Jar, until the first dragon: how many runs, and by which road. */
export function firstDragon(style: Style, child: number, maxRuns = 40): { runs: number; byNest: boolean; nestRuns: number } {
  let nest: Nest = { warmth: 0, hatched: 0 }
  let nestRuns = 0
  for (let i = 1; i <= maxRuns; i++) {
    const withNest = nestReady(nest)
    if (withNest) nestRuns += 1
    const r = playRun(0, style, child * 1000 + i, 900, withNest)
    if (r.dragons > 0) return { runs: i, byNest: r.nestHatched, nestRuns }
    nest = warmed(nest, warmthOf(r))
    if (r.nestHatched) nest = hatchedNest(nest)
  }
  return { runs: Infinity, byNest: false, nestRuns }
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)] as number
}

function career(children: number): void {
  for (const style of ["clumsy", "careful"] as const) {
    const results = Array.from({ length: children }, (_, i) => firstDragon(style, i + 1))
    const runs = results.map((r) => r.runs)
    console.log(
      `${style.padEnd(8)} first dragon after ${Math.min(...runs)} / ${median(runs)} / ${Math.max(...runs)} runs (min / median / max of ${children} children);` +
        ` by the nest ${results.filter((r) => r.byNest).length}, in a normal run ${results.filter((r) => !r.byNest && r.runs < Infinity).length}, none in 40 runs ${results.filter((r) => r.runs === Infinity).length}`,
    )
    console.log(`         runs: ${runs.join(" ")}`)
  }
}

function main(): void {
  if (process.argv[2] === "career") {
    career(Number(process.argv[3] ?? 8))
    return
  }
  const seeds = Number(process.argv[2] ?? 7)
  for (const style of ["careful", "middling", "clumsy", "scatter"] as const) {
    for (let j = 0; j < JARS.length; j++) {
      const results: RunResult[] = []
      for (let seed = 1; seed <= seeds; seed++) results.push(playRun(j, style, seed))
      const secs = results.map((r) => r.seconds)
      const highs = results.map((r) => r.highest)
      const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
      console.log(
        `${style.padEnd(8)} ${(JARS[j] as (typeof JARS)[number]).name.padEnd(15)} run ${fmt(Math.min(...secs))} / ${fmt(median(secs))} / ${fmt(Math.max(...secs))}` +
          `  highest median ${nameOf(median(highs))}, best ${nameOf(Math.max(...highs))}` +
          `  score ${median(results.map((r) => r.score))}  drops ${median(results.map((r) => r.drops))}  chain ${median(results.map((r) => r.bestChain))}  matches ${median(results.map((r) => r.bestMatch))}  dragons ${results.reduce((a, r) => a + r.dragons, 0)}`,
      )
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main()
