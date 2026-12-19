// The wardrobe: every item is earned by play, the skus match the manifest,
// every item is drawn, and a crate gives the nearest treat first.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { COATS, drawTopper, drawTray } from "./game/art.ts"
import { emptySave } from "./save.ts"
import { earned, findItem, GIFT_ORDER, has, ITEMS, itemKey, nearness, nextGift, SKUS } from "./wardrobe.ts"

const manifest = JSON.parse(readFileSync(new URL("../game.json", import.meta.url), "utf8")) as { skus: Record<string, number>; awards: Record<string, unknown> }

/** A 2D context that only remembers what was asked of it. */
function recorder(): { g: CanvasRenderingContext2D; trace: string[] } {
  const trace: string[] = []
  const g = new Proxy({} as Record<string, unknown>, {
    get: (_t, key: string) => (...args: unknown[]) => {
      trace.push(`${key}(${args.map((a) => (typeof a === "number" ? a.toFixed(1) : String(a))).join(",")})`)
      return { addColorStop: () => {} }
    },
    set: (_t, key: string, value) => {
      trace.push(`${key}=${String(value)}`)
      return true
    },
  })
  return { g: g as unknown as CanvasRenderingContext2D, trace }
}

test("the game sells exactly the skus game.json prices, and declares no awards", () => {
  assert.deepEqual([...SKUS].sort(), Object.keys(manifest.skus).sort())
  assert.deepEqual(manifest.awards, {})
})

test("every item that has a price can also be earned by play, within a long career", () => {
  for (const item of ITEMS) {
    if (item.sku) assert.ok(item.earn, `${itemKey(item)} is earned by play too`)
    const e = item.earn
    if (!e) continue
    if ("stars" in e) assert.ok(e.stars <= 120, `${itemKey(item)}: ${e.stars} stars`)
    if ("wins" in e) assert.ok(e.wins <= 15, `${itemKey(item)}: ${e.wins} wins`)
    if ("trophies" in e) assert.ok(e.trophies <= 12, `${itemKey(item)}: ${e.trophies} trophies of 16`)
  }
  assert.equal(new Set(ITEMS.map(itemKey)).size, ITEMS.length)
})

test("every item is drawn, each its own way", () => {
  for (const item of ITEMS.filter((i) => i.shelf === "coat")) assert.ok(COATS[item.id], `${item.id} coat`)
  const traces = new Map<string, string>()
  for (const item of ITEMS) {
    if (item.shelf === "coat") continue
    const { g, trace } = recorder()
    if (item.shelf === "tray") drawTray(g, item.id, 0, 0, 40)
    else drawTopper(g, item.id, 0, 0, 40, 0)
    if (item.id !== "none") assert.ok(trace.some((t) => t.startsWith("fill") || t.startsWith("stroke")), `${itemKey(item)} draws something`)
    traces.set(itemKey(item), trace.join(";"))
  }
  const drawn = [...traces.entries()].filter(([k]) => k !== "topper:none")
  assert.equal(new Set(drawn.map(([, t]) => t)).size, drawn.length, "no two items look alike")
})

test("play earns items: stars, wins, trophies; nearness fills toward each", () => {
  const save = emptySave()
  const none = new Set<string>()
  const mint = findItem("coat", "mint")
  const waffle = findItem("tray", "waffle")
  const crown = findItem("topper", "crown")
  assert.ok(mint && waffle && crown)
  assert.ok(!has(save, mint, none))
  save.stars = 3
  assert.ok(nearness(save, mint.earn) > 0.7 && !earned(save, mint.earn))
  save.stars = 4
  assert.ok(has(save, mint, none))
  save.wins = 3
  assert.ok(has(save, waffle, none))
  save.trophies = 0b1111_1111_1110
  assert.ok(!has(save, crown, none))
  save.trophies |= 1
  assert.ok(has(save, crown, none))
})

test("bought or given counts as had", () => {
  const save = emptySave()
  const gold = findItem("coat", "gold")
  assert.ok(gold)
  assert.ok(has(save, gold, new Set(["coat-gold"])))
  save.gifts.push("coat:gold")
  assert.ok(has(save, gold, new Set()))
})

test("a crate gives the next thing in order, skipping what the child has", () => {
  const save = emptySave()
  const owned = new Set<string>()
  const first = nextGift(save, owned)
  assert.equal(first && itemKey(first), GIFT_ORDER[0])
  save.gifts.push(GIFT_ORDER[0] as string)
  owned.add("coat-mint")
  const second = nextGift(save, owned)
  assert.equal(second && itemKey(second), GIFT_ORDER[2])
  for (const key of GIFT_ORDER) save.gifts.push(key)
  assert.equal(nextGift(save, owned), null)
  for (const key of GIFT_ORDER) {
    const [shelf, id] = key.split(":") as ["coat", string]
    assert.ok(findItem(shelf, id)?.sku, `${key} is a real item with a price`)
  }
})
