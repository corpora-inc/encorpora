#!/usr/bin/env node
// Thousands of hints against a referee who looks further (tools/hint-check.ts).
//
//     node tools/hints.ts [games a pond] [seed] [pond,pond]
//     node tools/hints.ts --lamp [games] [pond] [rival,rival] [ease,ease]     wins alone, and with every hint taken

import { KINDS } from "../src/core/kinds.ts"
import { BOTS, softened } from "../src/core/bots.ts"
import { checkHints, lampHelps } from "./hint-check.ts"

if (process.argv[2] === "--lamp") {
  const [games = "60", pond = "classic", rivals, eases = "0,3"] = process.argv.slice(3)
  const kind = KINDS.find((k) => k.id === pond)
  if (!kind) throw new Error("no such pond")
  for (const bot of BOTS) {
    if (rivals && !rivals.split(",").includes(bot.id)) continue
    for (const ease of eases.split(",").map(Number)) {
      for (const child of ["thinking", "eager"] as const) {
        const r = lampHelps(kind, bot, softened(bot, ease), child, Number(games))
        console.log(`${pond} ${bot.name.padEnd(9)} eased ${ease} ${child.padEnd(9)} wins alone ${Math.round(r.aloneWins)}, with every hint ${Math.round(r.lampWins)}   (points ${Math.round(r.alone)}, ${Math.round(r.lamp)})`)
      }
    }
  }
  process.exit(0)
}
const games = Number(process.argv[2] ?? 100)
const seed = Number(process.argv[3] ?? 1)
const only = process.argv[4]?.split(",")
for (const kind of KINDS) {
  if (only && !only.includes(kind.id)) continue
  const { told, ...counts } = checkHints(kind, games, seed)
  console.log(kind.id.padEnd(8), JSON.stringify(counts), told.slice(0, 6).join("; "))
}
