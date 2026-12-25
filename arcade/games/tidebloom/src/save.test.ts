// The save: read defensively, kept at its best, merged across devices.

import assert from "node:assert/strict"
import { test } from "node:test"

import { GLOW, SPECIES } from "./core/creatures.ts"
import { Game } from "./core/game.ts"
import { LEVELS, type LevelRef, levelSetup } from "./core/levels.ts"
import { TREASURES } from "./core/treasures.ts"
import { addFriend, copySave, dayBefore, emptySave, endlessOpen, friendsFound, GOAL_WAITS, glowsFound, levelOpen, meetGoal, mergeSaves, nextPool, nextUp, readSave, recordDaily, recordWin, START_PEARLS, today, totalShells, TOUR, treasuresOf, turnGoals } from "./save.ts"

test("anything unreadable reads as a fresh save, never a throw", () => {
  for (const junk of [null, undefined, 3, "x", [], [1, 2], { lv: 5 }, { lv: { 0: "x" } }, { cove: "no" }, { resume: { mode: "warp" } }]) {
    const save = readSave(junk)
    assert.equal(save.v, 2)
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
  save.pools.level = { mode: "level", level: 5, game: game.toData() }
  save.pools.daily = { mode: "daily", date: "2027-01-06", seed: 77, par: 12, game: game.toData() }
  save.clam = 2
  save.last = "level"
  save.aside = [{ mode: "level", level: 9, game: game.toData() }]
  const back = readSave(JSON.parse(JSON.stringify(save)))
  assert.deepEqual(back, save)
})

test("a version 1 save loads whole: its one pool in progress moves to its own place", () => {
  const game = new Game(levelSetup(LEVELS[4] as LevelRef)).toData()
  const v1 = { v: 1, lv: { 0: { s: 3, m: 1 }, 31: { s: 2, m: 44 } }, best: 2100, runs: 7, cove: [3, 1], glow: [1], goals: { list: [{ key: "score", need: 1000 }, { key: "multi", need: 2 }, { key: "pearls", need: 1 }], met: [false, true, false], done: 4 }, pearls: 9, daily: { date: "2026-12-20", shells: 2, streak: 3, days: 5 }, own: ["pieces-gold"], gifts: ["pool:lagoon"], chests: 2, seen: 1, pieces: "gold", pool: "lagoon", splash: "bubbles", resume: { mode: "daily", date: "2026-12-21", game } }
  const save = readSave(v1)
  assert.equal(save.v, 2)
  assert.deepEqual(save.lv, v1.lv)
  assert.deepEqual([save.best, save.runs, save.pearls, save.pieces, save.pool], [2100, 7, 9, "gold", "lagoon"])
  assert.deepEqual(save.goals, { ...v1.goals, age: [0, 0, 0], swaps: 0 })
  assert.deepEqual(save.pools, { level: null, endless: null, daily: v1.resume })
  assert.equal(save.last, "daily")
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(save))), save)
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
    resume: { mode: "level", level: 999, game: {} },
  })
  assert.deepEqual(save.lv, { 0: { s: 3, m: 0 } })
  assert.equal(save.best, 0)
  assert.equal(save.pearls, 9999)
  assert.deepEqual(save.cove.slice(0, 3), [1, 0, 0])
  assert.deepEqual(save.own, ["pool-frost"])
  assert.equal(save.pieces, "seaglass")
  assert.deepEqual(save.daily, { date: "", shells: 3, streak: 2, days: 3 })
  assert.equal(save.pools.level, null, "a level past the last is no pool in progress")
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
  assert.equal(nextPool(save), 0)
  assert.equal(endlessOpen(save), false)
  for (let i = 0; i < 3; i++) recordWin(save, i, 1, 9)
  assert.equal(levelOpen(save, 3), true)
  assert.equal(levelOpen(save, 4), false)
  assert.equal(nextPool(save), 3)
  assert.equal(endlessOpen(save), true)
})

test("Play is a tour: the day's pool when it opens, the open sea after the first place, then at every third place; every three pools once all are won", () => {
  const save = emptySave()
  const went: { kind: string; won: number }[] = []
  let day = 1
  for (let n = 0; n < 110; n++) {
    const up = nextUp(save, `2027-01-${String(day).padStart(2, "0")}`)
    const won = Object.keys(save.lv).length
    went.push({ kind: up.kind, won })
    if (up.kind === "level") {
      recordWin(save, up.index, 1, 9)
      save.rounds += 1
      save.since += 1
    } else {
      save.since = 0
      save.sides += 1
      if (up.kind === "daily") recordDaily(save, `2027-01-${String(day++).padStart(2, "0")}`, 1)
    }
  }
  const turns = went.filter((w) => w.kind !== "level")
  assert.deepEqual(turns.slice(0, 5), [{ kind: "daily", won: 3 }, { kind: "endless", won: 8 }, { kind: "daily", won: 32 }, { kind: "endless", won: 56 }, { kind: "daily", won: 80 }])
  const after = went.slice(went.findIndex((w) => w.won === LEVELS.length)).map((w) => w.kind)
  assert.deepEqual(after.slice(0, 9), ["daily", "level", "level", "level", "endless", "level", "level", "level", "daily"])
  // Put off by a visit that began with a level, a turn still comes.
  const late = emptySave()
  for (let i = 0; i < 9; i++) recordWin(late, i, 1, 9)
  assert.deepEqual(nextUp({ ...late, since: 6, sides: 1 }), { kind: "endless" })
  assert.deepEqual(nextUp({ ...late, since: 1, sides: 2 }), { kind: "level", index: 9 }, "and only once")
  assert.deepEqual(nextUp({ ...save, since: TOUR, sides: 2 }, null), { kind: "endless" }, "today's pool not found yet")
})

test("with every pool won, Play goes all round the sea: no pool again until most others have been, then those short of three shells", () => {
  const save = emptySave()
  for (let i = 0; i < LEVELS.length; i++) recordWin(save, i, 1, 9)
  const went = Array.from({ length: 70 }, () => {
    const i = nextPool(save)
    save.rounds += 1
    return i
  })
  for (let i = 1; i < went.length; i++) assert.ok(!went.slice(Math.max(0, i - 20), i).includes(went[i] as number), `${went[i]} came back too soon`)
  assert.ok(new Set(went).size >= 60)
  for (let i = 0; i < LEVELS.length; i++) if (i !== 30 && i !== 50) recordWin(save, i, 3, 9)
  assert.ok([30, 50].includes(nextPool(save)))
  recordWin(save, 30, 3, 9)
  recordWin(save, 50, 3, 9)
  assert.ok(nextPool(save) >= 3, "all of them perfect: still somewhere to go, and not the teaching pools")
})

test("what is new and not shown yet: two devices keep it until either has shown it", () => {
  const base = { ...emptySave(), untold: ["open", "place:1"] }
  const mine = { ...copySave(base), untold: ["place:1", "look:pool:lagoon"] }
  const theirs = { ...copySave(base), untold: ["open", "place:1", "treasure:castle"] }
  assert.deepEqual(new Set(mergeSaves(mine, theirs, base).untold), new Set(["place:1", "look:pool:lagoon", "treasure:castle"]))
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
  assert.deepEqual(recordDaily(save, "2027-03-02", 3), { first: false }, "an older pool finished late takes nothing away")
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

  // A goal that has waited three runs unmet makes way for another kind.
  const waited = save.goals.list[0]
  for (let run = 1; run < GOAL_WAITS; run++) turnGoals(save)
  assert.notDeepEqual(save.goals.list[0], waited)
  assert.equal(new Set(save.goals.list.map((g) => g.key)).size, 3)
  assert.equal(save.goals.done, 1)

  const back = readSave(JSON.parse(JSON.stringify(save)))
  assert.deepEqual(back.glow, save.glow)
  assert.deepEqual(back.goals, save.goals)
  const merged = mergeSaves(emptySave(), save)
  assert.equal(merged.glow[2], 1)
  assert.equal(merged.goals.done, 1)
})

test("two saves meet: every level part way on either waits, and one finished here stays finished", () => {
  const at = (level: number) => ({ mode: "level" as const, level, game: { n: level } as never })
  const levels = (s: ReturnType<typeof emptySave>) => [s.pools.level, ...s.aside].flatMap((r) => (r?.mode === "level" ? [r.level] : [])).sort()
  const base = emptySave()
  base.pools.level = at(3)
  base.aside = [at(4)]
  const theirs = copySave(base)
  theirs.pools.level = at(5)
  theirs.aside = [at(3), at(4)]
  const mine = copySave(base)
  mine.pools.level = at(6)
  mine.aside = [at(4)]
  assert.deepEqual(levels(mergeSaves(mine, theirs, base)), [4, 5, 6], "3 was finished here")
  assert.deepEqual(levels(mergeSaves(emptySave(), theirs, emptySave())), [3, 4, 5])
})

test("treasures on two devices: the same one given twice is one, none is taken back, and one that both bring is told", () => {
  const base = emptySave()
  const [a, b] = [copySave(base), copySave(base)]
  a.washed = b.washed = 1
  assert.deepEqual(treasuresOf(mergeSaves(a, b, base)).map((t) => t.key), ["castle"])
  // Ten friends bring the castle; there the tide gave the mirror after it; here a friend is put back.
  const ten = copySave(base)
  ten.cove[0] = TREASURES[0]?.at ?? 0
  const [here, there] = [copySave(ten), copySave(ten)]
  there.washed = 1
  here.cove[0] = (here.cove[0] as number) - 1
  assert.equal(treasuresOf(mergeSaves(here, there, ten)).length, 2)
  // Friends on one, the tide on the other: two in all, and the second is still news.
  const both = mergeSaves(ten, a, base)
  assert.equal(treasuresOf(both).length, 2)
  assert.deepEqual(both.untold, [`treasure:${TREASURES[1]?.key}`])
})
