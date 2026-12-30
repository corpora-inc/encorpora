#!/usr/bin/env node
// Dragonjar as the shared children play it (arcade/parts/children): one drop is
// one move, at one of thirteen places across the jar's mouth, or the power put
// in the parasol. The mindless ones are the shared tapper, key-holder and
// sweeper, and the cheap tricks a child really finds: one spot, either wall,
// left and right in turn. The careful child is the game's own careful pilot.
//
//     node tools/children.ts [jar] [games]     the table, for one jar or all

import { type ChildrenSpec, childTable, type Mind, type Play, playChildren, type Table } from "../../../parts/children/index.ts"
import { Game } from "../src/sim/game.ts"
import { JARS, type JarId, jarById } from "../src/sim/jars.ts"
import { Pilot } from "../src/sim/pilot.ts"

/** Places across the mouth, and the power. */
export type Drop = number | "power"
const PLACES = 13
const LAST = PLACES - 1
const MIDDLE = LAST / 2
/** Seconds between one drop and the next: a child who looks takes about this long, and so does a thumb that only taps. */
const BETWEEN = 0.85
const DT = 1 / 60
/** Drops in a visit: play time is up then, and the run counts as it stands. */
const VISIT = 420

export function dropping(jar: JarId, seed: number): Play<Drop> {
  const game = new Game({ jar: jarById(jar), seed })
  const pilot = new Pilot("careful", seed * 7 + 1)
  const wait = (seconds: number) => {
    for (let t = 0; t < seconds && !game.over; t += DT) game.update(DT)
    game.events.length = 0
  }
  const place = (i: number): number => {
    const [lo, hi] = game.aimSpan()
    return lo + ((hi - lo) * i) / LAST
  }
  return {
    moves: () => (game.over || game.stats.drops >= VISIT ? [] : [...Array.from({ length: PLACES }, (_, i) => i), ...(game.held !== null && !game.armed ? (["power"] as const) : [])]),
    play: (m) => {
      if (m === "power") {
        game.togglePower()
        return
      }
      game.aim(place(m))
      game.drop()
      wait(BETWEEN)
    },
    outcome: () => ({ wins: game.stats.dragons > 0 ? 1 : 0, progress: Math.max(0, game.stats.highest) / 10, rewards: game.stats.score / 1000 }),
    think: () => {
      if (pilot.wantsPower(game)) return "power"
      const x = pilot.choose(game)
      const [lo, hi] = game.aimSpan()
      return Math.max(0, Math.min(LAST, Math.round(((x - lo) / (hi - lo)) * LAST)))
    },
  }
}

const always = (place: number) => (): Mind<Drop> => () => place

/** The tricks a child finds in a minute, none with a thought in it. */
export const TRICKS: NonNullable<ChildrenSpec<Drop>["tricks"]> = {
  "one spot": always(MIDDLE),
  "right wall": always(LAST),
  "left, right": () => {
    let n = 0
    return () => (n++ % 2 ? LAST : 0)
  },
  // Whatever comes, let go here and there, and any power at once.
  "scattered, with powers": (rng) => (play) => (play.moves().includes("power") ? "power" : rng.int(PLACES)),
}

export function tableOf(jar: JarId, games: number): Table {
  return playChildren<Drop>({ name: jarById(jar).name, games, most: VISIT * 2, start: (seed) => dropping(jar, seed), tricks: TRICKS })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv[2]
  const games = Number(process.argv[3] ?? 7)
  for (const jar of JARS) if (!only || only === "all" || jar.id === only) console.log(`${childTable(tableOf(jar.id, games))}\n`)
}
