#!/usr/bin/env node
// How often each simulated child wins and loses at each pond, for the README.
//
//     node tools/strengths.ts [games]

import { FLIES, playGame, PondGame, PONDS } from "../src/core/ponds.ts"
import { CHILDREN, type ChildName } from "../src/core/toad.ts"

const games = Number(process.argv[2] ?? 200)
console.log("| Pond | Fireflies | In order | Mindless | Careless | Middling | Careful | Moves |\n| --- | --- | --- | --- | --- | --- | --- | --- |")
for (const [i, p] of PONDS.entries())
  for (const flies of [0, FLIES]) {
    let moves = 0
    const cells = (Object.keys(CHILDREN) as ChildName[]).map((child) => {
      let won = 0
      let lost = 0
      for (let seed = 1; seed <= games; seed++) {
        const { match } = playGame(PondGame.open(i, seed % 2 ? 1 : 2, flies, { seed: seed * 7919, ease: 0 }), CHILDREN[child])
        if (match.over === 0) won += 1
        if (match.over === 1) lost += 1
        moves += match.moves.length
      }
      return `${Math.round((won / games) * 100)} won, ${Math.round((lost / games) * 100)} lost`
    })
    console.log(`| ${[p.name, flies, ...cells, Math.round(moves / games / cells.length)].join(" | ")} |`)
  }
