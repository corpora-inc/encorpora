// The save: read defensively, merged across devices, and what it opens.

import assert from "node:assert/strict"
import { test } from "node:test"

import { BOOK_SIZE, bookCount, emptySave, jarOpen, mergeSaves, readSave, recordDaily, streakDays, totalStars } from "./save.ts"
import { JARS } from "./sim/jars.ts"

test("an empty save round-trips through JSON unchanged", () => {
  const save = emptySave()
  save.stars = { pantry: 0b101 }
  save.best = { pantry: 4321 }
  save.met = 0b1111
  save.made[3] = 7
  save.dragons = { moon: 2 }
  save.daily = { day: "2027-01-02", best: 900, done: true }
  save.streak = { last: "2027-01-02", days: 3 }
  save.own = ["hat-crown"]
  save.gifts = ["trail:hearts"]
  save.hat = "crown"
  save.nest = { warmth: 50, hatched: 1 }
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(save))), save)
})

test("anything unreadable is dropped, never thrown on", () => {
  for (const junk of [null, 3, "x", [], { stars: "lots", best: { pantry: -5, nowhere: 9 }, met: 2 ** 40, made: [1, "a", null], hat: "<script>", daily: 4, own: [1, "ok-sku", "ok-sku"] }]) {
    const save = readSave(junk)
    assert.equal(typeof save.met, "number")
    assert.deepEqual(Object.keys(save.best), [])
    assert.ok(save.made.every((n) => Number.isInteger(n) && n >= 0))
    assert.equal(save.hat, "none")
    assert.equal(save.daily.day, "")
  }
  assert.deepEqual(readSave({ own: [1, "ok-sku", "ok-sku"] }).own, ["ok-sku"])
})

test("two devices' saves merge to the better of each", () => {
  const a = emptySave()
  const b = emptySave()
  a.stars = { pantry: 0b001 }
  b.stars = { pantry: 0b100, teacup: 0b010 }
  a.best = { pantry: 100 }
  b.best = { pantry: 300 }
  a.met = 0b0011
  b.met = 0b1100
  a.dragons = { pantry: 1 }
  b.dragons = { storm: 2 }
  a.hat = "party"
  b.hat = "crown"
  a.daily = { day: "2027-01-02", best: 50, done: false }
  b.daily = { day: "2027-01-02", best: 20, done: true }
  const m = mergeSaves(a, b)
  assert.deepEqual(m.stars, { pantry: 0b101, teacup: 0b010 })
  assert.deepEqual(m.best, { pantry: 300 })
  assert.equal(m.met, 0b1111)
  assert.deepEqual(m.dragons, { pantry: 1, storm: 2 })
  assert.equal(m.hat, "party", "this device's choices")
  assert.deepEqual(m.daily, { day: "2027-01-02", best: 50, done: true })
  a.nest = { warmth: 30, hatched: 0 }
  b.nest = { warmth: 12, hatched: 1 }
  assert.deepEqual(mergeSaves(a, b).nest, { warmth: 30, hatched: 1 }, "the nest only grows")
})

test("stars open the jars in turn; the first is always open", () => {
  const save = emptySave()
  const first = JARS[0]
  assert.ok(first && jarOpen(save, first.id))
  assert.equal(first.opensAt, 0)
  for (let i = 1; i < JARS.length; i++) assert.ok((JARS[i]?.opensAt ?? 0) > (JARS[i - 1]?.opensAt ?? 0))
  const last = JARS.at(-1)
  assert.ok(last && !jarOpen(save, last.id))
  save.stars = { pantry: 0b111, teacup: 0b111, moon: 0b011 }
  assert.equal(totalStars(save), 8)
  assert.ok(jarOpen(save, last.id))
  // Every jar can be opened by the stars of the jars before it.
  for (let i = 1; i < JARS.length; i++) assert.ok((JARS[i]?.opensAt ?? 0) <= i * 3)
})

test("the Book: every kind met and every dragon hatched", () => {
  const save = emptySave()
  assert.equal(bookCount(save), 0)
  save.met = 2 ** 10 - 1
  save.dragons = { pantry: 1, teacup: 1, moon: 1, storm: 1 }
  assert.equal(bookCount(save), BOOK_SIZE)
  assert.equal(BOOK_SIZE, 14)
})

test("today's goal met grows the streak of days; a missed day starts it again", () => {
  const save = emptySave()
  assert.deepEqual(recordDaily(save, "2027-01-01", 100, false), { firstToday: false })
  assert.equal(streakDays(save, "2027-01-01"), 0)
  assert.deepEqual(recordDaily(save, "2027-01-01", 900, true), { firstToday: true })
  assert.deepEqual(recordDaily(save, "2027-01-01", 50, true), { firstToday: false })
  assert.equal(save.daily.best, 900)
  recordDaily(save, "2027-01-02", 10, true)
  assert.equal(streakDays(save, "2027-01-02"), 2)
  assert.equal(streakDays(save, "2027-01-03"), 2, "still alive the next day")
  assert.equal(streakDays(save, "2027-01-04"), 0, "a day missed")
  recordDaily(save, "2027-01-04", 10, true)
  assert.equal(save.streak.days, 1)
})
