import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { fakeArcade, type FakeOptions, twoVisits } from "../../../../parts/seam/fake.ts"
import { saveFaults } from "../../../../parts/save/index.ts"
import { missingTokens } from "../../../../parts/shell/tokens.ts"
import { CHILDREN, playRound } from "../core/rules.ts"
import { SAVE } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { BOX_EVERY, Seam } from "./seam.ts"

async function ready(options: FakeOptions = {}) {
  const fake = fakeArcade({ skus: WARDROBE.skus, ...options })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  const play = (level: number) => {
    seam.beginRound()
    return seam.finish(playRound(level, level, CHILDREN.careful))
  }
  return { ...fake, seam, play }
}

test("everything a child has is there on the next visit", async () => {
  // A new field in the save goes here too, away from its default: the test says so if it is forgotten.
  const full = { ...SAVE.empty(), stars: SAVE.empty().stars.map((_, i) => i % 4), rounds: 12, rests: 2, seen: 1, own: ["lamp-moon"], gifts: ["lamp:ember"], lamp: "ember" }
  assert.deepEqual(saveFaults(SAVE, full), [])
  assert.deepEqual(await twoVisits(full, (arcade) => new Seam(arcade)), full)
})

test("a round is kept, reported and ended with its score", async () => {
  const { seam, of, play } = await ready()
  const stars = play(1)
  assert.equal(seam.save.stars[0], stars)
  assert.deepEqual(of("report")[0]?.input, { name: "round-over", level: 1, stars })
  assert.equal(of("round.begin").length, of("round.end").length)
})

test("a box comes every few rounds, and a right answer gives the next look", async () => {
  const { seam, play } = await ready()
  for (let i = 1; i <= BOX_EVERY; i++) play(i)
  assert.equal(seam.onOffer, true)
  assert.ok((await seam.openBox())?.given)
  assert.equal(seam.onOffer, false)
})

test("with points and problems off the game is whole", async () => {
  const { seam, of, play } = await ready({ wallet: false, problems: false })
  for (let i = 1; i <= 8; i++) play(i)
  assert.equal(of("problem.ask").length, 0)
  assert.ok(seam.rack.shop("lamp").some((e) => e.item.earn && e.have), "a look earned by play")
})

test("game.json sells exactly what the wardrobe does, and the theme is whole", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
  assert.deepEqual(Object.keys((JSON.parse(read("game.json")) as { skus: object }).skus).sort(), [...WARDROBE.skus].sort())
  assert.deepEqual(missingTokens(read("src/style.css")), [])
})
