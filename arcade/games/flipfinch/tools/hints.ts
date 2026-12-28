#!/usr/bin/env node
// Does a hint help? Each simulated child in each tower of the tour, alone and
// taking every hint there is, against the first bird it meets there: wins in a
// hundred, the same matches both ways.
//
//     node tools/hints.ts [games] [tower,tower]

import { type GardenId, gardenName, GARDENS } from "../src/core/board.ts"
import { type ChildId, hintTrial, rivalOf } from "../src/core/rivals.ts"
import { TOUR } from "../src/core/tour.ts"

const games = Number(process.argv[2] ?? 200)
const only = process.argv[3]?.split(",") as GardenId[] | undefined
const children: readonly ChildId[] = ["mindless", "careless", "middle", "careful"]
console.log("| Tower | Bird | Taps | Careless | Middle | Careful |\n|---|---|---|---|---|---|")
for (const { id } of GARDENS) {
  const stop = TOUR.find((s) => s.garden === id)
  if (!stop || (only && !only.includes(id))) continue
  const cells = children.map((child) => {
    const { alone, helped } = hintTrial(stop, child, games)
    return `${Math.round((100 * alone) / games)} → ${Math.round((100 * helped) / games)}`
  })
  console.log(`| ${gardenName(id)} | ${rivalOf(stop.rival).name} | ${cells.join(" | ")} |`)
}
