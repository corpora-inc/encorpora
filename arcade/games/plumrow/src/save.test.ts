import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { ANIMALS } from "./core/animals.ts"
import { Match } from "./game/match.ts"
import { PACK } from "./core/puzzles.ts"
import { basketOpen, blossoms, dayBefore, emptySave, markSolved, mergeSaves, met, nextAnimal, nextPuzzle, readSave, recordDaily, type SaveData, takeUp, twistOpen } from "./save.ts"
import { findItem, GIFT_ORDER, ITEMS, SKUS } from "./wardrobe.ts"

test("a save goes out and comes back the same, and is small", () => {
  const s = emptySave()
  s.animals.mumble = { b: 5, w: 9, l: 3, s: 1, r: 2 }
  s.resume = { mode: "run", who: "thumpkin", twist: "mix", seed: 12, side: 1, moves: [3, 2, 3], helped: false, revived: true, boards: 2 }
  const text = JSON.stringify(s)
  assert.deepEqual(readSave(JSON.parse(text)), s)
  assert.ok(text.length < 4000)
})

test("nonsense never throws and never gets in", () => {
  for (const bad of [null, 7, "x", [], {}, { animals: 3, jars: "x", solved: 9, daily: null, run: [], resume: { mode: "game" } }, { animals: { nodkin: { b: 99, w: -4, l: Number.NaN } } }]) {
    const s = readSave(bad)
    assert.equal(s.v, 1)
    assert.equal(s.solved.length, PACK.length)
    assert.ok(s.animals.nodkin.b <= 7 && s.animals.nodkin.w >= 0)
  }
  // A game that breaks the rules, or is over, does not come back.
  const over = { ...emptySave(), resume: { mode: "game", who: "nodkin", twist: "classic", seed: 1, side: 0, moves: [0, 1, 0, 1, 0, 1, 0], helped: false, revived: false } }
  assert.equal(readSave(over).resume, null)
  assert.equal(readSave({ ...over, resume: { ...over.resume, moves: [99] } }).resume, null)
  assert.equal(readSave({ ...over, resume: { ...over.resume, who: "wolf" } }).resume, null)
})

test("merging takes the better of each and loses nothing", () => {
  const a = emptySave()
  const b = emptySave()
  a.animals.nodkin = { b: 1, w: 4, l: 0, s: 0, r: 0 }
  b.animals.nodkin = { b: 6, w: 2, l: 5, s: 0, r: 3 }
  a.twists.cones = 1
  b.twists.cones = 6
  b.run = { at: 4, seed: 5, best: 9, runs: 2 }
  a.fruit = "apple"
  const m = mergeSaves(a, b)
  assert.deepEqual(m.animals.nodkin, { b: 7, w: 4, l: 5, s: 0, r: 3 }, "losses in a row are those of the device that played more")
  assert.equal(m.twists.cones, 7)
  assert.equal(m.run.best, 9)
  assert.equal(m.fruit, "apple")
  assert.equal(blossoms(m), 3)
})

test("the path opens one animal at a time, twists with animals beaten, baskets with puzzles", () => {
  const s = emptySave()
  assert.equal(nextAnimal(s), "nodkin")
  assert.equal(met(s, 1), false)
  s.animals.nodkin.b = 1
  assert.equal(met(s, 1), true)
  assert.equal(nextAnimal(s), "pipwick")
  assert.equal(twistOpen(s, "classic"), true)
  assert.equal(twistOpen(s, "cones"), false)
  for (const a of ANIMALS) s.animals[a.id].b = 7
  assert.equal(nextAnimal(s), "hoolow")
  assert.equal(twistOpen(s, "mix"), true)
  assert.equal(basketOpen(s, 1), false)
  for (let i = 0; i < 12; i++) assert.equal(markSolved(s, i), true)
  assert.equal(basketOpen(s, 1), true)
  assert.equal(nextPuzzle(s), 12)
  assert.equal(markSolved(s, 3), false)
  s.solved = "1".repeat(PACK.length)
  assert.equal(nextPuzzle(s), PACK.length)
})

test("days in a row count, across a month", () => {
  const s = emptySave()
  assert.equal(dayBefore("2027-03-01"), "2027-02-28")
  recordDaily(s, "2027-02-28")
  recordDaily(s, "2027-03-01")
  recordDaily(s, "2027-03-01")
  assert.deepEqual(s.daily, { date: "2027-03-01", streak: 2, days: 2 })
  recordDaily(s, "2027-03-05")
  assert.equal(s.daily.streak, 1)
})

test("game.json sells exactly what the wardrobe has, and gifts are real", () => {
  const manifest = JSON.parse(readFileSync(new URL("../game.json", import.meta.url), "utf8")) as { skus: Record<string, unknown> }
  assert.deepEqual(Object.keys(manifest.skus).sort(), [...SKUS].sort())
  for (const key of GIFT_ORDER) {
    const [shelf, id] = key.split(":") as ["fruit", string]
    assert.ok(findItem(shelf, id)?.earn, key)
  }
  assert.equal(new Set(ITEMS.map((i) => i.name)).size, ITEMS.length)
})

test("a game finished here is not brought back by another device's older save, nor a run that ended", () => {
  const older = emptySave()
  older.games = 5
  older.resume = { mode: "game", who: "nodkin", twist: "classic", seed: 1, side: 0, moves: [3], helped: false, revived: false }
  older.run = { at: 6, seed: 9, best: 6, runs: 2 }
  const mine = readSave(JSON.parse(JSON.stringify(older)))
  mine.games = 6
  mine.resume = null
  mine.run = { at: 0, seed: 0, best: 6, runs: 3 }
  const m = mergeSaves(mine, older)
  assert.equal(m.resume, null)
  assert.deepEqual(m.run, { at: 0, seed: 0, best: 6, runs: 3 })
  assert.equal(mergeSaves(emptySave(), older).resume?.who, "nodkin", "one in progress elsewhere still comes")
})

test("a game of Five in a row kept from before its trellis had five rows is played out on seven", () => {
  const moves = [4, 4, 4, 4, 4, 4, 4]
  const old = readSave({ resume: { mode: "game", who: "nodkin", twist: "wide", seed: 3, side: 0, moves, helped: false, revived: false } }).resume
  assert.equal(old?.boards, 1)
  const m = new Match(old as NonNullable<typeof old>)
  assert.deepEqual([m.pos.h, m.pos.moves.length], [7, 7])
  assert.equal(readSave(JSON.parse(JSON.stringify({ resume: m.resume() }))).resume?.boards, 1, "and still is, kept again")
  const now = new Match({ mode: "game", who: "nodkin", twist: "wide", seed: 3, side: 0, moves: [4] })
  assert.equal(now.pos.h, 5)
  assert.equal(readSave(JSON.parse(JSON.stringify({ resume: now.resume() }))).resume?.boards, 2)
})

test("everything a child has comes through a load, field by field", () => {
  const kept = emptySave()
  for (const [i, a] of ANIMALS.entries()) kept.animals[a.id] = { b: 1 + (i % 7), w: 3 + i, l: 2, s: 1, r: 1 + i }
  for (const id of ["cones", "pull", "wild", "wide", "mix"] as const) {
    kept.twists[id] = 7
    kept.alone[id] = 3
  }
  kept.jars = kept.jars.map((_, i) => i + 1)
  kept.solved = `101${kept.solved.slice(3)}`
  Object.assign(kept, {
    more: 4, daily: { date: "2026-12-20", streak: 3, days: 8 }, run: { at: 0, seed: 9, best: 5, runs: 2, lost: true }, lanterns: 2, games: 60, own: ["fruit-apple"], gifts: ["trellis:white"],
    baskets: 3, since: 2, form: "wllspq", left: { n: 3, puzzles: [4, 9], day: "2026-12-19" }, early: 2, visits: 7, quiet: 2, seen: 1, ladybirds: false, start: "them", fruit: "apple", trellis: "white", orchard: "frost",
    resume: { mode: "game", who: "mumble", twist: "wide", seed: 3, side: 1, moves: [4], helped: true, revived: true, taken: true, ease: 4, hints: { used: 2, since: 1 }, bare: true, boards: 2 },
    held: { mode: "run", who: "nodkin", twist: "classic", seed: 9, side: 0, moves: [3, 3], helped: false, revived: false },
  } satisfies Partial<SaveData>)
  const fresh = emptySave()
  for (const key of Object.keys(kept) as (keyof SaveData)[]) if (key !== "v") assert.notDeepEqual(kept[key], fresh[key], `the test sets ${key}`)
  const read = readSave(JSON.parse(JSON.stringify(kept)))
  assert.deepEqual(read, kept)
  assert.deepEqual(takeUp(emptySave(), read), kept)
})

test("a look given on one device ends the run of quiet visits on both", () => {
  const [here, there] = [emptySave(), emptySave()]
  here.visits = there.visits = 21
  here.quiet = 3
  there.gifts = ["trellis:white"]
  for (const m of [mergeSaves(here, there), mergeSaves(there, here)]) assert.deepEqual([m.quiet, m.gifts], [0, ["trellis:white"]])
  here.visits = 22
  assert.equal(mergeSaves(there, here).quiet, 3, "the later visit knows best")
})
