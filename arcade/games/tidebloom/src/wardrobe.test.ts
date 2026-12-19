// The wardrobe: every item is earned by play, the skus match the manifest,
// every item is drawn, and a clam gives the nearest treat first.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { SPECIES } from "./core/creatures.ts"
import { LEVELS } from "./core/levels.ts"
import { PIECE_SKINS, POOL_SKINS, SPLASH_SKINS } from "./game/skins.ts"
import { emptySave, recordWin } from "./save.ts"
import { earned, findItem, GIFT_ORDER, has, ITEMS, itemKey, nearness, nextGift, SKUS, type Shelf } from "./wardrobe.ts"

const manifest = JSON.parse(readFileSync(new URL("../game.json", import.meta.url), "utf8")) as { skus: Record<string, { price: number }>; awards: Record<string, unknown> }

test("the game sells exactly the skus game.json prices, and declares no awards", () => {
  assert.deepEqual([...SKUS].sort(), Object.keys(manifest.skus).sort())
  assert.deepEqual(manifest.awards, {})
  for (const [sku, { price }] of Object.entries(manifest.skus)) assert.ok(price >= 60 && price <= 900, `${sku} costs ${price} seconds`)
})

test("every item with a price is also earned by play, and every goal of play can be reached", () => {
  for (const item of ITEMS) {
    if (item.sku) assert.ok(item.earn, `${itemKey(item)} is earned by play too`)
    const earn = item.earn
    if (!earn) continue
    if ("shells" in earn) assert.ok(earn.shells <= LEVELS.length * 3, `${itemKey(item)} needs ${earn.shells} of ${LEVELS.length * 3} shells`)
    if ("friends" in earn) assert.ok(earn.friends <= SPECIES.length, `${itemKey(item)} needs ${earn.friends} of ${SPECIES.length} friends`)
  }
})

test("every item has a look, once", () => {
  const looks: Record<Shelf, readonly { id: string }[]> = { pieces: PIECE_SKINS, pool: POOL_SKINS, splash: SPLASH_SKINS }
  for (const item of ITEMS) assert.ok(looks[item.shelf].some((l) => l.id === item.id), `${itemKey(item)} is drawn`)
  for (const [shelf, list] of Object.entries(looks)) for (const look of list) assert.ok(findItem(shelf as Shelf, look.id), `${shelf}:${look.id} is on a shelf`)
  assert.equal(new Set(ITEMS.map(itemKey)).size, ITEMS.length)
  for (const shelf of ["pieces", "pool", "splash"] as const) assert.equal(ITEMS.filter((i) => i.shelf === shelf && i.earn === null).length, 1, `${shelf} has one look to start with`)
})

test("play earns items: shells, friends, the endless best, days of today's pool", () => {
  const save = emptySave()
  const sparkle = findItem("splash", "sparkle")
  const fish = findItem("splash", "fish")
  const ember = findItem("pieces", "ember")
  const twilight = findItem("pool", "twilight")
  assert.ok(sparkle && fish && ember && twilight)
  assert.equal(earned(save, sparkle.earn), false)
  recordWin(save, 0, 3, 1)
  recordWin(save, 1, 3, 2)
  assert.equal(earned(save, sparkle.earn), true)
  assert.equal(nearness(save, fish.earn), 0)
  save.cove[0] = 1
  save.cove[7] = 2
  assert.equal(nearness(save, fish.earn), 0.5)
  save.cove[3] = 1
  save.cove[9] = 1
  assert.equal(earned(save, fish.earn), true)
  save.best = 1499
  assert.equal(earned(save, ember.earn), false)
  save.best = 1500
  assert.equal(earned(save, ember.earn), true)
  save.daily.days = 3
  assert.equal(earned(save, twilight.earn), true)
})

test("bought or given counts as had", () => {
  const save = emptySave()
  const gold = findItem("pieces", "gold")
  assert.ok(gold)
  assert.equal(has(save, gold, new Set()), false)
  assert.equal(has(save, gold, new Set(["pieces-gold"])), true)
  save.gifts.push("pieces:gold")
  assert.equal(has(save, gold, new Set()), true)
})

test("a clam gives the next thing in order, skipping what the child has", () => {
  for (const key of GIFT_ORDER) {
    const [shelf, id] = key.split(":") as [Shelf, string]
    assert.ok(findItem(shelf, id)?.earn, `${key} is a real item that play also earns`)
  }
  const save = emptySave()
  assert.equal(nextGift(save, new Set())?.id, "sparkle")
  recordWin(save, 0, 3, 1)
  recordWin(save, 1, 3, 1)
  assert.equal(nextGift(save, new Set())?.id, "candy", "sparkle is earned by six shells")
  assert.equal(nextGift(save, new Set(["pieces-candy"]))?.id, "lagoon")
  save.gifts.push(...GIFT_ORDER)
  assert.equal(nextGift(save, new Set()), null)
})
