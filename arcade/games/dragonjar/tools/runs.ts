#!/usr/bin/env node
// How long a run lasts, and how far up the chain it gets, for a careful older
// child and a clumsy young one, in every jar. Through the real physics, at
// 60 frames a second, with the pilot's own timing.
//
//     node tools/runs.ts [seeds]

import { Game } from "../src/sim/game.ts"
import { JARS } from "../src/sim/jars.ts"
import { nameOf } from "../src/sim/kinds.ts"
import { Pilot, type Style } from "../src/sim/pilot.ts"

export type RunResult = { seconds: number; highest: number; score: number; drops: number; bestChain: number; dragons: number }

/** Play one run to its overflow (or a cap), as a child of this style would. */
export function playRun(jarIndex: number, style: Style, seed: number, capSeconds = 900): RunResult {
  const game = new Game({ jar: JARS[jarIndex] as (typeof JARS)[number], seed })
  const pilot = new Pilot(style, seed * 7 + 1)
  const dt = 1 / 60
  while (!game.over && game.seconds < capSeconds) {
    pilot.play(game, dt)
    game.update(dt)
    game.events.length = 0
  }
  const s = game.stats
  return { seconds: game.seconds, highest: s.highest, score: s.score, drops: s.drops, bestChain: s.bestChain, dragons: s.dragons }
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)] as number
}

function main(): void {
  const seeds = Number(process.argv[2] ?? 7)
  for (const style of ["careful", "clumsy"] as const) {
    for (let j = 0; j < JARS.length; j++) {
      const results: RunResult[] = []
      for (let seed = 1; seed <= seeds; seed++) results.push(playRun(j, style, seed))
      const secs = results.map((r) => r.seconds)
      const highs = results.map((r) => r.highest)
      const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
      console.log(
        `${style.padEnd(8)} ${(JARS[j] as (typeof JARS)[number]).name.padEnd(15)} run ${fmt(Math.min(...secs))} / ${fmt(median(secs))} / ${fmt(Math.max(...secs))}` +
          `  highest median ${nameOf(median(highs))}, best ${nameOf(Math.max(...highs))}` +
          `  score ${median(results.map((r) => r.score))}  drops ${median(results.map((r) => r.drops))}  chain ${Math.max(...results.map((r) => r.bestChain))}  dragons ${results.reduce((a, r) => a + r.dragons, 0)}`,
      )
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main()
