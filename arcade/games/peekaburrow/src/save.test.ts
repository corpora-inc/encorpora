import assert from "node:assert/strict"
import { test } from "node:test"

import { saveFaults } from "../../../parts/save/index.ts"
import { twoVisits } from "../../../parts/seam/fake.ts"
import { fullSave } from "./full.ts"
import { Seam } from "./game/seam.ts"
import { Game } from "./core/game.ts"
import { HILLS } from "./core/hills.ts"
import { SETS, sizeOf } from "./core/pictures.ts"
import { addToBook, bookCount, bookHas, bookTotal, emptySave, SAVE, friendOpen, hillOpen, KEPT, keepGame, keptGame, mergeSaves, findsItLong, nextHill, nextPlay, totalGold, readSave, recordDaily, type SaveData, totalDaisies } from "./save.ts"

test("a save read back is the save; anything damaged is dropped, never thrown on", () => {
  const s = emptySave()
  s.day[0] = 3
  s.friends["nibble"] = { w: 2, l: 1, y: 3, run: 0 }
  addToBook(s, "hats", 35)
  s.garden[26] = 1
  s.kept = [
    { ref: { mode: "hill", index: 3, moon: false, seed: 9 }, game: new Game((HILLS[3] as (typeof HILLS)[number]).setup).toData(), mind: null },
    { ref: { mode: "walk", seed: 4, stage: 2, pairs: 8, lanterns: 2, was: 5 }, game: new Game((HILLS[3] as (typeof HILLS)[number]).setup).toData(), mind: null },
  ]
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(s))), s)
  for (const bad of [null, 7, "x", [], { day: "no", moon: [9, -1, "a"], village: {}, book: { folk: "zz", socks: 4 }, friends: [], walk: 3, errands: [1, 2, 3], garden: [1, 1, 99, "x"], kept: [3, { ref: { mode: "hill", index: 99 }, game: {} }] }]) {
    const r = readSave(bad)
    assert.deepEqual(r.kept, [])
    assert.ok(r.garden.filter((n) => n === 1).length <= 1, "one of each thing")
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
  a.friends["dabble"] = { w: 1, l: 4, y: 1, run: 0 }
  b.friends["dabble"] = { w: 2, l: 0, y: 4, run: 0 }
  b.errandsDone = 5
  b.doors = "oak"
  const m = mergeSaves(a, b)
  assert.deepEqual(m.day.slice(0, 2), [3, 2])
  assert.equal(bookCount(m, "folk"), 2)
  assert.deepEqual(m.friends["dabble"], { w: 2, l: 4, y: 5, run: 0 })
  assert.equal(m.errandsDone, 5)
  assert.equal(m.doors, "painted", "the choices of mine")
})

test("hills open one after another; a world by moonlight after its last hill by day", () => {
  const s = emptySave()
  assert.ok(hillOpen(s, 0, false) && !hillOpen(s, 1, false) && !hillOpen(s, 0, true))
  for (let i = 0; i < 8; i++) s.day[i] = 1
  assert.ok(hillOpen(s, 8, false) && hillOpen(s, 0, true) && !hillOpen(s, 1, true) && !hillOpen(s, 8, true))
  assert.deepEqual(nextHill(s), { index: 8, moon: false })
  s.day.fill(2, 0, 48)
  assert.deepEqual(nextHill(s), { index: 0, moon: true })
  assert.ok(!hillOpen(s, 48, false), "the far worlds are past the last moonlit hill")
  s.moon.fill(3, 0, 48)
  assert.ok(hillOpen(s, 48, false))
  assert.deepEqual(nextHill(s), { index: 48, moon: false })
  s.day.fill(2)
  assert.deepEqual(nextHill(s), { index: 48, moon: true })
  s.moon.fill(3)
  assert.deepEqual(nextHill(s), { index: 0, moon: false }, "then a hill by day short of a daisy")
  s.day.fill(3)
  s.gold.fill(1, 0, 70)
  assert.deepEqual(nextHill(s), { index: 6, moon: true }, "then one without its golden daisy")
  s.gold.fill(1)
  assert.equal(nextHill(s).index, HILLS.length - 1)
  assert.ok(friendOpen(s, 0) && !friendOpen(s, 1))
})

test("games left in progress: one of each, the newest first; two devices keep both", () => {
  const s = emptySave()
  const game = new Game((HILLS[3] as (typeof HILLS)[number]).setup).toData()
  const at = (index: number, seed = 1) => ({ ref: { mode: "hill", index, moon: false, seed } as const, game, mind: null })
  keepGame(s, at(3))
  keepGame(s, at(5))
  keepGame(s, at(3, 8))
  assert.deepEqual(s.kept.map((k) => k.ref), [at(3, 8).ref, at(5).ref])
  assert.equal(keptGame(s, at(5, 99).ref)?.ref, s.kept[1]?.ref)
  const other = emptySave()
  keepGame(other, { ref: { mode: "walk", seed: 1, stage: 0, pairs: 0, lanterns: 5, was: 0 }, game, mind: null })
  keepGame(other, at(5, 2))
  assert.deepEqual(mergeSaves(s, other).kept.map((k) => ("index" in k.ref ? `${k.ref.index} ${k.ref.seed}` : k.ref.mode)), ["3 8", "5 1", "walk"])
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
  for (let i = 40; i < 48; i++) keepGame(s, { ref: { mode: "hill", index: i, moon: true, seed: 1 }, game: new Game((HILLS[i] as (typeof HILLS)[number]).setup).toData(), mind: null })
  assert.equal(s.kept.length, KEPT)
  assert.ok(JSON.stringify(s).length < 8000, String(JSON.stringify(s).length))
})

test("a walk kept without its doors is dropped, and never breaks the title", () => {
  const ref = { mode: "walk", seed: 1, stage: 0, pairs: 3, lanterns: 5, was: 0 }
  assert.deepEqual(readSave({ kept: [{ ref, game: {}, mind: null }] }).kept, [])
  assert.deepEqual(readSave({ kept: [{ ref, game: { at: [1, 1, 1] }, mind: null }] }).kept, [])
})

test("a save from before golden daisies loads whole, with none", () => {
  const old = JSON.parse(JSON.stringify(emptySave()))
  for (const k of ["gold", "plays"]) delete old[k]
  old.day[4] = 2
  old.friends = { dabble: { w: 3, l: 2, y: 1 } }
  const s = readSave(old)
  assert.equal(s.day[4], 2)
  assert.deepEqual(s.friends["dabble"], { w: 3, l: 2, y: 1, run: 0 })
  assert.equal(totalGold(s), 0)
  assert.equal(s.plays, 0)
})

test("Play leads on: mostly hills, and friends, today's hill and the walk among them", () => {
  const s = emptySave()
  for (s.plays = 0; s.plays < 8; s.plays++) assert.equal(nextPlay(s).mode, "hill", "nothing else is open yet")
  s.day.fill(1, 0, 8)
  const modes = () => Array.from({ length: 8 }, (_, plays) => nextPlay({ ...s, plays }, "2027-01-01").mode)
  assert.deepEqual(modes(), ["hill", "friend", "hill", "daily", "hill", "friend", "hill", "daily"])
  recordDaily(s, "2027-01-01", 3)
  assert.deepEqual(modes(), ["hill", "friend", "hill", "hill", "hill", "friend", "hill", "walk"])
  s.friends["dabble"] = { w: 1, l: 0, y: 1, run: 0 }
  s.plays = 1
  assert.deepEqual(nextPlay(s), { mode: "friend", who: "velvet", yard: "small" }, "the friend just met")
})

test("three hills in a row with one daisy, or one of them with two, and the next is dealt gently; it comes back as it was dealt", () => {
  const s = emptySave()
  s.day.fill(1, 0, 40)
  s.day[37] = 2
  assert.ok(findsItLong(s, 30, false) && findsItLong(s, 39, false) && !findsItLong(s, 2, false) && !findsItLong(s, 30, true))
  s.day[38] = 2
  assert.ok(!findsItLong(s, 39, false), "two hills with two: as ever")
  s.day.fill(1, 0, 40)
  s.day[37] = 3
  assert.ok(!findsItLong(s, 39, false), "one with three: as ever")
  s.day[37] = 0
  assert.ok(!findsItLong(s, 39, false), "and never by a hill not played")
  const ref = { mode: "hill", index: 46, moon: false, seed: 3, gentle: true } as const
  keepGame(s, { ref, game: new Game((HILLS[3] as (typeof HILLS)[number]).setup).toData(), mind: null })
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(s))).kept[0]?.ref, ref)
})

test("the full save has every field away from a new child's, and comes back from the host as it went", () => {
  const full = JSON.parse(JSON.stringify(fullSave())) as Record<string, unknown>
  const fresh = JSON.parse(JSON.stringify(emptySave())) as Record<string, unknown>
  for (const [field, was] of Object.entries(fresh)) if (field !== "v") assert.notDeepEqual(full[field], was, `${field} is as a new child has it`)
  assert.deepEqual(JSON.parse(JSON.stringify(readSave(full))), full)
})

test("nothing of a full save is lost: read, merged with a new child's, or through two visits, one of them gone wrong", async () => {
  assert.deepEqual(saveFaults(SAVE, fullSave()), [])
  assert.deepEqual(JSON.parse(JSON.stringify(await twoVisits(fullSave(), (arcade) => new Seam(arcade, { wait: () => Promise.resolve() })))), JSON.parse(JSON.stringify(fullSave())))
})
