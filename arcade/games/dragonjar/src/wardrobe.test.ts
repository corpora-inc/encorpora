// The wardrobe: every item is earned by play, the skus match the manifest,
// every item is drawn, and a gift gives the nearest treat first.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { GLASS_IDS, PARASOL_IDS, TRAIL_IDS } from "./game/art.ts"
import { HAT_IDS } from "./game/creatures.ts"
import { fullSave } from "./full.ts"
import { BOOK_SIZE, emptySave, totalMerges, totalStars } from "./save.ts"
import { JARS } from "./sim/jars.ts"
import { earned, findItem, GIFT_ORDER, has, ITEMS, itemKey, nearness, nextGift, SKUS } from "./wardrobe.ts"

const manifest = JSON.parse(readFileSync(new URL("../game.json", import.meta.url), "utf8")) as { skus: Record<string, { price: number }>; awards: Record<string, unknown> }

test("the game sells exactly the skus game.json prices, and declares no awards", () => {
  assert.deepEqual([...SKUS].sort(), Object.keys(manifest.skus).sort())
  assert.deepEqual(manifest.awards, {})
})

test("every item with a price can also be earned by play, and every goal is reachable", () => {
  const maxStars = JARS.length * 12
  for (const item of ITEMS) {
    if (item.sku) assert.ok(item.earn, `${itemKey(item)} is earned by play too`)
    const earn = item.earn
    if (earn && "stars" in earn) assert.ok(earn.stars <= maxStars, `${itemKey(item)} needs ${earn.stars} of ${maxStars} stars`)
    if (earn && "book" in earn) assert.ok(earn.book <= BOOK_SIZE)
  }
  // Each shelf has one thing worn from the start.
  for (const shelf of ["hat", "glass", "trail", "parasol"] as const) assert.equal(ITEMS.filter((i) => i.shelf === shelf && i.earn === null).length, 1)
})

test("every item has a look, once", () => {
  const looks = { hat: HAT_IDS as readonly string[], glass: GLASS_IDS as readonly string[], trail: TRAIL_IDS as readonly string[], parasol: PARASOL_IDS as readonly string[] }
  for (const item of ITEMS) assert.ok(looks[item.shelf].includes(item.id), `${itemKey(item)} is drawn`)
  assert.equal(new Set(ITEMS.map(itemKey)).size, ITEMS.length)
  for (const key of GIFT_ORDER) assert.ok(ITEMS.some((i) => itemKey(i) === key), key)
})

test("play earns items: stars, merges, the Book, dragons", () => {
  const save = emptySave()
  const party = findItem("hat", "party")
  const hearts = findItem("trail", "hearts")
  const rainbow = findItem("glass", "rainbow")
  assert.ok(party && hearts && rainbow)
  const none = new Set<string>()
  assert.ok(!has(save, party, none))
  save.stars = { pantry: 0b011 }
  assert.equal(totalStars(save), 2)
  assert.ok(has(save, party, none))
  save.merges = 149
  assert.ok(!earned(save, hearts.earn))
  assert.ok(nearness(save, hearts.earn) > 0.95)
  save.merges = 150
  assert.ok(earned(save, hearts.earn))
  save.dragons = { pantry: 1 }
  assert.ok(has(save, rainbow, none))
})

test("bought or given counts as had; a gift gives the next not had", () => {
  const save = emptySave()
  const crown = findItem("hat", "crown")
  assert.ok(crown)
  assert.ok(has(save, crown, new Set(["hat-crown"])))
  assert.equal(nextGift(save, new Set()) && itemKey(nextGift(save, new Set()) as never), GIFT_ORDER[0])
  save.gifts.push(GIFT_ORDER[0] as string)
  assert.equal(itemKey(nextGift(save, new Set()) as never), GIFT_ORDER[1])
  for (const key of GIFT_ORDER) save.gifts.push(key)
  assert.equal(nextGift(save, new Set()), null)
})

test("merges in a jar left waiting count toward a look already, and count once when it is finished", () => {
  const save = emptySave()
  const dots = findItem("parasol", "dots")
  assert.ok(dots)
  const full = fullSave().kept.moon
  assert.ok(full)
  save.merges = 190
  save.kept.moon = { ...full, turn: 0, game: { ...full.game, stats: { ...full.game.stats, merges: 45 } } }
  assert.equal(totalMerges(save), 235)
  assert.ok(has(save, dots, new Set()))
  save.merges += 45
  delete save.kept.moon
  assert.equal(totalMerges(save), 235)
})
