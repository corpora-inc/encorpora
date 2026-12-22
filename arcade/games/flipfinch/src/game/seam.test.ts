import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { fakeArcade, type FakeOptions, twoVisits } from "../../../../parts/seam/fake.ts"
import { saveFaults } from "../../../../parts/save/index.ts"
import { missingTokens } from "../../../../parts/shell/tokens.ts"
import type { Side } from "../../../../parts/turns/index.ts"
import { GARDENS } from "../core/board.ts"
import { FEATS } from "../core/feats.ts"
import { type ChildId, childMove, replay, RIVALS } from "../core/rivals.ts"
import { TOUR } from "../core/tour.ts"
import { SAVE, type SaveData } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { BASKET_EVERY, Seam, type Table } from "./seam.ts"

async function ready(options: FakeOptions = {}) {
  const fake = fakeArcade({ skus: WARDROBE.skus, ...options })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  return { ...fake, seam }
}
function through(table: Table, moves = 99, child: ChildId = "careful"): Table {
  const { match, of } = table
  while (match.over === null && match.moves.length < moves) {
    if (match.mine) match.play(childMove(child, of.garden, match.state, 1, match.moves.length))
    else match.tick(10, 60_000)
  }
  return table
}
const full: SaveData = {
  ...SAVE.empty(),
  won: TOUR.map((_, i) => (i % 3) + 1),
  lostAt: TOUR.map((_, i) => i % 5),
  lost: { pud: 2, soot: 6 },
  feats: FEATS.map((_, i) => i),
  games: 61,
  wins: 40,
  wilds: 3,
  going: [{ stop: 4, wilds: 1, round: 7, match: { seed: 9, side: 1 as Side, ease: 2, moves: [3, 7, 9], undone: 1, hints: 2 } }],
  news: ["feat:nest", "coat:snow"],
  rests: 2,
  seen: 1,
  own: ["coat-mint"],
  gifts: ["garden:roses"],
  coat: "mint",
  lattice: "tile",
  garden: "roses",
}

test("everything a child has is there on the next visit", async () => {
  // A new field in the save goes here too, away from its default: the test says so if it is forgotten.
  assert.deepEqual(saveFaults(SAVE, full), [])
  assert.deepEqual(await twoVisits(full, (arcade) => new Seam(arcade)), full)
})

test("a match put down is there tomorrow, move for move, and another does not write over it", async () => {
  const { seam, stored } = await ready()
  const table = through(seam.sit(0, 5), 4)
  seam.keep(table)
  seam.keep(through(seam.sit(1, 6), 4))
  await seam.settled()
  const next = await ready()
  next.seam.save = SAVE.read(JSON.parse(JSON.stringify(stored<SaveData>())))
  assert.equal(next.seam.next, 1, "the one put down last")
  const again = next.seam.sit(0)
  assert.deepEqual(again.match.data(), table.match.data())
  assert.deepEqual(again.match.state.cells, table.match.state.cells)
  assert.deepEqual(through(again).match.moves, through(table).match.moves, "and it goes on as it would have")
})

test("a wild garden put down is the same garden, whatever has been won since", async () => {
  const { seam } = await ready()
  const table = through(seam.sit(TOUR.length, 5), 6)
  seam.keep(table)
  seam.save.wilds = 9
  const again = seam.sit(TOUR.length)
  assert.deepEqual([again.of, again.match.state.board.text], [table.of, table.match.state.board.text])
})

test("a match is kept, reported and ended with its birds; it is no more in progress; and what it brought waits to be shown", async () => {
  const { seam, of, stored } = await ready()
  seam.beginRound()
  const table = through(seam.sit(0, 11))
  const { how, mine } = seam.finish(table)
  await seam.settled()
  assert.deepEqual(of("report")[0]?.input, { name: "match", rival: "pud", garden: "sill", result: how, birds: mine })
  assert.deepEqual(of("round.end").map((c) => c.input), [mine])
  const kept = stored<SaveData>() as SaveData
  assert.deepEqual([kept.games, kept.going], [1, []])
  assert.equal(kept.won[0], how === "won" ? (mine >= 10 ? 3 : 2) : 0)
  const all = [...kept.news]
  assert.ok(all.length > 0)
  assert.deepEqual([...seam.takeNews(2), ...seam.takeNews(99)], all, "each once, none lost")
  assert.equal(seam.save.news.length, 0)
})

test("every state from the start to the end is played again the same", async () => {
  const { seam } = await ready()
  const table = through(seam.sit(TOUR.length, 3))
  assert.deepEqual(replay(table.match, table.of.garden).at(-1)?.cells, table.match.state.cells)
})

test("a hint given is kept, even before the first move, and a match left behind and started again eases the bird", async () => {
  const { seam } = await ready()
  const table = seam.sit(0, 4)
  table.match.hints = 1
  seam.keep(table)
  assert.equal(seam.sit(0).match.hints, 1)
  let eased = 0
  for (let seed = 1; seed <= 12; seed++) {
    seam.save.lost = {}
    seam.giveUp(through(seam.sit(7, seed), 28, "careless"))
    eased += Object.keys(seam.save.lost).length
  }
  assert.ok(eased > 0, "to one who was choosing")
})

test("a basket comes every few matches, and a right answer gives the next look, put on", async () => {
  const { seam } = await ready()
  for (let i = 0; i < BASKET_EVERY; i++) {
    seam.beginRound()
    seam.finish(through(seam.sit(0, i)))
  }
  assert.equal(seam.onOffer, true)
  const given = (await seam.openBasket())?.given
  assert.ok(given && seam.rack.wearing(given.shelf) === given.id)
  assert.equal(seam.onOffer, false)
})

test("with points and problems off the game is whole", async () => {
  const { seam, of } = await ready({ wallet: false, problems: false })
  for (let i = 0; i < 12; i++) {
    seam.beginRound()
    seam.finish(through(seam.sit(seam.next, i)))
  }
  assert.equal(of("problem.ask").length, 0)
  assert.ok(seam.rack.shop("coat").some((e) => e.item.earn && e.have), "a look earned by play")
})

test("game.json sells what the wardrobe does and names every bird and garden, and the theme is whole", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
  const game = JSON.parse(read("game.json")) as { skus: object; events: { match: { rival: { values: string[] }; garden: { values: string[] } } } }
  assert.deepEqual(Object.keys(game.skus).sort(), [...WARDROBE.skus].sort())
  assert.deepEqual(game.events.match.rival.values, RIVALS.map((r) => r.id))
  assert.deepEqual(game.events.match.garden.values, GARDENS.map((x) => x.id))
  assert.deepEqual(missingTokens(read("src/style.css")), [])
})

test("who there is to meet and where come first on the card, before what was found", async () => {
  const { seam } = await ready()
  for (let i = 0; i < 8; i++) {
    seam.beginRound()
    seam.finish(through(seam.sit(seam.next, i)))
    const first = seam.save.news.map((k) => /^(bird|place):/.test(k))
    assert.deepEqual(first, [...first].sort((a, b) => Number(b) - Number(a)))
  }
  assert.ok(seam.save.news.some((k) => k.startsWith("bird:")))
})
