// Children who play their own way and press the lamp when nothing has come of
// their moves for a while, and then do as it shows. With no lamp at all, with
// one that shows the next move for ever (which plays the game for whoever
// presses it), and with Burr's.
//
//     nice -n 10 node tools/lamp-sim.ts           the tables, for the README
//     nice -n 10 node tools/lamp-sim.ts burrows   of one patience

import { pathToFileURL } from "node:url"

import { gentleSeeds, kindSeeds } from "../src/core/deals.ts"
import { Game } from "../src/core/game.ts"
import { Help, leavesOf } from "../src/core/help.ts"
import { Mind } from "../src/core/mind.ts"
import { simpleStep, YOUNG } from "../src/core/players.ts"
import { Rng } from "../src/core/rng.ts"
import { reach } from "../src/core/rules.ts"
import { finish } from "../src/core/tap.ts"
import { VARIANTS, type VariantId } from "../src/core/variants.ts"

export type Lamp = "none" | "endless" | "leaves"
export const HANDS = { young: YOUNG, careless: 5, thinking: 2.4 } as const
export type Hand = keyof typeof HANDS
/** One who moves whatever comes first, and presses the lamp the moment it has a leaf. */
const BLIND = 1e6

/** Moves with nothing new before a child presses the lamp. */
const STUCK = 10
const MOST = 900

export function leans(v: VariantId, mood: "gentle" | "kind", seed: number, hand: Hand | "blind", lamp: Lamp, luck: number): boolean {
  const waits = hand === "blind" ? 0 : STUCK
  const strays = hand === "blind" ? BLIND : HANDS[hand]
  const game = new Game({ variant: v, mood, seed })
  const mind = new Mind()
  const help = new Help()
  help.start(game)
  const rng = new Rng(luck)
  const patience = game.state.v.draw === 3 ? 20 : 52
  let asks = false
  let far = reach(game.state)
  let idle = 0
  const think = () => {
    if (!asks) mind.start(game)
    asks = true
    while (mind.thinking) mind.step(200)
  }
  const go = (m: number) => {
    game.play(m)
    if (asks) mind.follow(game, m)
    if (lamp === "leaves") help.moved(game)
    for (const x of finish(game.state) ?? []) game.play(x)
    const now = reach(game.state)
    idle = now > far ? 0 : idle + 1
    far = Math.max(far, now)
  }
  const back = () => {
    game.back(mind.clear as number)
    mind.follow(game)
    far = reach(game.state)
    idle = Math.min(idle, STUCK)
  }
  for (let t = 0; t < MOST && !game.won && !game.full; t++) {
    const m = simpleStep(game.state, rng, strays)
    const stuck = idle >= waits || m === null
    if (lamp === "endless" && stuck) {
      think()
      const shown = mind.line?.[0]
      if (shown !== undefined) {
        go(shown)
        continue
      }
      if (mind.clear !== null && mind.clear < game.moves.length) {
        back()
        continue
      }
    }
    if (lamp === "leaves" && (game.led > 0 || (stuck && game.shown < leavesOf(game.deal)))) {
      think()
      const led = help.leads(game, mind)
      if (led !== null) {
        go(led)
        continue
      }
      // Pressed, and pressed again.
      let a = help.ask(game, mind, true)
      if (a.kind === "lit") a = help.ask(game, mind, true)
      if (a.kind === "show") {
        go(a.move)
        continue
      }
      if ((a.kind === "lost" || a.kind === "stuck") && help.canFind(game, mind)) {
        game.shown++
        back()
        continue
      }
    }
    if (m === null || idle > patience) break
    go(m)
  }
  return game.won
}

/** Of `n` deals from all along the list, how many are won. */
export function leansWins(v: VariantId, mood: "gentle" | "kind", hand: Hand | "blind", lamp: Lamp, n: number): number {
  const all = mood === "gentle" ? gentleSeeds(v) : kindSeeds(v)
  let won = 0
  for (let i = 0; i < n; i++) if (leans(v, mood, all[Math.floor((i * all.length) / n)] as number, hand, lamp, 9000 + i * 31)) won++
  return won
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const N = 48
  for (const v of VARIANTS) for (const mood of ["gentle", "kind"] as const) {
    if (process.argv[2] && process.argv[2] !== v.id) continue
    const cells = (Object.keys(HANDS) as Hand[]).map((h) => (["none", "endless", "leaves"] as const).map((l) => leansWins(v.id, mood, h, l, N)).join(", "))
    console.log(`| ${v.name}, ${mood === "gentle" ? "gentle" : "tricky"} | ${cells.join(" | ")} |`)
  }
}
