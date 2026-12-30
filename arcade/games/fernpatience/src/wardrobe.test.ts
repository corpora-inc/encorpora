// What play opens: priced as game.json says, and all of it reachable by play
// alone. The long career is played for real in tools/career.test.ts.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { FINDS, PAGES } from "./core/finds.ts"
import { VARIANTS } from "./core/variants.ts"
import { emptySave } from "./save.ts"
import { findItem, GIFT_ORDER, ITEMS, itemKey, nextGift, type Shelf, SKUS } from "./wardrobe.ts"

const manifest = JSON.parse(readFileSync(new URL("../game.json", import.meta.url), "utf8")) as { skus: Record<string, { price: number }> }

test("game.json sells exactly what the wardrobe offers", () => {
  assert.deepEqual(Object.keys(manifest.skus).sort(), [...SKUS].sort())
  assert.deepEqual(ITEMS.filter((i) => i.shelf === "games").map((i) => i.id), VARIANTS.map((v) => v.id))
  for (const i of ITEMS.filter((x) => x.shelf === "games")) assert.equal(i.name, VARIANTS.find((v) => v.id === i.id)?.name)
})

test("each shelf starts with one thing everyone has, and everything else is earned by play", () => {
  for (const shelf of ["games", "back", "table", "flourish", "hat"] as const) assert.equal(ITEMS.filter((i) => i.shelf === shelf && i.earn === null).length, 1)
  for (const i of ITEMS) assert.equal(i.sku === null, i.earn === null)
})

test("a basket gives each of its things once, then nothing", () => {
  const save = emptySave()
  const given: string[] = []
  for (let gift = nextGift(save, new Set()); gift; gift = nextGift(save, new Set())) {
    given.push(itemKey(gift))
    save.gifts.push(itemKey(gift))
  }
  assert.deepEqual(given, GIFT_ORDER)
  for (const key of GIFT_ORDER) {
    const [shelf, id] = key.split(":") as [Shelf, string]
    assert.ok(findItem(shelf, id))
  }
})

test("the leaf book has forty-eight finds, each with its own picture and its own words", () => {
  assert.equal(FINDS.length, 48)
  assert.deepEqual(FINDS.map((f) => f.id), FINDS.map((_, i) => i))
  assert.ok(PAGES.every((p) => p.finds.length === 8))
  assert.equal(new Set(FINDS.map((f) => f.name)).size, 48)
  assert.equal(new Set(FINDS.map((f) => `${f.art.kind}:${f.art.shape}`)).size, 48)
  for (const f of FINDS) assert.ok(f.fact.length <= 72, f.fact)
})
