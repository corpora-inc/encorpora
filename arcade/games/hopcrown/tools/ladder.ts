#!/usr/bin/env node
// The rivals against each other, and against simulated children.
//
//     node tools/ladder.ts [games a pair] [little|classic|...]
//
// Each rival plays the one above it, half the games starting. Then three
// children play every rival: `careless` moves anywhere it may, `eager` takes
// hops and crowns it can see and otherwise moves anywhere, `thinking` looks a
// move and its answer ahead.

import { BOTS, type Bot } from "../src/core/bots.ts"
import { KINDS, kindOf } from "../src/core/kinds.ts"
import { CHILDREN, childPlayer, botPlayer, series } from "../src/core/players.ts"

const games = Number(process.argv[2] ?? 40)
const kind = kindOf(process.argv[3] ?? "classic") ?? KINDS[1]
if (!kind) throw new Error("no such pond")
const show = (r: { won: number; lost: number; drawn: number; moves: number }) => `${String(r.won).padStart(3)} won ${String(r.lost).padStart(3)} lost ${String(r.drawn).padStart(3)} drawn, ${Math.round(r.moves)} moves`

console.log(`${kind.name}, ${games} games a pair`)
for (let i = 1; i < BOTS.length; i++) {
  const upper = BOTS[i] as Bot
  const lower = BOTS[i - 1] as Bot
  console.log(`${upper.name.padEnd(9)} v ${lower.name.padEnd(9)} ${show(series(kind.rules, botPlayer(upper), botPlayer(lower), games, i))}`)
}
for (const child of CHILDREN) for (const bot of BOTS.slice(0, child === "careless" ? 4 : 6)) console.log(`${child.padEnd(9)} v ${bot.name.padEnd(9)} ${show(series(kind.rules, childPlayer(child), botPlayer(bot), games * 2, 50))}`)
