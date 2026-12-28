#!/usr/bin/env node
// Stills of what passes too quickly for the layout walk: every way to eat, to
// bump and to be thanked, the path and the hand, the bowls of another shape.
// One size, to be looked at by a person: .check/stills/.
//
//     node tools/stills.ts

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { GARDENS } from "../src/core/gardens.ts"
import { KNOTS } from "../src/core/knots.ts"
import { earlySave, widestSave } from "../src/full.ts"
import { BUMPS, EATS } from "../src/game/moods.ts"

await walkGame({ dir: new URL("..", import.meta.url), name: "stills", query: "remaining=3000", sizes: [{ w: 390, h: 844, inset: { top: 0, right: 0, bottom: 0, left: 0 } }] }, async (w) => {
  await w.seed({ ...earlySave(), last: "none", plays: earlySave().plays.map(() => 0) })
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.test("T.wish()")
  await w.rest(300)
  await w.host("pause()")
  await w.sweep("the first wish, a hand on the pad")
  for (const { id } of [...EATS, ...BUMPS]) {
    await w.test(`T.face(${JSON.stringify(id)})`)
    await w.sweep(`${EATS.some((e) => e.id === id) ? "eat" : "bump"} ${id}`)
  }
  await w.seed({ ...widestSave(), heat: "mild" })
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.rest(300)
  await w.host("pause()")
  for (const [i, { guest }] of KNOTS.entries()) for (const t of [0.7, 1.3]) {
    await w.test(`T.grant(${i}, ${t})`)
    await w.sweep(`thanks ${guest} ${t}`)
  }
  for (const [i, { name, clay }] of GARDENS.entries()) if (clay) {
    await w.seed({ ...widestSave(), heat: "mild" })
    await w.test(`T.start(${i})`)
    await w.rest(4000)
    await w.host("pause()")
    await w.sweep(name)
  }
})
