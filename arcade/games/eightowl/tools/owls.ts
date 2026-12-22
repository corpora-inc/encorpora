#!/usr/bin/env node
// Every place against four simulated children: how often each wins, and how
// long a round is. The table in the README.
//
//     node tools/owls.ts [rounds]

import { Rng } from "../../../parts/rng/index.ts"
import { homeSitting, PLACES } from "../src/core/places.ts"
import { CHILDREN, type Child, newRound, playOut, wonBy } from "../src/core/round.ts"

const N = Number(process.argv[2] ?? 1000)
const kids = Object.keys(CHILDREN) as Child[]
console.log(`| Place | Players | ${kids.join(" | ")} | careful, eased 4 | Turns each |`)
console.log(`|---|---|${kids.map(() => "---|").join("")}---|---|`)
PLACES.forEach((p, i) => {
  const rate = (kid: Child, ease: number) => {
    let won = 0
    let turns = 0
    for (let seed = 1; seed <= N; seed++) {
      const round = playOut(newRound(homeSitting(i), seed * 7919, ease), kid, new Rng(seed))
      if (wonBy(round) === 0) won += 1
      turns += round.moves.length / (p.owls.length + 1)
    }
    return [won / N, turns / N] as const
  }
  const pct = (x: number) => `${Math.round(x * 100)}%`
  console.log(`| ${p.name} | ${p.owls.length + 1} | ${kids.map((k) => pct(rate(k, 0)[0])).join(" | ")} | ${pct(rate("careful", 4)[0])} | ${rate("middling", 0)[1].toFixed(1)} |`)
})
