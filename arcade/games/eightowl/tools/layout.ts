#!/usr/bin/env node
// Every screen fits every frame (arcade/parts/layout-tool). Each is looked at
// with the most it can hold, chosen here and never dealt by chance.
//
//     node tools/layout.ts [--wide]

import { SIZES, type Walk, walkGame } from "../../../parts/layout-tool/index.ts"
import { WISHES as ALL_WISHES, type Wish } from "../src/core/deeds.ts"
import { begunAt, fullSave } from "../src/full.ts"
import { BACK_WIDE, BOX } from "../src/game/shelf.ts"
import { SAVE } from "../src/save.ts"

/** Everywhere open, every keepsake, everything new already met, a round put down at the last place; some looks still to come, and a nest after one more round. */
const later = { ...fullSave(), going: [begunAt(11)], news: [], seen: 4095 }
later.played.fill(14)
later.won.fill(4)
later.beat.fill(6)
// The owl of the last place still has a wish: its thought stands beside it at the table.
later.gilt[11] = 0
const WISHES = ALL_WISHES as readonly (readonly [Wish, Wish, Wish])[] & { readonly 1: readonly [Wish, Wish, Wish]; readonly 10: readonly [Wish, Wish, Wish]; readonly 11: readonly [Wish, Wish, Wish] }
const middle = { ...SAVE.empty(), seen: 4095 }
Object.assign(middle.played, [6, 4, 3])
Object.assign(middle.won, [3, 2, 1])
Object.assign(middle.beat, [3, 2, 1])

/** Two looks a second and a half apart: is this picture painted again? */
async function moves(w: Walk, page: string, picture: string): Promise<void> {
  const look = () => w.read<string>(`[...document.querySelectorAll(${JSON.stringify(picture)})].map((c) => c.toDataURL()).join()`)
  const before = await look()
  await w.rest(1500)
  w.check(`${page} moves`, before !== (await look()))
}

await walkGame({ dir: new URL("..", import.meta.url), name: "layout", query: "remaining=3000&balance=700" }, async (w) => {
  await w.see(".screen.home .play")
  await w.sweep("title, first")
  await w.tap(".screen.home .play")
  await w.see(".hud:not([hidden])")
  await w.rest(1500)
  await w.host("pause()")
  await w.sweep("in play")
  await w.host("resume()")
  await w.test("T.theirs()")
  await w.rest(400)
  await w.host("pause()")
  await w.sweep("an owl's turn")
  await w.host("resume()")
  await w.test("T.deal()")
  await w.rest(1500)
  await w.test("T.pick(true)")
  await w.rest(500)
  await w.host("pause()")
  await w.sweep("naming a suit")
  await w.host("resume()")
  await w.test("T.pick(false)")
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu")
  await w.key("Escape")
  await w.test("T.win()")
  await w.see(".round-card")
  await w.rest(500)
  await w.sweep("won, first")

  await w.seed(middle)
  await w.sweep("title, middle")
  await w.tap(".tile.places")
  await w.see(".screen.places")
  await w.sweep("places, some open")
  await w.key("Escape")
  await w.see(".screen.home")
  await w.tap(".tile.looks")
  await w.see(".screen.looks")
  await w.sweep("looks, some had")
  await w.key("Escape")
  await w.see(".screen.home")
  await w.test("T.crowd()")
  await w.see(".card .offer")
  await w.sweep("won, all there is")
  await w.host("set({ next: 'correct' })")
  await w.tap(".card .offer")
  await w.see(".moment-card")
  await w.host("pause()")
  await w.sweep("a look from the nest")
  await w.host("resume()")
  await w.see(".round-card")

  await w.seed(later)
  await w.sweep("title, all")
  await w.tap(".tile.places")
  await w.see(".screen.places")
  await w.sweep("places")
  await moves(w, "places", ".place-art")
  await w.key("Escape")
  await w.see(".screen.home")
  await w.tap(".tile.keeps")
  await w.see(".screen.keeps")
  await moves(w, "keepsakes", ".who-art")
  await w.tap("button.gave")
  for (const page of [1, 2, 3]) {
    await w.sweep(`keepsakes ${page}`)
    await w.tap(".turn.nxt")
  }
  await w.key("Escape")
  await w.see(".screen.home")
  await w.tap(".tile.looks")
  await w.see(".screen.looks")
  await w.sweep("card backs")
  await moves(w, "card backs", ".swatch-art")
  await w.tap(".tab:not(.on)")
  await w.sweep("lights")
  await w.key("Escape")
  await w.see(".screen.home")
  await w.tap(".tile.places")
  await w.see(".screen.places")
  // The last place: four at the table, and every card that does something.
  await w.tap(".place:last-child")
  await w.see(".hud:not([hidden])")
  await w.test("T.full()")
  await w.host("pause()")
  await w.sweep("a full wing")
  await w.host("resume()")
  for (const [name, wish] of [["same suit", WISHES[11][0]], ["new suit", WISHES[1][2]], ["every suit", WISHES[11][1]], ["an eight", WISHES[11][2]], ["the light", WISHES[10][0]]] as const) {
    await w.test(`T.table.wish = ${JSON.stringify(wish)}; T.table.remember(); T.table.ask4()`)
    await w.rest(500)
    await w.host("pause()")
    await w.sweep(`a wish: ${name}`)
    await w.host("resume()")
  }
  await w.test("T.table.show([{ what: 'keep', seat: 1 }, { what: 'keep', seat: 3 }])")
  await w.rest(500)
  await w.host("pause()")
  await w.sweep("owls that wait")
  await w.host("resume()")
  await w.test("T.table.introduce('pairs')")
  await w.rest(1500)
  await w.host("pause()")
  await w.sweep("something new")
  await w.host("resume()")
  await w.test("T.table.dismiss()")
  for (const rule of ["steps", "ball", "light", "bell"]) {
    await w.test(`T.table.introduce('${rule}')`)
    await w.rest(1700)
    await w.host("pause()")
    await w.sweep(`new: ${rule}`)
    await w.host("resume()")
    await w.test("T.table.dismiss()")
  }
  await w.tap(".menu-btn")
  await w.see(".sheet:not([hidden])")
  await w.sweep("menu, eight rules")
  await w.key("Escape")
  await w.test("T.win()")
  await w.see(".card .offer")
  await w.rest(500)
  await w.sweep("won, a nest")
  await w.host("set({ next: 'incorrect' })")
  await w.tap(".card .offer")
  await w.see(".moment-card")
  await w.host("pause()")
  await w.sweep("the nest stays full")
  await w.host("resume()")
  await w.see(".round-card")
  await w.test("T.visited()")
  await w.host("timeUp()")
  await w.see(".end-card")
  await w.sweep("end")
})

// The looks are prizes: at the two smallest frames a card back is still 44 px wide and more.
for (const at of SIZES.filter((s) => s.w === 320 || s.w === 568))
  await walkGame({ dir: new URL("..", import.meta.url), name: "looks", query: "remaining=3000&balance=700", at, sizes: [at] }, async (w) => {
    await w.seed(later)
    await w.tap(".tile.looks")
    await w.see(".screen.looks")
    const box = await w.read<number>("Math.min(...[...document.querySelectorAll('.swatch-art')].map((c) => c.getBoundingClientRect().width))")
    const wide = (box / BOX) * BACK_WIDE
    w.check(`a card back is 44 px wide at ${at.w}x${at.h}`, wide >= 44, `${Math.round(wide)} px`)
    await w.sweep("card backs")
  })
