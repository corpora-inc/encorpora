#!/usr/bin/env node
// Every place against five simulated children, one of whom only presses Enter: how often each wins, and how
// long a round is. The table in the README.
//
//     node tools/owls.ts [rounds]

import { Rng } from "../../../parts/rng/index.ts"
import { homeSitting, PLACES } from "../src/core/places.ts"
import { CHILDREN, type Child, childMove, newRound, wonBy } from "../src/core/round.ts"
import { moves, playable } from "../src/core/rules.ts"

const N = Number(process.argv[2] ?? 1000)
const kids: Child[] = ["enter", ...(Object.keys(CHILDREN) as Child[])]
console.log(`| Place | Players | ${kids.join(" | ")} | careful, eased most | Turns each | With a choice |`)
console.log(`|---|---|${kids.map(() => "---|").join("")}---|---|---|`)
PLACES.forEach((p, i) => {
  const rate = (kid: Child, ease: number) => {
    let won = 0
    let turns = 0
    let mine = 0
    let choice = 0
    for (let seed = 1; seed <= N; seed++) {
      const round = newRound(homeSitting(i), seed * 7919, ease)
      const rng = new Rng(seed)
      while (round.over === null) {
        if (!round.mine) {
          round.tick(9, 1)
          continue
        }
        // Of cards to lay; or, with none, of cards to take.
        const n = playable(round.state, 0).length || moves(round.state).filter((m) => m.startsWith("take")).length
        mine += 1
        if (n > 1) choice += 1
        round.play(childMove(round, kid, rng))
      }
      if (wonBy(round) === 0) won += 1
      turns += round.moves.length / (p.owls.length + 1)
    }
    return [won / N, turns / N, choice / mine] as const
  }
  const pct = (x: number) => `${Math.round(x * 100)}%`
  console.log(`| ${p.name} | ${p.owls.length + 1} | ${kids.map((k) => pct(rate(k, 0)[0])).join(" | ")} | ${pct(rate("careful", p.eases)[0])} | ${rate("middling", 0)[1].toFixed(1)} | ${pct(rate("middling", 0)[2])} |`)
})
