#!/usr/bin/env node
// The game in play, for whoever cannot watch a live screen: stills a third of a
// second apart, in .check/look/, on a phone. A child who has seen everything
// opens each level; three swaps are made, the second with the gust.
//
//     node tools/look.ts                all of it, as the acceptance run does
//     node tools/look.ts 3 41 57        those levels alone
//
// All of it: a chain of twelve with its words; a power that swells and the hand
// that shows its use; two that shake their heads; the gust in three gardens;
// and each sky, its card and then its first level with the gust.

import { walkGame } from "../../../parts/layout-tool/index.ts"
import { BEYOND, LEVELS, UNDER } from "../src/core/levels.ts"
import { ALL_SEEN } from "../src/game/seam.ts"
import { SAVE } from "../src/save.ts"

const asked = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number)
const save = SAVE.empty()
save.suns.fill(1)
save.far = 400
save.seen = ALL_SEEN

const size = { w: 320, h: 568, inset: { top: 20, right: 0, bottom: 0, left: 0 } }
await walkGame({ dir: new URL("..", import.meta.url), name: "look", query: "remaining=3000", sizes: [size], at: size }, async (w) => {
  await w.seed(save)
  await w.see(".tile.gardens .tile-sub")
  const film = async (name: string, stills: number) => {
    for (let k = 1; k <= stills; k++) await w.sweep(`${name} ${k}`)
  }
  const level = async (n: number, name: string) => {
    await w.test(`T.start(${n - 1})`)
    await w.rest(900)
    for (const [i, part] of ["calm", "gust", "after"].entries()) {
      if (i === 1) await w.test("T.windy()")
      await w.sweep(`${name} ${part} before`)
      await w.test("T.go()")
      await film(`${name} ${part}`, i === 1 ? 5 : 2)
      await w.rest(1500)
    }
  }
  for (const n of asked) await level(n, `level ${n}`)
  if (asked.length > 0) return

  await w.test("T.start(0)")
  await w.rest(900)
  await w.test("T.chain(12)")
  await film("chain", 14)
  await w.test("T.start(1)")
  await w.rest(900)
  await w.test("T.no()")
  await film("head shake", 3)
  await w.test("T.power()")
  await w.rest(400)
  await film("power, and its hand", 9)
  for (const n of [3, 41, 57]) await level(n, `level ${n}`)
  for (const [k, sky] of BEYOND.entries()) {
    // The card that announces it, and then the place itself.
    await w.test("T.start(0)")
    await w.rest(700)
    await w.test("T.win()")
    await w.see(".level-card", 30)
    await w.test(`T.fullest(["beyond:${k}"])`)
    await w.sweep(`sky ${k + 1} ${sky.id}, card`)
    await level(LEVELS + 1 + k * UNDER, `sky ${k + 1} ${sky.id}`)
  }
})
