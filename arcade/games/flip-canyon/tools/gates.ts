#!/usr/bin/env node
// Who gets past the flip gates: the README's table.
//
//     node tools/gates.ts
//
// For each level, how many of ten children finish, given four starts of
// two minutes at most each (a crash before the first flag is a new start): gas held
// and nothing else; a careless child, who presses anything in the air; a
// careful one, who flips where a flip fits. And how long the middle
// child's finishing run took.

import { LEVELS, trackOf } from "../src/levels.ts"
import { type Drive, drive } from "../src/sim/driver.ts"
import { TICK_HZ } from "../src/sim/sim.ts"
import { VEHICLES, type Vehicle } from "../src/sim/vehicles.ts"

const scout = VEHICLES[0] as Vehicle
const cell = (runs: readonly (Drive | null)[]) => {
  const done = runs.filter((r): r is Drive => r !== null).sort((a, b) => a.ticks - b.ticks)
  const middle = done[Math.floor(done.length / 2)]
  return `${Math.round((100 * done.length) / runs.length)}%${middle ? `, ${Math.round(middle.ticks / TICK_HZ)} s` : ""}`
}
const seeds = Array.from({ length: 10 }, (_, i) => i + 1)
const within = (tries: number, run: (seed: number) => Drive | null, child: number): Drive | null => {
  for (let k = 0; k < tries; k++) {
    const done = run(child * 100 + k)
    if (done) return done
  }
  return null
}
console.log("| Level | Gates | Gas alone | Careless | Careful |\n|---|---|---|---|---|")
for (const level of LEVELS) {
  const track = trackOf(level)
  const gas = drive(track, scout, { flips: false })
  const careless = seeds.map((child) => within(4, (seed) => drive(track, scout, { flips: false, fumbles: true, seed }), child))
  const careful = seeds.map((child) => within(4, (seed) => drive(track, scout, { flips: true, error: 0.06, seed }), child))
  console.log(`| ${level.number} ${level.data.name} | ${track.flipGates.length} | ${gas ? "yes" : "no"} | ${cell(careless)} | ${cell(careful)} |`)
}
