// A save with every field away from a new child's: for the save's own test,
// and for the acceptance check's `reload` (arcade/games/README.md).

import { LEVELS, type LevelRef, trackOf } from "./levels.ts"
import { emptySave, type SaveData } from "./save.ts"
import { createSim, GAS, step } from "./sim/sim.ts"
import { encodeTape, PHYSICS_VERSION } from "./sim/tape.ts"
import { vehicleById } from "./sim/vehicles.ts"

/** Told on a card, news is struck off. */
export const MAY_CHANGE: readonly string[] = ["news"]

/** Gas held to the first flag of level 5: a run that really stands there. */
function toFlag(car: string): string {
  const sim = createSim(trackOf(LEVELS[4] as LevelRef), vehicleById(car))
  let ticks = 0
  for (; sim.checkpoint < 0; ticks++) step(sim, GAS)
  return encodeTape([ticks, GAS])
}

export const fullSave = (): SaveData => ({
  ...emptySave(),
  lv: { "0": { s: 3, t: 1950, tv: PHYSICS_VERSION, g: "6o9", gv: PHYSICS_VERSION, gc: "hopper", gp: "sky", gw: "star", gd: "bolt", gb: 1.5, gm: 2 }, "1": { s: 3, t: 2900, tv: PHYSICS_VERSION }, "7": { s: 2, t: 5000, tv: PHYSICS_VERSION } },
  car: "hopper",
  paint: "sky",
  wheels: "star",
  decal: "bolt",
  own: ["wheels-star"],
  decals: ["none", "bolt"],
  hint: 5,
  boost: 1.5,
  stunts: 31,
  wild: 3,
  wildStars: 7,
  wildLast: 2,
  miss: 3,
  news: ["Star sticker"],
  mid: { i: 4, g: toFlag("hopper"), gv: PHYSICS_VERSION, gc: "hopper", gb: 0, n: 3, m: 1 },
})
