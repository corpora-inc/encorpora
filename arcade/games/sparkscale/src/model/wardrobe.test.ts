// The decor matches the manifest, and every piece can be earned by play.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { emptySave } from "./save.ts"
import { earned, earnText, has, ITEMS, nearness, SHELVES, SKUS } from "./wardrobe.ts"

const manifest = JSON.parse(readFileSync(new URL("../../game.json", import.meta.url), "utf8")) as { skus: Record<string, { price: number }>; awards: Record<string, unknown> }

test("game.json sells exactly the decor's skus, each priced", () => {
  assert.deepEqual(Object.keys(manifest.skus).sort(), [...SKUS].sort())
  for (const sku of SKUS) {
    const price = manifest.skus[sku]?.price ?? 0
    assert.ok(price >= 1 && price <= 3600, sku)
  }
  assert.deepEqual(manifest.awards, {}, "the game pays no awards: the host owns points")
})

test("every piece sold can also be earned by play, and every shelf has one to start with", () => {
  for (const item of ITEMS) if (item.sku !== null) assert.notEqual(item.earn, null, item.id)
  for (const shelf of SHELVES) assert.ok(ITEMS.some((i) => i.shelf === shelf && i.earn === null && i.sku === null))
  for (const item of ITEMS) if (item.earn !== null) assert.ok(earnText(item.earn).length > 0)
})

test("a piece is had when earned or owned, never otherwise", () => {
  const save = emptySave(1)
  const cherry = ITEMS.find((i) => i.id === "cherry") as (typeof ITEMS)[number]
  assert.equal(has(save, cherry, new Set()), false)
  assert.equal(has(save, cherry, new Set(["roof-cherry"])), true)
  save.state.life.dragons = 2500
  assert.equal(nearness(save.state, cherry.earn), 0.5)
  save.state.life.dragons = 5000
  assert.ok(earned(save.state, cherry.earn))
  assert.equal(has(save, cherry, new Set()), true)
})
