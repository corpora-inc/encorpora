import assert from "node:assert/strict"
import { test } from "node:test"

import { Game } from "./core/game.ts"
import { HILLS } from "./core/hills.ts"
import { SETS, sizeOf } from "./core/pictures.ts"
import { addToBook, bookCount, bookHas, bookTotal, emptySave, friendOpen, hillOpen, mergeSaves, nextHill, readSave, recordDaily, type SaveData, totalDaisies } from "./save.ts"

test("a save read back is the save; anything damaged is dropped, never thrown on", () => {
  const s = emptySave()
  s.day[0] = 3
  s.friends["nibble"] = { w: 2, l: 1, y: 3 }
  addToBook(s, "hats", 35)
  s.resume = { ref: { mode: "hill", index: 3, moon: false, seed: 9 }, game: new Game((HILLS[3] as (typeof HILLS)[number]).setup).toData(), mind: null }
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(s))), s)
  for (const bad of [null, 7, "x", [], { day: "no", moon: [9, -1, "a"], village: {}, book: { folk: "zz", socks: 4 }, friends: [], walk: 3, errands: [1, 2, 3], resume: { ref: { mode: "hill", index: 99 }, game: {} } }]) {
    const r = readSave(bad)
    assert.equal(r.resume, null)
    assert.equal(r.errands.length, 3)
    assert.ok(totalDaisies(r) <= 3)
  }
})

test("two devices: the better of each, both books, the later errands", () => {
  const a = emptySave()
  const b = emptySave()
  a.day[0] = 1
  b.day[0] = 3
  a.day[1] = 2
  addToBook(a, "folk", 1)
  addToBook(b, "folk", 19)
  a.friends["dabble"] = { w: 1, l: 4, y: 1 }
  b.friends["dabble"] = { w: 2, l: 0, y: 4 }
  b.errandsDone = 5
  b.doors = "oak"
  const m = mergeSaves(a, b)
  assert.deepEqual(m.day.slice(0, 2), [3, 2])
  assert.equal(bookCount(m, "folk"), 2)
  assert.deepEqual(m.friends["dabble"], { w: 2, l: 4, y: 5 })
  assert.equal(m.errandsDone, 5)
  assert.equal(m.doors, "painted", "the choices of mine")
})

test("hills open one after another; a world by moonlight after its last hill by day", () => {
  const s = emptySave()
  assert.ok(hillOpen(s, 0, false) && !hillOpen(s, 1, false) && !hillOpen(s, 0, true))
  for (let i = 0; i < 8; i++) s.day[i] = 1
  assert.ok(hillOpen(s, 8, false) && hillOpen(s, 0, true) && !hillOpen(s, 1, true) && !hillOpen(s, 8, true))
  assert.deepEqual(nextHill(s), { index: 8, moon: false })
  s.day.fill(2)
  assert.deepEqual(nextHill(s), { index: 0, moon: true })
  s.moon.fill(3)
  assert.equal(nextHill(s).index, 47)
  assert.ok(friendOpen(s, 0) && !friendOpen(s, 1))
})

test("the picture book holds every picture of every set, each once", () => {
  const s = emptySave()
  for (const set of SETS)
    for (let i = 0; i < sizeOf(set); i++) {
      assert.equal(addToBook(s, set.id, i), true)
      assert.equal(addToBook(s, set.id, i), false)
      assert.ok(bookHas(s, set.id, i))
    }
  assert.equal(SETS.reduce((n, x) => n + bookCount(s, x.id), 0), bookTotal)
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(s))).book, s.book)
})

test("today's streak grows by days in a row, and only once a day", () => {
  const s = emptySave()
  assert.equal(recordDaily(s, "2027-02-28", 2).first, true)
  assert.equal(recordDaily(s, "2027-02-28", 3).first, false)
  assert.equal(recordDaily(s, "2027-03-01", 1).first, true)
  assert.deepEqual(s.daily, { date: "2027-03-01", daisies: 1, streak: 2, days: 2 })
  recordDaily(s, "2027-03-05", 1)
  assert.equal(s.daily.streak, 1)
})

test("a full save stays far under the host's 32 KB", () => {
  const s: SaveData = emptySave()
  s.day.fill(3)
  s.moon.fill(3)
  s.village.fill(99999)
  for (const set of SETS) for (let i = 0; i < sizeOf(set); i++) addToBook(s, set.id, i)
  s.resume = { ref: { mode: "hill", index: 47, moon: true, seed: 1 }, game: new Game((HILLS[47] as (typeof HILLS)[number]).setup).toData(), mind: null }
  assert.ok(JSON.stringify(s).length < 4000)
})
