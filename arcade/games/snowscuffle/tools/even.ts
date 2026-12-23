#!/usr/bin/env node
// How the climb goes: rounds won in a hundred by each simulated child, yard by
// yard, new and with its wins in, and the mean of the four that aim by eye.
// The hits to win (`goal`) and `hard` in `core/yards.ts` are set by it.
//
//     node tools/even.ts [rounds]

import { type KidId, KIDS } from "../src/core/kids.ts"
import { record } from "../src/core/strengths.ts"
import { YARDS } from "../src/core/yards.ts"

const n = Number(process.argv[2] ?? 100)
const kids = Object.keys(KIDS) as KidId[]
for (const [i, y] of YARDS.entries()) for (const wins of [0, 12]) {
  const won = kids.map((kid) => Math.round((100 * record(kid, i, wins, 0, n).won) / n))
  const mean = Math.round(won.slice(0, 4).reduce((a, b) => a + b, 0) / 4)
  console.log(y.name.padEnd(15), String(wins).padStart(2), "wins |", kids.map((kid, k) => `${kid} ${won[k]}`).join("  "), `| mean ${mean}`)
}
