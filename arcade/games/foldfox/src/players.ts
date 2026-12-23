// A run as the shared simulated children play it: the mindless, the careless
// and the careful, each step a tenth of a second.

import { type Play, playChildren, type Table } from "../../../parts/children/index.ts"
import { autopilot } from "./sim/autopilot.ts"
import type { Action } from "./sim/physics.ts"
import { World } from "./sim/world.ts"

const STEP = 0.1
/** As far as is measured, metres: a run that gets here is a fine one for anybody. */
const FAR = 1500

export function run(seed: number, ease = 0): Play<Action | "wait"> {
  const world = new World({ seed, learned: ["jump", "slide", "lane"], forms: ["plane", "boat"], ease })
  let over = false
  return {
    moves: () => (over ? [] : ["wait", "left", "right", "jump", "slide"]),
    play: (m) => {
      if (m !== "wait") world.input(m)
      for (let i = 0; i < 6; i++) world.update(STEP / 6)
      world.drain()
      over = world.status !== "running" || world.distance >= FAR
    },
    outcome: () => ({ wins: world.distance >= FAR ? 1 : 0, progress: Math.min(1, world.distance / FAR), rewards: world.counts.stars }),
    think: () => autopilot(world) ?? "wait",
  }
}

/** `hold` 2: a hand with no thought in it changes about five times a second. */
export const players = (games: number, ease = 0): Table => playChildren({ name: ease > 0 ? "A run, with all the help there is" : "A run", games, start: (seed) => run(seed, ease), hold: 2, most: 3000 })
