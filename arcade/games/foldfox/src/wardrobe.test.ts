// The wardrobe against the manifest: every sku priced there, every piece earnable by play.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { ALL_PIECES, ANIMALS, earned, nextPal, nextSurprise, PALS, PAPERS, SKUS, surpriseIsDue, TRAILS } from "./wardrobe.ts"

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

/** The last papers, for a child with nearly everything. */
const NEVER_SOLD: readonly string[] = ["picnic", "waves", "aurora", "pebbles", "window", "tartan", "dunes", "berries", "zigzag"]

test("every piece but the starting four is earned by play, and the first of each shelf comes soon", () => {
  for (const p of ALL_PIECES) {
    if (p.shelf === "pals") assert.ok(p.sku === null && (p.earn === null) === (p.id === "none"), `${p.id}: a pal is found, never sold`)
    else if (NEVER_SOLD.includes(p.id)) assert.ok(p.sku === null && p.earn !== null, `${p.id}: met by playing on, never sold`)
    else if (p.sku === null) assert.equal(p.earn, null, `${p.id} is everyone's`)
    else assert.ok(p.earn !== null, `${p.id} can be earned`)
  }
  const start = { runs: 0, rank: 0, stars: 0, total: 0, folds: 0, pals: 0 }
  for (const shelf of [ANIMALS, PAPERS, TRAILS]) {
    assert.ok(earned(shelf[0]?.earn ?? null, start), "the first is owned from the start")
    const next = shelf[1]?.earn
    assert.ok(next)
    // The first visit or two: three missions, 120 stars, five folds.
    assert.ok(earned(next, { runs: 0, rank: 1, stars: 120, total: 1500, folds: 5, pals: 0 }), "the second is a few runs away")
  }
  // Pals: the first after a couple of runs that reach the second land.
  assert.ok(earned(PALS[1]?.earn ?? null, { runs: 0, rank: 0, stars: 0, total: 0, folds: 0, pals: 3 }))
})

test("pals take more pieces each, and the next one is always named", () => {
  const needs = PALS.flatMap((p) => (p.earn && "pals" in p.earn ? [p.earn.pals] : []))
  for (let i = 1; i < needs.length; i++) assert.ok((needs[i] as number) > (needs[i - 1] as number))
  assert.equal(nextPal(0)?.pal.id, "butterfly")
  assert.deepEqual(nextPal(4) && { id: nextPal(4)?.pal.id, need: nextPal(4)?.need, from: nextPal(4)?.from }, { id: "bird", need: 10, from: 3 })
  assert.equal(nextPal(needs[needs.length - 1] as number), null)
})

test("everything is in reach of a child who keeps playing", () => {
  const all = { runs: 240, rank: 30, stars: 64_000, total: 300_000, folds: 620, pals: 500 }
  const have = new Set(ALL_PIECES.filter((p) => earned(p.earn, all)))
  // The rest come one after another, each after a while with nothing else new.
  for (let next = nextSurprise((p) => have.has(p)); next; next = nextSurprise((p) => have.has(p))) {
    assert.ok(surpriseIsDue(next, 40, 0) && surpriseIsDue(next, 1, 1800) && !surpriseIsDue(next, 4, 100), next.id)
    have.add(next)
  }
  for (const p of ALL_PIECES) assert.ok(have.has(p), p.id)
})

test("dearer pieces cost more points", () => {
  const price = (sku: string | null) => (sku ? (manifest.skus[sku]?.price ?? 0) : 0)
  for (const shelf of [ANIMALS, PAPERS, TRAILS]) {
    const sold = shelf.filter((p) => !NEVER_SOLD.includes(p.id))
    for (let i = 2; i < sold.length; i++) assert.ok(price(sold[i]?.sku ?? null) >= price(sold[i - 1]?.sku ?? null), `${sold[i]?.id}`)
  }
})

test("every paper and trail has a swatch of its own on the shelf", () => {
  const css = readFileSync(new URL("./style.css", import.meta.url), "utf8")
  for (const p of PAPERS) if (p.id !== "own") assert.ok(css.includes(`.paper-chip.${p.id} {`), p.id)
  for (const t of TRAILS) assert.ok(css.includes(`.trail-chip.${t.id} {`), t.id)
})

test("papers that come by the run take as many as they always did", () => {
  const goals = PAPERS.flatMap((p) => (p.earn && "runs" in p.earn ? [[p.id, p.earn.runs]] : []))
  assert.deepEqual(goals, [["dots", 13], ["stripes", 18], ["washi", 23], ["news", 28], ["leaf", 33], ["map", 38], ["night", 43], ["marble", 48], ["comic", 104], ["rainbow", 140], ["gold", 195], ["galaxy", 240]])
})
