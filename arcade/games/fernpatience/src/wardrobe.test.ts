// What play opens: priced as game.json says, reachable by play alone, and
// still new things at the hundredth session.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { FINDS, PAGES } from "./core/finds.ts"
import { Rng } from "./core/rng.ts"
import { VARIANTS } from "./core/variants.ts"
import { emptySave, findsFound, goldFound, pressFinds, recordDay, type SaveData, totalWins } from "./save.ts"
import { findItem, GIFT_ORDER, has, haveKeys, ITEMS, itemKey, nextGift, type Shelf, SKUS } from "./wardrobe.ts"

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

// ─── A long career ───────────────────────────────────────────────────────────

type Year = { save: SaveData; news: Map<number, string[]> }

/** `sessions` visits of one or two deals each, by a child who wins `skill` of them. Nothing is bought, nothing given. */
function career(skill: number, sessions: number, seed: number): Year {
  const rng = new Rng(seed)
  const save = emptySave()
  const news = new Map<number, string[]>()
  let before = haveKeys(save, new Set())
  for (let s = 1; s <= sessions; s++) {
    const list: string[] = []
    const deals = 1 + (rng.next() < 0.45 ? 1 : 0)
    for (let d = 0; d < deals; d++) {
      const win = rng.next() < skill
      const mood = s > 40 && rng.next() < 0.4 ? "wild" : "kind"
      save.cards += win ? 52 : 5 + rng.int(28)
      save.played.classic += 1
      if (!win) continue
      save.wins.classic += 1
      for (const p of pressFinds(save, mood, () => rng.next())) list.push(`${p.gold ? "gold" : "find"}:${p.id}`)
      if (d === 0 && s % 3 === 0) recordDay(save, new Date(Date.UTC(2027, 0, s)).toISOString().slice(0, 10))
    }
    const after = haveKeys(save, new Set())
    for (const k of after) if (!before.has(k)) list.push(k)
    before = after
    news.set(s, list)
  }
  return { save, news }
}

const between = (y: Year, from: number, to: number) => [...y.news].filter(([s]) => s >= from && s <= to).flatMap(([, l]) => l)

test("something new at sessions 1, 5, 10, 20, 50 and 100, and most of the hundred bring something", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const y = career(0.6, 130, seed)
    assert.ok(between(y, 1, 2).length >= 1, "the first visits")
    assert.ok(between(y, 2, 6).some((k) => k.startsWith("games:")), "a new patience by the sixth")
    for (const [from, to] of [[7, 11], [15, 22], [40, 55], [90, 110]] as const) assert.ok(between(y, from, to).length >= 2, `seed ${seed}: sessions ${from} to ${to}`)
    const dry = [...y.news.values()].slice(0, 100).filter((l) => l.length === 0).length
    assert.ok(dry <= 38, `seed ${seed}: ${dry} of 100 visits brought nothing new`)
  }
})

test("at the hundredth session there is still something ahead, and by then every patience is open", () => {
  for (const seed of [1, 2, 3]) {
    const { save } = career(0.6, 100, seed)
    for (const v of VARIANTS) assert.ok(has(save, findItem("games", v.id) as never, new Set()), v.id)
    assert.ok(findsFound(save) === 48, `${findsFound(save)} finds`)
    assert.ok(goldFound(career(0.6, 75, seed).save) < 48, "the gold book is full too soon")
    assert.ok(totalWins(save) > 60)
    const left = ITEMS.filter((i) => !has(save, i, new Set())).map(itemKey)
    assert.ok(left.includes("table:meadow") && left.includes("flourish:stars"), `left to earn: ${left}`)
  }
})

test("a child who seldom wins still opens every patience: cards count whether a deal is won or not", () => {
  const { save } = career(0.1, 80, 9)
  for (const v of VARIANTS) assert.ok(has(save, findItem("games", v.id) as never, new Set()), v.id)
})
