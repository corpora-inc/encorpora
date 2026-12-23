// The wardrobe: every item is earned by play, the skus match the manifest,
// and a chest gives the nearest treat first.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { LEVELS } from "./levels.ts"
import { emptySave, recordFinish } from "./save.ts"
import { earned, findItem, GIFT_ORDER, has, ITEMS, itemKey, nearness, nextGift, SKUS } from "./wardrobe.ts"
import { DRAWINGS } from "./game/friend.ts"
import { FRIENDS, FURS, GLOWS, HATS, TRAILS } from "./game/theme.ts"

const manifest = JSON.parse(readFileSync(new URL("../game.json", import.meta.url), "utf8")) as { skus: Record<string, number>; awards: Record<string, unknown> }

test("the game sells exactly the skus game.json prices, and declares no awards", () => {
  assert.deepEqual([...SKUS].sort(), Object.keys(manifest.skus).sort())
  assert.deepEqual(manifest.awards, {})
})

test("every item that has a price can also be earned by play, and every play goal is reachable", () => {
  const maxDrops = LEVELS.length * 3
  for (const item of ITEMS) {
    if (item.sku) assert.ok(item.earn, `${itemKey(item)} is earned by play too`)
    if (item.earn && "drops" in item.earn) assert.ok(item.earn.drops <= maxDrops, `${itemKey(item)} needs ${item.earn.drops} of ${maxDrops} drops`)
    if (item.earn && "gold" in item.earn) assert.ok(item.earn.gold <= LEVELS.length, `${itemKey(item)} needs ${item.earn.gold} golden lanterns`)
  }
})

test("every item has a look", () => {
  for (const item of ITEMS) {
    const looks = item.shelf === "fur" ? FURS : item.shelf === "hat" ? HATS : item.shelf === "trail" ? TRAILS : item.shelf === "friend" ? FRIENDS : GLOWS
    assert.ok(looks.some((l) => l.id === item.id), `${itemKey(item)} is drawn`)
  }
  assert.equal(new Set(ITEMS.map(itemKey)).size, ITEMS.length)
})

test("play earns items: drops, berries, metres", () => {
  const save = emptySave()
  const mint = findItem("fur", "mint")
  const rose = findItem("glow", "rose")
  const lilac = findItem("glow", "lilac")
  assert.ok(mint && rose && lilac)
  const none = new Set<string>()
  assert.ok(!has(save, mint, none))
  recordFinish(save, 0, 0b111, 0, 600)
  assert.ok(has(save, mint, none))
  save.berries = 79
  assert.ok(!earned(save, rose.earn))
  assert.ok(nearness(save, rose.earn) > 0.9)
  save.berries = 80
  assert.ok(earned(save, rose.earn))
  save.best = 150
  assert.ok(has(save, lilac, none))
})

test("bought or given counts as had", () => {
  const save = emptySave()
  const crown = findItem("hat", "crown")
  assert.ok(crown)
  assert.ok(has(save, crown, new Set(["hat-crown"])))
  save.gifts.push("hat:crown")
  assert.ok(has(save, crown, new Set()))
})

test("a chest gives the next thing in order, skipping what the child has", () => {
  const save = emptySave()
  const owned = new Set<string>()
  const first = nextGift(save, owned)
  assert.equal(first && itemKey(first), GIFT_ORDER[0])
  save.gifts.push(GIFT_ORDER[0] as string)
  owned.add("hat-acorn")
  const second = nextGift(save, owned)
  assert.equal(second && itemKey(second), GIFT_ORDER[2])
  for (const key of GIFT_ORDER) save.gifts.push(key)
  assert.equal(nextGift(save, owned), null)
})

test("every friend has a drawing nobody else has, and a way of flying and of helping", () => {
  const some = FRIENDS.filter((f) => f.kind !== null)
  assert.equal(some.length, 16)
  assert.equal(new Set(some.map((f) => f.kind)).size, 16)
  for (const f of some) assert.ok(f.kind !== null && f.kind in DRAWINGS, f.name)
  assert.ok(new Set(some.map((f) => f.manner)).size >= 6)
  assert.deepEqual([...new Set(some.map((f) => f.does))].sort(), ["glow", "point", "sing"])
})

test("a friend had when it took fewer nights is still had; a child who never met it waits as anyone does", () => {
  const pim = ITEMS.find((i) => i.shelf === "friend" && i.id === "pim") as (typeof ITEMS)[number]
  const none = new Set<string>()
  assert.ok(has({ ...emptySave(), nights: 13, known: ["friend:pim"] }, pim, none))
  assert.ok(!has({ ...emptySave(), nights: 13 }, pim, none))
  assert.ok(!has({ ...emptySave(), nights: 2, known: ["friend:pim"] }, pim, none))
})
