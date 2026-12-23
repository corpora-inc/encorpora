import { test } from "node:test"

import { firstIsKind, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { PICTURES, SKIES, type Sky } from "./bakes.ts"
import { asPlay, HOLD, MOST, perSecond, TO_AND_FRO } from "./thinking.ts"

/** The pictures of one sky, played with the keys by the arcade's shared children. */
const children = (at: number, most = MOST) => {
  const pics = PICTURES.filter((p) => p.sky === at)
  return playChildren({ name: (SKIES[at] as Sky).name, games: 24, hold: HOLD, most, tricks: { "to and fro": TO_AND_FRO }, start: (seed) => asPlay({ rows: (pics[seed % pics.length] as (typeof pics)[number]).rows, sky: SKIES[at] as Sky, seed, ease: 0 }, seed) })
}
test("thinking pays in every sky: a bun and a half of the three over tapping, sweeping or holding a key, and a careless child beats them all", () => {
  for (const at of SKIES.keys()) thinkingPays(children(at), { by: 1.5, measure: "rewards" })
})

test("the first wall is kind: in its first twenty seconds a careless child has crumbled a quarter of it", () => {
  firstIsKind(children(0, perSecond * 20), { least: 0.25, measure: "progress" })
})
