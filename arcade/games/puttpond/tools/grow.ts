#!/usr/bin/env node
// Chooses the holes of the gardens: for each place, seeds are tried until one
// makes a hole that can be proved, that a careless child gets round, and where
// aiming pays. Writes src/core/holes.json. `--table` prints what is there.
//
//     node tools/grow.ts [--table]

import { writeFileSync } from "node:fs"
import { hashSeed } from "../../../parts/rng/index.ts"
import { GARDENS, GROWN_HOLES, NINE, planFor } from "../src/core/gardens.ts"
import { makeHole } from "../src/core/maker.ts"
import { CHILDREN, FLINGER, NUDGE_AFTER, playHole, prove, proveQuickly, type Proof } from "../src/core/mind.ts"
import type { Hole } from "../src/core/sim.ts"

const mean = (hole: Hole, who: keyof typeof CHILDREN | typeof FLINGER, times: number) => {
  let sum = 0
  for (let s = 0; s < times; s++) sum += playHole(hole, who === FLINGER ? FLINGER : CHILDREN[who], s * 977 + 5, { most: 16 }).strokes.length
  return sum / times
}
const rows: [number, number[][]][] = []
const seen = new Set<string>()
for (let n = 0; n < GROWN_HOLES; n++) {
  let least = Number.POSITIVE_INFINITY
  let pick: { seed: number; hole: Hole; proof: Proof; careless: number; fling: number } | null = null
  let good = 0
  for (let k = 0; k < 200 && good < 3; k++) {
    const seed = hashSeed(`puttpond ${n} ${k}`)
    const hole = makeHole(seed, planFor(n, seed))
    // No two of the same shape in the gardens.
    if (seen.has(JSON.stringify([hole.way, hole.walls]))) continue
    const quick = proveQuickly(hole, 6)
    if (!quick) continue
    const careless = mean(hole, "careless", 40)
    const fling = mean(hole, FLINGER, 24)
    if (careless > NUDGE_AFTER - 0.6 || fling < careless * 1.7) continue
    // Care must pay.
    const careful = mean(hole, "careful", 20)
    if (careful > careless * 0.92 || careful > quick.length + 1.6) continue
    good += 1
    // Harder as the garden goes on, and as the gardens do.
    const want = 2.2 + (n % NINE) * 0.2 + Math.floor(n / NINE) * 0.1
    const miss = Math.abs(careless - want)
    if (miss < least) {
      least = miss
      pick = { seed, hole, proof: quick, careless, fling }
    }
  }
  if (!pick) throw new Error(`nothing for hole ${n + 1}`)
  const { hole } = pick
  seen.add(JSON.stringify([hole.way, hole.walls]))
  const found = prove(hole, { wide: 5, turns: 72, powers: 8, most: pick.proof.length - 1 })
  const proof = found ?? pick.proof
  rows.push([pick.seed, proof.map((s) => [s.angle, s.power, s.tick])])
  console.log(`${n + 1}\t${GARDENS[Math.floor(n / NINE)]?.id}\tbest ${proof.length}\tcareless ${pick.careless.toFixed(1)}\tfling ${pick.fling.toFixed(1)}`)
}
writeFileSync(new URL("../src/core/holes.json", import.meta.url), `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`)
