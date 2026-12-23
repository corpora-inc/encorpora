// The save: read defensively, merged field by field, records kept at their best.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS } from "./levels.ts"
import { has, ITEMS, knowOld, fresh } from "./wardrobe.ts"
import { bitCount, emptySave, ENDLESS_AFTER, endlessOpen, keepDrop, levelOpen, mergeSaves, nextLevelIndex, nextPlay, readSave, recordFinish, RENAMED, type SaveData, totalDrops, totalGold } from "./save.ts"

test("anything unreadable reads as a fresh save, never a throw", () => {
  for (const junk of [null, undefined, 3, "x", [], { lv: 5 }, { lv: { 99: { d: 1 } } }]) {
    assert.deepEqual(readSave(junk), emptySave())
  }
})

test("a save round-trips through JSON", () => {
  const save = emptySave()
  recordFinish(save, 0, 0b101, 12, 900)
  save.berries = 40
  save.best = 321
  save.gifts.push("glow:rose")
  save.fur = "mint"
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(save))), save)
})

test("bad fields are clamped or dropped", () => {
  const save = readSave({ lv: { 0: { d: 255, b: -3, t: 1.5 }, x: { d: 1 } }, berries: -10, best: Number.NaN, fur: "<script>", own: ["fur-mint", 4, "fur-mint"], seen: 3 })
  assert.deepEqual(save.lv, { 0: { d: 7, b: 0, t: 1, g: 0 } })
  assert.equal(save.berries, 0)
  assert.equal(save.best, 0)
  assert.equal(save.fur, "cream")
  assert.deepEqual(save.own, ["fur-mint"])
  assert.equal(save.seen, 3)
})

test("a finish keeps the best of each record", () => {
  const save = emptySave()
  const first = recordFinish(save, 2, 0b001, 10, 1200)
  assert.equal(first.newDrops, 1)
  assert.equal(first.bestTime, false)
  const second = recordFinish(save, 2, 0b110, 4, 1500)
  assert.equal(second.newDrops, 2)
  assert.deepEqual(save.lv["2"], { d: 0b111, b: 10, t: 1200, g: 0 })
  const third = recordFinish(save, 2, 0, 0, 1000)
  assert.equal(third.bestTime, true)
  assert.equal(save.lv["2"]?.t, 1000)
})

test("two devices' saves merge to the better of each", () => {
  const a = emptySave()
  const b = emptySave()
  recordFinish(a, 0, 0b001, 5, 1000)
  recordFinish(b, 0, 0b010, 9, 800)
  recordFinish(b, 1, 0b100, 1, 700)
  a.best = 50
  b.best = 70
  a.own = ["fur-mint"]
  b.own = ["hat-acorn"]
  a.hat = "acorn"
  b.seen = 2
  const m = mergeSaves(a, b)
  assert.deepEqual(m.lv["0"], { d: 0b011, b: 9, t: 800, g: 0 })
  assert.deepEqual(m.lv["1"], { d: 0b100, b: 1, t: 700, g: 0 })
  assert.equal(m.best, 70)
  assert.deepEqual(m.own.sort(), ["fur-mint", "hat-acorn"])
  assert.equal(m.hat, "acorn", "the choices are mine")
  assert.equal(m.seen, 2)
})

test("levels open in order; endless opens after the first few", () => {
  const save = emptySave()
  assert.ok(levelOpen(save, 0))
  assert.ok(!levelOpen(save, 1))
  assert.equal(nextLevelIndex(save), 0)
  assert.ok(!endlessOpen(save))
  for (let i = 0; i < ENDLESS_AFTER; i++) recordFinish(save, i, 0, 0, 600)
  assert.ok(levelOpen(save, ENDLESS_AFTER))
  assert.equal(nextLevelIndex(save), ENDLESS_AFTER)
  assert.ok(endlessOpen(save))
  for (let i = 0; i < LEVELS.length; i++) recordFinish(save, i, 0b111, 0, 600)
  assert.equal(nextLevelIndex(save), LEVELS.length - 1)
  assert.equal(totalDrops(save), LEVELS.length * 3)
  assert.equal(bitCount(0b1011), 3)
})

test("a version 1 save loads: all it had is there, and none of it is called new", () => {
  const old = { v: 1, lv: { 0: { d: 7, b: 40, t: 5000 }, 1: { d: 3, b: 20, t: 6000 } }, berries: 480, best: 640, runs: 9, own: ["fur-night"], gifts: ["glow:aqua"], fur: "mint", hat: "beanie", glow: "aqua", chests: 1, seen: 3 }
  const save = readSave(old)
  assert.equal(totalDrops(save), 5)
  assert.equal(save.berries, 480)
  assert.equal(save.best, 640)
  assert.equal(save.fur, "mint")
  assert.equal(save.hat, "beanie")
  assert.deepEqual(save.at, {})
  assert.equal(save.trail, "dust")
  assert.equal(nextLevelIndex(save), 2)
  const owned = new Set(save.own)
  for (const key of ["fur:mint", "hat:beanie", "glow:aqua", "fur:night", "fur:berry"]) assert.ok(has(save, ITEMS.find((i) => `${i.shelf}:${i.id}` === key) as (typeof ITEMS)[number], owned), key)
  knowOld(save, owned)
  assert.deepEqual(fresh(save, owned), [])
})

test("a drop is kept the moment it is taken; a place is kept, and a nonsense one dropped", () => {
  const save = emptySave()
  assert.equal(keepDrop(save, 3, 1), true)
  assert.equal(keepDrop(save, 3, 1), false)
  assert.equal(totalDrops(save), 1)
  assert.equal(nextLevelIndex(save), 0, "a drop is not a finish")
  save.at = { 0: { level: 0, perch: 2, drops: 1, berries: 30, ticks: 900, falls: 0, stuck: 4, helped: [40.5, -61] } }
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(save))), save)
  assert.deepEqual(readSave({ at: { level: 0, perch: 40 } }).at, {})
  assert.equal(readSave({ at: { level: 0, perch: 1 } }).at["0"]?.perch, 1, "the one place of an earlier save")
  assert.deepEqual(readSave({ at: { 400: { level: 400, perch: 0 } } }).at, {})
})

test("a level flown without a fall lights its golden lantern, and it stays lit", () => {
  const save = emptySave()
  assert.equal(recordFinish(save, 0, 0, 0, 900, 2).gold, false)
  assert.equal(recordFinish(save, 0, 0, 0, 900, 0).gold, true)
  assert.equal(recordFinish(save, 0, 0, 0, 900, 5).gold, false)
  assert.equal(totalGold(save), 1)
})

/** Follow the tour as a tap on Play or Next does. */
function follow(save: SaveData, day: string, turns: number): string[] {
  const out: string[] = []
  for (let i = 0; i < turns; i++) {
    const next = nextPlay(save, day)
    save.tour += 1
    if (next.play === "level") {
      out.push(String(next.index + 1))
      recordFinish(save, next.index, 0b111, 0, 600, 0)
    } else {
      out.push(next.play)
      if (next.play === "night") save.night = { day, d: 0, done: true }
    }
  }
  return out
}

test("Play goes through the levels, and off to the garden and Endless between them", () => {
  const save = emptySave()
  assert.deepEqual(follow(save, "2030-01-01", 12), ["1", "2", "3", "endless", "4", "5", "6", "night", "7", "8", "9", "endless"])
  assert.deepEqual(follow(save, "2030-01-02", 4), ["10", "11", "12", "night"])
})

test("when every level is done Play goes on: the garden, what is still to find, Endless, and never one place for ever", () => {
  const save = emptySave()
  for (let i = 0; i < LEVELS.length; i++) recordFinish(save, i, i === 6 || i === 20 || i === 30 ? 0b001 : 0b111, 0, 600, 0)
  const seen = new Set<string>()
  // A visit is one or two turns: the tour goes on from where it was, not from its start.
  for (let day = 1; day <= 6; day++) {
    const back = readSave(JSON.parse(JSON.stringify(save)))
    for (let i = 0; i < 2; i++) {
      const next = nextPlay(back, `2030-01-0${day}`)
      back.tour += 1
      if (next.play === "night") back.night = { day: `2030-01-0${day}`, d: 0, done: true }
      seen.add(next.play === "level" ? String(next.index + 1) : next.play)
    }
    Object.assign(save, back)
  }
  assert.ok(seen.has("night") && (seen.has("endless") || seen.size >= 3), [...seen].join())
  const long = follow(save, "2030-02-01", 9)
  assert.equal(long[0], "night")
  assert.equal(long.filter((x) => x === "endless").length, 4)
  assert.ok(new Set(long).size >= 5, long.join())
})

test("a friend with a new name is still there for a child who had the old one", () => {
  const old = { rosy: 32, hum: 34, reed: 39, ash: 41, sunny: 47, fuzz: 50, glint: 57, velvet: 66, jet: 70, clover: 84, star: 95 }
  assert.deepEqual(Object.keys(RENAMED).sort(), Object.keys(old).sort())
  for (const [friend, nights] of Object.entries(old)) {
    const save = readSave({ ...emptySave(), nights, friend })
    const item = ITEMS.find((i) => i.shelf === "friend" && i.id === save.friend)
    assert.ok(item, `${friend} is now ${save.friend}`)
    assert.ok(has(save, item, new Set()), `${save.friend} at ${nights} nights`)
  }
})
