// The save: read defensively, merged field by field, records kept at their best.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS } from "./levels.ts"
import { bitCount, emptySave, ENDLESS_AFTER, endlessOpen, levelOpen, mergeSaves, nextLevelIndex, readSave, recordFinish, totalDrops } from "./save.ts"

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
  assert.deepEqual(save.lv, { 0: { d: 7, b: 0, t: 1 } })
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
  assert.deepEqual(save.lv["2"], { d: 0b111, b: 10, t: 1200 })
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
  assert.deepEqual(m.lv["0"], { d: 0b011, b: 9, t: 800 })
  assert.deepEqual(m.lv["1"], { d: 0b100, b: 1, t: 700 })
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
