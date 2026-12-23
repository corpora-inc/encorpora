#!/usr/bin/env node
// Levels in play, for whoever cannot watch a live screen: stills a third of a
// second apart, in .check/look/. A child who has seen everything opens each
// level; three swaps are made, the second with the gust.
//
//     node tools/look.ts 3 41 57        those levels, on a phone
//     node tools/look.ts --chain        a chain of twelve, with its words

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { SAVE } from "../src/save.ts"
import { ALL_SEEN } from "../src/game/seam.ts"

const levels = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number)
const save = SAVE.empty()
save.suns.fill(1)
save.far = 400
save.seen = ALL_SEEN

const size = { w: 320, h: 568, inset: { top: 20, right: 0, bottom: 0, left: 0 } }
await walkGame({ dir: new URL("..", import.meta.url), name: "look", query: "remaining=3000", sizes: [size] }, async (w) => {
  await w.seed(save)
  for (const n of levels) {
    await w.test(`T.start(${n - 1})`)
    await w.rest(900)
    for (const [i, name] of ["calm", "gust", "after"].entries()) {
      if (i === 1) await w.test("T.windy()")
      await w.sweep(`${n} ${name} before`)
      await w.test("T.go()")
      for (let k = 1; k <= 5; k++) await w.sweep(`${n} ${name} ${k}`)
      await w.rest(1500)
    }
  }
  if (process.argv.includes("--chain")) {
    await w.test("T.start(0)")
    await w.rest(900)
    await w.test("T.chain(12)")
    for (let k = 1; k <= 14; k++) await w.sweep(`chain ${k}`)
  }
})
