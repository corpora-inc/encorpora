#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool), each at its
// fullest: `brimSave` has all there is to find, and the end card every row.
//
//     node tools/layout.ts [--wide]

import { type Walk, walkGame } from "../../../parts/layout-tool/index.ts"
import { brimSave, fullGarden, fullSave } from "../src/full.ts"

/** The host's word takes a moment to come: go on once the game has it. */
const pause = async (w: Walk) => {
  await w.host("pause()")
  await w.see(":root[data-paused]")
}
const resume = async (w: Walk) => {
  await w.host("resume()")
  await w.see(":root:not([data-paused])")
}
/** A card grows as it comes in, and may come in under the host's pause: wait until it is its own size, or a small one is measured. */
const arrived = async (w: Walk, card: string) => {
  await w.see(card)
  await w.read(`Promise.all(document.querySelector("${card}").getAnimations().map((a) => a.finished)).then(() => true)`)
}
const home = async (w: Walk) => {
  await w.key("Escape")
  await w.see(".screen.home .play")
}

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700" }, async (w) => {
  await w.see(".screen.home .play")
  await w.sweep("title, first")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await pause(w)
  await w.sweep("the first bed")
  await resume(w)
  await home(w)

  // Under way: a full page of pots, a packet, and what each answer brings.
  for (const [next, what] of [["correct", "it grew"], ["incorrect", "it sleeps on"]] as const) {
    await w.seed(fullSave())
    await w.tap(".tile.pots")
    await w.see(".pot-grid")
    if (next === "correct") {
      await w.sweep("pots, and a packet")
      await w.tap(".tidy")
      await w.see(".pot.going")
      await w.sweep("putting pots away")
      await w.tap(".tidy")
      await w.tap(".cellar")
      await w.see(".cellar.on")
      await w.sweep("the cellar")
      await w.tap(".pot.basket")
      await w.see(".moth-card, .pot:not(.basket)")
      await w.sweep("the basket")
      await w.key("Escape")
      await w.see(".screen.home .play")
      await w.tap(".tile.pots")
      await w.see(".tidy")
      await w.tap(".cellar")
      await w.see(".cellar.on")
      await w.tap(".compost")
      await w.see(".pot.going")
      await w.tap(".pot.going")
      await w.see(".pot.undo")
      await w.sweep("composting, and the way back")
      await w.tap(".cellar")
      await w.see(".offer")
    }
    await w.host(`set({ next: "${next}" })`)
    await w.tap(".offer")
    await arrived(w, ".moment-card")
    await pause(w)
    await w.test("T.longest()")
    await w.sweep(what)
    await resume(w)
  }

  // A dream of flowers, over the bed of drums: the way to the flowers beckons.
  await w.seed(fullSave())
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.tap(".flip")
  await w.test("T.dream(true)")
  await w.see(".flip.fresh")
  await pause(w)
  await w.sweep("a dream of the other bed")
  await resume(w)
  // Touched, the dancer shows its dream on the bed: rings where something goes, and what does not belong grown faint.
  await w.tap(".flip")
  await w.test("T.dream(true)")
  await pause(w)
  await w.sweep("a dream, asked for")
  await resume(w)

  await w.seed(brimSave())
  await w.see(".tile.friends")
  await w.sweep("title, later")
  for (const tile of ["pots", "friends", "moths"]) w.check(`the picture on ${tile} fills it`, await w.read<boolean>(`(() => { const t = document.querySelector(".tile.${tile}"); return t.querySelector("canvas").offsetHeight >= t.offsetHeight / 2 })()`))
  await w.tap(".screen.home .play")
  await w.see(".tool.place.fresh")
  await pause(w)
  await w.sweep("a round of six")
  await resume(w)
  await w.tap(".tool.place")
  await w.see(".tool.seed.fresh")
  await pause(w)
  await w.sweep("a full bed, every tool")
  await resume(w)
  // On a phone the drums are the other side of a button; the walk's own frame is a phone's.
  await w.tap(".flip")
  await pause(w)
  await w.sweep("the bed of drums")
  await resume(w)
  await home(w)
  await w.tap(".tile.friends")
  await w.see(".friend-grid")
  await w.sweep("dancers")
  await w.tap(".friend:nth-child(3)")
  await w.see(".one-dancer")
  await w.sweep("one dancer")
  await w.tap(".other-side")
  await w.see(".sounds")
  await w.sweep("what rings in a bed")
  await w.key("Escape")
  await w.see(".friend-grid")
  await home(w)
  await w.tap(".tile.moths")
  await w.see(".moth-card")
  await w.sweep("moths")
  await w.tap(".moth-card")
  await w.see(".hear")
  await w.sweep("one moth")
  await w.key("Escape")
  await w.see(".moth-card")
  await home(w)
  // Every place taken: the way to a new pot is to compost one.
  await w.seed(fullGarden())
  await w.tap(".tile.pots")
  await w.see(".pot.full")
  await w.sweep("a full garden")
  await w.tap(".pot.full")
  await w.see(".pot.going")
  await home(w)
  await w.seed(brimSave())
  await w.tap(".screen.home .play")
  await w.see(".tool.place.fresh")
  await w.test("T.visited()")
  await w.host("timeUp()")
  await arrived(w, ".end-card")
  await w.sweep("end")
})
