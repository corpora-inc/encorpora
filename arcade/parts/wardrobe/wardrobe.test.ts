import assert from "node:assert/strict"
import { test } from "node:test"

import { defineWardrobe, itemKey } from "./index.ts"

type Save = { gifts: string[]; stars: number; wins: number }
const none = new Set<string>()
const save = (more: Partial<Save> = {}): Save => ({ gifts: [], stars: 0, wins: 0, ...more })
const spec = {
  measures: { stars: (s: Save) => s.stars, wins: (s: Save) => s.wins },
  shelves: {
    coat: [{ id: "plain", name: "Plain" }, { id: "mint", name: "Mint", earn: { stars: 4 } }, { id: "crown", name: "Crown", earn: { wins: 9 }, sku: null }],
    hat: [{ id: "none", name: "None" }, { id: "star", name: "Star", earn: { stars: 16 }, sku: "top-star" }],
  },
  gifts: ["hat:star", "coat:mint"],
} as const
const w = defineWardrobe(spec)

test("the skus are the shelf and the id, or as said, and only for what is sold", () => {
  assert.deepEqual(w.skus, ["coat-mint", "top-star"])
  assert.deepEqual(w.items.map(itemKey), ["coat:plain", "coat:mint", "coat:crown", "hat:none", "hat:star"])
  assert.equal(w.find("coat", "star"), null)
})

test("earned by play, given, or bought: any one is enough", () => {
  const mint = w.find("coat", "mint")
  assert.ok(mint?.earn)
  assert.deepEqual(w.progress(save({ stars: 3 }), mint.earn), [3, 4])
  assert.equal(w.has(save({ stars: 3 }), mint, none), false)
  assert.equal(w.has(save({ stars: 4 }), mint, none), true)
  assert.equal(w.has(save({ gifts: ["coat:mint"] }), mint, none), true)
  assert.equal(w.has(save(), mint, new Set(["coat-mint"])), true)
  assert.deepEqual([...w.keys(save({ wins: 9 }), none)], ["coat:plain", "coat:crown", "hat:none"])
})

test("gifts come in their order, passing over what is had", () => {
  assert.equal(w.nextGift(save(), none)?.id, "star")
  assert.equal(w.nextGift(save({ stars: 16 }), none), null)
  assert.equal(w.nextGift(save(), new Set(["top-star"]))?.id, "mint")
})

test("a list no child could start from or finish is refused at once", () => {
  const bad = (more: object) => () => defineWardrobe({ ...spec, ...more } as never)
  assert.throws(bad({ shelves: { coat: [{ id: "mint", name: "Mint", earn: { stars: 4 } }] }, gifts: [] }), /starts with/)
  assert.throws(bad({ shelves: { coat: [{ id: "a", name: "A" }, { id: "a", name: "B" }] }, gifts: [] }), /share an id/)
  assert.throws(bad({ shelves: { coat: [{ id: "a", name: "A" }, { id: "b", name: "B", earn: { moons: 1 } }] }, gifts: [] }), /nothing measures/)
  assert.throws(bad({ gifts: ["coat:gone"] }), /cannot be given/)
})
