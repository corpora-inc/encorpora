// The wardrobe against the manifest: every sku priced there, every piece earnable by play.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { ALL_PIECES, ANIMALS, earned, PAPERS, SKUS, TRAILS } from "./wardrobe.ts"

const manifest = JSON.parse(readFileSync(new URL("../game.json", import.meta.url), "utf8")) as {
  skus: Record<string, { price: number }>
  awards: Record<string, unknown>
  problems: string[]
}

test("every sku the game sells is priced in game.json, and nothing else is", () => {
  assert.deepEqual([...SKUS].sort(), Object.keys(manifest.skus).sort())
  for (const [sku, { price }] of Object.entries(manifest.skus)) assert.ok(Number.isInteger(price) && price >= 1 && price <= 3600, sku)
})

test("the game declares no awards: it never invents play time", () => {
  assert.deepEqual(manifest.awards, {})
})

test("every piece but the starting three is earned by play, and the first of each shelf comes soon", () => {
  for (const p of ALL_PIECES) {
    if (p.sku === null) assert.equal(p.earn, null, `${p.id} is everyone's`)
    else assert.ok(p.earn !== null, `${p.id} can be earned`)
  }
  const start = { rank: 0, stars: 0, far: 0 }
  for (const shelf of [ANIMALS, PAPERS, TRAILS]) {
    assert.ok(earned(shelf[0]?.earn ?? null, start), "the first is owned from the start")
    const next = shelf[1]?.earn
    assert.ok(next)
    // A few good runs: rank 2 (six missions), 150 stars, a 500 m run.
    assert.ok(earned(next, { rank: 2, stars: 150, far: 500 }), "the second is a few runs away")
  }
})

test("everything is in reach of a child who keeps playing", () => {
  const all = { rank: 15, stars: 6000, far: 3500 }
  for (const p of ALL_PIECES) assert.ok(earned(p.earn, all), p.id)
})

test("dearer pieces cost more points", () => {
  const price = (sku: string | null) => (sku ? (manifest.skus[sku]?.price ?? 0) : 0)
  for (const shelf of [ANIMALS, PAPERS, TRAILS]) {
    for (let i = 2; i < shelf.length; i++) assert.ok(price(shelf[i]?.sku ?? null) >= price(shelf[i - 1]?.sku ?? null), `${shelf[i]?.id}`)
  }
})
