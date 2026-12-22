#!/usr/bin/env node
// Finds how hard each yard must be for wins to fall gently from the first to
// the last: the mean of three simulated children, a little lower in each.
// Prints `hard` for `core/yards.ts`.

import { KIDS, Player, playOut } from "../src/core/kids.ts"
import { RIVAL_IDS } from "../src/core/rivals.ts"
import { Scuffle } from "../src/core/sim.ts"
import { setupFor, YARDS } from "../src/core/yards.ts"

const N = Number(process.argv[2] ?? 100)
const mean = (i: number, level: number): number => {
  let won = 0
  for (const kid of [KIDS.careless, KIDS.middling, KIDS.careful]) for (let k = 1; k <= N; k++) won += playOut(new Scuffle({ ...setupFor(i, 0, 0, RIVAL_IDS, k * 7919 + i), level }), new Player(kid, k * 31 + 5)).over === 1 ? 1 : 0
  return won / (3 * N)
}
for (const [i, y] of YARDS.entries()) {
  const want = 0.99 - (0.39 * i) / (YARDS.length - 1)
  let lo = i === 0 ? 0 : 0.06
  // Never quicker than its place in the row: a young child meets the slow ones first.
  let hi = Math.min(1, 0.14 + i * 0.075)
  for (let n = 0; n < 7; n++) {
    const mid = (lo + hi) / 2
    if (mean(i, mid) > want) lo = mid
    else hi = mid
  }
  console.log(y.id, lo.toFixed(2), `wanted ${want.toFixed(2)}, got ${mean(i, lo).toFixed(2)}, at the gentlest ${mean(i, 0.06).toFixed(2)}`)
}
