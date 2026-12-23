#!/usr/bin/env node
// Who gets how far, from one start: the README's table.
//
//     node tools/gates.ts            every level, and the first wild canyons
//     node tools/gates.ts 3 13       these levels
//
// Ten children of each kind drive each level once, two minutes at most. A
// crash before the first flag ends it, as it sends a child back to the start.
// Each cell: how many of ten finished, stars on average (0 for not
// finishing), and the middle finisher's time.

import { LEVELS, type LevelRef, trackOf } from "../src/levels.ts"
import { starsFor } from "../src/progress.ts"
import { childHands, driveWith, type Hands, MINDLESS, seeded } from "../src/sim/driver.ts"
import { TICK_HZ } from "../src/sim/sim.ts"
import { VEHICLES, type Vehicle } from "../src/sim/vehicles.ts"
import { wildLevel } from "../src/wild.ts"

const scout = VEHICLES[0] as Vehicle

export type Tally = { readonly finished: number; readonly stars: number; readonly seconds: number }

/** `tries` children with these hands on this level, one start each. */
export function tally(level: LevelRef, hands: (random: () => number) => Hands, tries = 10): Tally {
  const runs = Array.from({ length: tries }, (_, i) => driveWith(trackOf(level), scout, hands(seeded(i + 1)))).filter((r) => r !== null)
  const times = runs.map((r) => r.ticks / TICK_HZ).sort((a, b) => a - b)
  return { finished: runs.length / tries, stars: runs.reduce((sum, r) => sum + starsFor(level, r.ticks), 0) / tries, seconds: times[Math.floor(times.length / 2)] ?? 0 }
}

export const careful = (random: () => number): Hands => childHands({ flips: true, error: 0.06 }, random)
export const learner = (random: () => number): Hands => childHands({ flips: true, error: 0.12, skip: 0.67 }, random)
export const careless = (random: () => number): Hands => childHands({ flips: false, fumbles: true }, random)

/** The mindless hands that did best here. */
export function bestMindless(level: LevelRef, tries = 10): Tally & { readonly name: string } {
  return Object.entries(MINDLESS)
    .map(([name, hands]) => ({ name, ...tally(level, hands, name === "holds gas" ? 1 : tries) }))
    .reduce((a, b) => (b.stars > a.stars ? b : a))
}

const cell = (t: Tally) => `${Math.round(t.finished * 10)}, ${t.stars.toFixed(1)}★${t.finished > 0 ? `, ${Math.round(t.seconds)} s` : ""}`

if (import.meta.main) {
  const wanted = process.argv.slice(2).map(Number)
  console.log("| Level | Holds gas | Best with no thought | Careless | Learning | Careful |\n|---|---|---|---|---|---|")
  for (const level of [...LEVELS, ...Array.from({ length: 6 }, (_, i) => wildLevel(i + 1))]) {
    if (wanted.length > 0 && !(level.world < 3 && wanted.includes(level.number))) continue
    const best = bestMindless(level)
    console.log(`| ${level.number} ${level.data.name} | ${cell(tally(level, MINDLESS["holds gas"] as () => Hands, 1))} | ${best.name}: ${cell(best)} | ${cell(tally(level, careless))} | ${cell(tally(level, learner))} | ${cell(tally(level, careful))} |`)
  }
}
