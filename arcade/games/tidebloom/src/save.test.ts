// The save: read defensively, kept at its best, merged across devices.

import assert from "node:assert/strict"
import { test } from "node:test"

import { GLOW, SPECIES } from "./core/creatures.ts"
import { Game } from "./core/game.ts"
import { LEVELS, type LevelRef, levelSetup } from "./core/levels.ts"
import { addFriend, dayBefore, emptySave, endlessOpen, friendsFound, glowsFound, levelOpen, meetGoal, mergeSaves, nextLevelIndex, readSave, recordDaily, recordWin, START_PEARLS, today, totalShells, turnGoals } from "./save.ts"

test("anything unreadable reads as a fresh save, never a throw", () => {
  for (const junk of [null, undefined, 3, "x", [], [1, 2], { lv: 5 }, { lv: { 0: "x" } }, { cove: "no" }, { resume: { mode: "warp" } }]) {
    const save = readSave(junk)
    assert.equal(save.v, 1)
    assert.equal(save.cove.length, SPECIES.length)
  }
  assert.equal(readSave(null).pearls, START_PEARLS)
})

test("a save round-trips through JSON", () => {
  const save = emptySave()
  recordWin(save, 3, 2, 11)
  save.cove[5] = 4
  save.pearls = 17
  save.own.push("pool-frost")
  save.pieces = "candy"
  save.daily = { date: "2027-01-05", shells: 3, streak: 2, days: 6 }
  const game = new Game(levelSetup(LEVELS[4] as LevelRef))
  save.resume = { mode: "level", level: 5, game: game.toData() }
  const back = readSave(JSON.parse(JSON.stringify(save)))
  assert.deepEqual(back, save)
})

test("bad fields are clamped or dropped", () => {
  const save = readSave({
    lv: { 0: { s: 9, m: -4 }, 999: { s: 3, m: 3 }, x: { s: 1, m: 1 } },
    best: -5,
    pearls: 1e12,
    cove: [1, "two", -3],
    own: ["pool-frost", "<script>", 4, "pool-frost"],
    pieces: "../../etc",
    daily: { date: "yesterday", shells: 7, streak: 2, days: 3 },
    resume: { mode: "level", level: 99, game: {} },
  })
  assert.deepEqual(save.lv, { 0: { s: 3, m: 0 } })
  assert.equal(save.best, 0)
  assert.equal(save.pearls, 9999)
  assert.deepEqual(save.cove.slice(0, 3), [1, 0, 0])
  assert.deepEqual(save.own, ["pool-frost"])
  assert.equal(save.pieces, "seaglass")
  assert.deepEqual(save.daily, { date: "", shells: 3, streak: 2, days: 3 })
  assert.equal(save.resume, null, "a level past the last is no resume")
})

test("a win keeps the best shells and the fewest moves", () => {
  const save = emptySave()
  assert.deepEqual(recordWin(save, 0, 2, 10), { newShells: 2, fewer: false })
  assert.deepEqual(recordWin(save, 0, 1, 14), { newShells: 0, fewer: false })
  assert.deepEqual(recordWin(save, 0, 3, 7), { newShells: 1, fewer: true })
  assert.deepEqual(save.lv["0"], { s: 3, m: 7 })
  assert.equal(totalShells(save), 3)
})

test("two devices' saves merge to the better of each", () => {
  const a = emptySave()
  const b = emptySave()
  recordWin(a, 0, 3, 5)
  recordWin(b, 0, 2, 4)
  recordWin(b, 1, 1, 9)
  a.best = 900
  b.best = 1200
  a.cove[0] = 2
  b.cove[1] = 1
  a.own.push("pool-frost")
  b.own.push("splash-fish")
  a.daily = { date: "2027-01-02", shells: 2, streak: 2, days: 4 }
  b.daily = { date: "2027-01-03", shells: 3, streak: 1, days: 3 }
  a.seen = 1
  b.seen = 4
  a.pieces = "candy"
  b.pieces = "gold"
  const m = mergeSaves(a, b)
  assert.deepEqual(m.lv["0"], { s: 3, m: 4 })
  assert.deepEqual(m.lv["1"], { s: 1, m: 9 })
  assert.equal(m.best, 1200)
  assert.deepEqual(m.cove.slice(0, 2), [2, 1])
  assert.deepEqual(m.own.sort(), ["pool-frost", "splash-fish"])
  assert.deepEqual(m.daily, { date: "2027-01-03", shells: 3, streak: 1, days: 4 })
  assert.equal(m.seen, 5)
  assert.equal(m.pieces, "candy", "what this device wears stays")
})

test("levels open in order; endless and today's pool open after the third", () => {
  const save = emptySave()
  assert.equal(levelOpen(save, 0), true)
  assert.equal(levelOpen(save, 1), false)
  assert.equal(nextLevelIndex(save), 0)
  assert.equal(endlessOpen(save), false)
  for (let i = 0; i < 3; i++) recordWin(save, i, 1, 9)
  assert.equal(levelOpen(save, 3), true)
  assert.equal(levelOpen(save, 4), false)
  assert.equal(nextLevelIndex(save), 3)
  assert.equal(endlessOpen(save), true)
  for (let i = 0; i < LEVELS.length; i++) recordWin(save, i, 1, 9)
  assert.equal(nextLevelIndex(save), LEVELS.length - 1)
})

test("today's pool: a streak grows day after day, and a missed day starts it again", () => {
  assert.equal(dayBefore("2027-03-01"), "2027-02-28")
  assert.equal(dayBefore("2028-01-01"), "2027-12-31")
  assert.match(today(), /^\d{4}-\d{2}-\d{2}$/)
  const save = emptySave()
  assert.deepEqual(recordDaily(save, "2027-02-27", 2), { first: true })
  recordDaily(save, "2027-02-28", 1)
  recordDaily(save, "2027-03-01", 3)
  assert.deepEqual(save.daily, { date: "2027-03-01", shells: 3, streak: 3, days: 3 })
  assert.deepEqual(recordDaily(save, "2027-03-01", 1), { first: false })
  assert.equal(save.daily.shells, 3, "a second win the same day keeps the best")
  recordDaily(save, "2027-03-03", 2)
  assert.deepEqual(save.daily, { date: "2027-03-03", shells: 2, streak: 1, days: 4 })
})

test("a shimmering friend counts as its friend and as a shimmer; goals turn when a run ends", () => {
  const save = emptySave()
  addFriend(save, 2)
  addFriend(save, 2 + GLOW)
  assert.equal(save.cove[2], 2)
  assert.equal(save.glow[2], 1)
  assert.equal(friendsFound(save), 1)
  assert.equal(glowsFound(save), 1)
  addFriend(save, 999)
  assert.equal(friendsFound(save), 1)

  const before = save.goals.list.map((g) => ({ ...g }))
  assert.equal(meetGoal(save, 1), true)
  assert.equal(meetGoal(save, 1), false, "a goal pays once")
  assert.equal(save.goals.done, 1)
  assert.equal(turnGoals(save), 1)
  assert.deepEqual(save.goals.list[0], before[0])
  assert.deepEqual(save.goals.list[2], before[2])
  assert.notDeepEqual(save.goals.list[1], before[1])
  assert.deepEqual(save.goals.met, [false, false, false])

  const back = readSave(JSON.parse(JSON.stringify(save)))
  assert.deepEqual(back.glow, save.glow)
  assert.deepEqual(back.goals, save.goals)
  const merged = mergeSaves(emptySave(), save)
  assert.equal(merged.glow[2], 1)
  assert.equal(merged.goals.done, 1)
})
