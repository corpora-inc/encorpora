import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { saveFaults } from "../../../../parts/save/index.ts"
import { fakeArcade, type FakeOptions, twoVisits } from "../../../../parts/seam/fake.ts"
import { missingTokens } from "../../../../parts/shell/tokens.ts"
import { SAVE } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { BASKET_EVERY, bloomsFor, type HoleDone, Seam } from "./seam.ts"

const DONE: HoleDone = { n: 0, day: "", strokes: 2, par: 2, nudged: false, long: false, hops: 0, before: [] }
async function ready(options: FakeOptions = {}) {
  const fake = fakeArcade({ skus: WARDROBE.skus, ...options })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  const round = (from: number) => {
    seam.beginRound()
    const before: number[] = []
    for (let i = 0; i < 3; i++) before.push(seam.holed({ ...DONE, n: from + i, before }).blooms)
  }
  return { ...fake, seam, round }
}

test("everything a child has is there on the next visit", async () => {
  const full = {
    ...SAVE.empty(),
    way: 31,
    blooms: SAVE.empty().blooms.map((_, i) => i % 4),
    holes: 44,
    rounds: 12,
    allBlooms: 90,
    aces: 5,
    hops: 7,
    ease: 2,
    day: { date: "2026-12-20", best: 3, streak: 4, days: 9 },
    left: [{ n: 31, day: "", x: 402, y: 877, strokes: 3, nudged: true, hops: 1, did: 1, log: 2, blooms: [2] }, { n: -1, day: "2026-12-20", x: 100, y: 1200, strokes: 1, nudged: false, hops: 0, did: 0, log: 0, blooms: [] }],
    rests: 2,
    told: ["plant:bluebell"],
    seen: 1,
    own: ["acorn-moon"],
    gifts: ["shell:mint"],
    acorn: "bee",
    shell: "mint",
  }
  assert.deepEqual(saveFaults(SAVE, full), [])
  assert.deepEqual(await twoVisits(full, (arcade) => new Seam(arcade)), full)
})

test("a hole is kept at once; three are a round, reported and ended with its blossoms", async () => {
  const { seam, of, round, stored } = await ready()
  round(0)
  assert.equal(seam.save.way, 3)
  assert.deepEqual(seam.save.blooms.slice(0, 4), [3, 3, 3, 0])
  assert.deepEqual(of("report")[0]?.input, { name: "round-over", hole: 3, blooms: 9 })
  assert.deepEqual(of("round.end").map((c) => c.input), [9])
  await seam.settled()
  assert.deepEqual(stored(), seam.save)
})

test("a hole played again never takes a blossom back, and does not move the way on", async () => {
  const { seam, round } = await ready()
  round(0)
  seam.holed({ ...DONE, n: 1, strokes: 9 })
  assert.equal(seam.save.blooms[1], 3)
  assert.equal(seam.save.way, 3)
})

test("blossoms: all three at par, one always", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 40].map((s) => bloomsFor(s, 2)), [3, 3, 2, 2, 1, 1])
})

test("a child who is carried meets a wider cup, and par takes one step back", async () => {
  const { seam } = await ready()
  seam.holed({ ...DONE, strokes: 7, nudged: true, long: true })
  seam.holed({ ...DONE, n: 1, strokes: 8, long: true })
  assert.equal(seam.save.ease, 2)
  seam.holed({ ...DONE, n: 2 })
  assert.equal(seam.save.ease, 1)
})

test("a basket comes every few rounds, and a right answer gives the next look", async () => {
  const { seam, round } = await ready()
  for (let i = 0; i < BASKET_EVERY; i++) round(i * 3)
  assert.equal(seam.onOffer, true)
  assert.ok((await seam.openBasket())?.given)
  assert.equal(seam.onOffer, false)
})

test("what is new waits to be told until a card has shown it", async () => {
  const { seam, round } = await ready()
  round(0)
  assert.deepEqual(seam.news(), ["plant:moon-daisy"])
  seam.tell(["plant:moon-daisy"])
  assert.deepEqual(seam.news(), [])
})

test("with points and problems off the game is whole", async () => {
  const { seam, of, round } = await ready({ wallet: false, problems: false })
  for (let i = 0; i < 8; i++) round(i * 3)
  assert.equal(of("problem.ask").length, 0)
  assert.ok(seam.rack.shop("acorn").some((e) => e.item.earn && e.have), "a look earned by play")
})

test("game.json sells exactly what the wardrobe does, and the theme is whole", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
  assert.deepEqual(Object.keys((JSON.parse(read("game.json")) as { skus: object }).skus).sort(), [...WARDROBE.skus].sort())
  assert.deepEqual(missingTokens(read("src/style.css")), [])
})
