#!/usr/bin/env node
// How often each simulated child wins against each bird, in its own gardens.
//
//     node tools/ladder.ts [games] [ease]
//     node tools/ladder.ts --first      the first lit place, against looking half the time, at every stop
//     node tools/ladder.ts --thumbs     the first matches, against hands with no thought in them

import { childTable } from "../../../parts/children/index.ts"
import { EASE_MOST } from "../../../parts/turns/index.ts"
import { firstLit, type Hand, thumbs } from "../src/core/thumbs.ts"
import { TOUR } from "../src/core/tour.ts"
import { type ChildId, playOut, rivalOf, RIVALS, wonBy } from "../src/core/rivals.ts"
import { type GardenId, gardenName, seat } from "../src/core/board.ts"

if (process.argv.includes("--first")) {
  console.log("| Bird | Tower | First lit place | Looks half the time |\n|---|---|---|---|")
  for (const { rival, garden } of TOUR) {
    const { first, careless } = firstLit(rival, garden, 100)
    const say = (h: Hand) => `${Math.round(100 * h.wins)}, ${Math.round(100 * h.share)}%`
    console.log(`| ${rivalOf(rival).name} | ${gardenName(garden)} | ${say(first)} | ${say(careless)} |`)
  }
  process.exit(0)
}
if (process.argv.includes("--thumbs")) {
  for (const [rival, garden, ease] of [["pud", "sill", 0], ["pud", "pools", 0], ["crumb", "court", 0], ["wicket", "court", 0], ["soot", "court", EASE_MOST]] as const) console.log(`${childTable(thumbs(rival, garden, 100, ease))}\n`)
  process.exit(0)
}
const games = Number(process.argv[2] ?? 60)
const ease = Number(process.argv[3] ?? 0)
const gardens: readonly GardenId[] = (process.argv[4]?.split(",") as GardenId[] | undefined) ?? ["sill", "cradle", "court", "nests", "kite", "great"]
const children: readonly ChildId[] = ["mindless", "careless", "middle", "careful"]
console.log(`| Rival | ${gardens.join(" | ")} |\n|---|${gardens.map(() => "---|").join("")}`)
for (const r of RIVALS) {
  const cells = gardens.map((garden) =>
    children
      .map((child) => {
        let won = 0
        for (let g = 0; g < games; g++) {
          const side = seat(garden, g + 1)
          if (wonBy(playOut({ rival: r.id, garden, seed: g + 1, side, ease, child }).over, side) === "won") won += 1
        }
        return Math.round((100 * won) / games)
      })
      .join(" / "),
  )
  console.log(`| ${r.name} | ${cells.join(" | ")} |`)
}
