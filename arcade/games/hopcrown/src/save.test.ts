import assert from "node:assert/strict"
import { test } from "node:test"

import { type SaveKind, saveFaults } from "../../../parts/save/index.ts"
import { BOTS, type BotId } from "./core/bots.ts"
import type { MatchData } from "./core/match.ts"
import { fullSave } from "./full.ts"
import { dayBefore, emptySave, flowers, joinSaves, leftAt, markEnded, mergeSaves, PARKED, park, readSave, recordDaily, type Resume, resumeKey, SAVE_VERSION, type SaveData, tell, unpark } from "./save.ts"

test("anything unreadable is dropped, never thrown on", () => {
  for (const bad of [null, 1, "x", [], { fl: 3, puz: "a", daily: [], up: null, resume: { mode: "match", kind: "nope", game: {} } }]) assert.deepEqual(readSave(bad), emptySave())
  const s = readSave({ fl: { "classic:dabble": 99, "lava:dabble": 1, "classic:bob": 1 }, puz: [1, 1, 64, -1, 2.5, 7], feats: ["double", "nope"], frogs: "<b>", must: false, ease: { dabble: 2, x: 1 }, wins: -4 })
  assert.deepEqual(s.fl, { "classic:dabble": 7 })
  assert.deepEqual(s.puz, [1, 7])
  assert.deepEqual(s.feats, ["double"])
  assert.equal(s.frogs, "leaf")
  assert.equal(s.must, false)
  assert.deepEqual(s.ease, { dabble: 2 })
  assert.equal(s.wins, 0)
})

test("a full save reads back the same, and is far under what the host keeps", () => {
  const s = emptySave()
  for (const k of ["little", "classic", "dash", "leaps", "topsy", "boulder"]) for (const b of ["dabble", "dozer", "zizz", "nibble", "mossback", "tumble", "duskwing", "moonfin"]) s.fl[`${k}:${b}`] = 7
  s.puz = Array.from({ length: 64 }, (_, i) => i)
  s.resume = { mode: "match", kind: "classic", bot: "moonfin", game: { f: 1, m: Array.from({ length: 200 }, () => [12, 34, 23]), h: 0, t: 0 } }
  const text = JSON.stringify(s)
  assert.deepEqual(readSave(JSON.parse(text)), s)
  assert.ok(text.length < 16_000, `${text.length}`)
  assert.equal(flowers(s), 144)
})

test("two devices' saves keep the better of each", () => {
  const a = emptySave()
  const b = emptySave()
  a.fl["little:dozer"] = 1
  b.fl["little:dozer"] = 6
  a.puz = [1]
  b.puz = [2]
  a.daily = { date: "2027-01-03", streak: 1, days: 4 }
  b.daily = { date: "2027-01-05", streak: 2, days: 3 }
  b.up.best = 9
  a.frogs = "berry"
  const m = mergeSaves(a, b)
  assert.equal(m.fl["little:dozer"], 7)
  assert.deepEqual(m.puz, [1, 2])
  assert.deepEqual(m.daily, { date: "2027-01-05", streak: 2, days: 4 })
  assert.equal(m.up.best, 9)
  assert.equal(m.frogs, "berry")
})

test("days in a row, over a month's end", () => {
  assert.equal(dayBefore("2027-03-01"), "2027-02-28")
  const s = emptySave()
  assert.equal(recordDaily(s, "2027-02-28"), true)
  assert.equal(recordDaily(s, "2027-03-01"), true)
  assert.equal(recordDaily(s, "2027-03-01"), false)
  assert.equal(s.daily.streak, 2)
  recordDaily(s, "2027-03-04")
  assert.deepEqual(s.daily, { date: "2027-03-04", streak: 1, days: 3 })
})

const left = (bot: BotId, moves = 2): Resume => ({ mode: "match", kind: "classic", bot, game: { f: 1, m: Array.from({ length: moves }, () => [21, 17]), h: 0, t: 0 } as unknown as MatchData })
const river = (bend: number): Resume => ({ mode: "up", seed: 5, bend, game: { f: 1, m: [], h: 0, t: 0 } as unknown as MatchData })

test("a game left part way is never lost by starting another", () => {
  const s = emptySave()
  park(s, left("dabble"))
  park(s, river(4))
  park(s, left("dozer"))
  assert.equal(s.resume && resumeKey(s.resume), "classic:dozer")
  assert.deepEqual(s.parked.map(resumeKey), ["up", "classic:dabble"])
  // The next move of one already kept does not double it.
  park(s, left("dozer", 4))
  assert.equal(s.parked.length, 2)
  // Back to the first, then it ends: the one before it is the latest again.
  park(s, left("dabble", 4))
  unpark(s, "classic:dabble")
  assert.equal(s.resume && resumeKey(s.resume), "classic:dozer")
  assert.equal(leftAt(s, "up")?.mode, "up")
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(s))), s)
})

test("a game with no move made does not stand in line, and the line is short", () => {
  const s = emptySave()
  park(s, left("dabble", 0))
  park(s, left("dozer"))
  assert.equal(s.parked.length, 0)
  for (const b of BOTS) park(s, left(b.id))
  assert.equal(s.parked.length, PARKED)
})

test("two devices keep both their unfinished games", () => {
  const a = emptySave()
  const b = emptySave()
  park(a, left("dabble"))
  park(b, left("dozer"))
  park(b, river(3))
  const m = mergeSaves(a, b)
  assert.deepEqual([m.resume, ...m.parked].map((r) => r && resumeKey(r)), ["classic:dabble", "up", "classic:dozer"])
})

test("a save written by the first version still loads, whole", () => {
  const old = JSON.parse('{"v":1,"fl":{"little:dabble":7,"classic:dozer":3},"wins":12,"games":20,"clean":5,"puz":[0,1,2],"daily":{"date":"2026-12-19","streak":2,"days":4},"up":{"best":4,"runs":3},"feats":["double","crown"],"own":["frog-sky"],"gifts":["crowns:daisy"],"buds":1,"seen":1,"frogs":"sky","ponds":"morning","crowns":"daisy","must":true,"look":true,"last":{"kind":"classic","bot":"dozer"},"ease":{"zizz":9},"resume":{"mode":"match","kind":"classic","bot":"dozer","game":{"f":1,"m":[[21,17]],"h":0,"t":0}},"parked":[]}')
  const s = readSave(old)
  assert.equal(s.v, SAVE_VERSION)
  assert.equal(s.since, 0)
  assert.deepEqual(s.ended, [])
  assert.deepEqual([s.trail, s.unshown, s.up.lost], [[], [], 0])
  assert.deepEqual(s.been, ["little", "classic"], "the ponds its flowers were won on")
  const { v: _v, since: _since, ended: _ended, been: _been, trail: _trail, unshown: _unshown, ...rest } = s
  const { v: _w, ...was } = { ...old, up: { ...old.up, lost: 0 } }
  assert.deepEqual(rest, was, "nothing of it is lost")
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(s))), s)
})

test("a game finished here is not brought back by another device's older save, however young its copy; another game is never taken for it", () => {
  const numbered = (r: Resume, i: number): Resume => ({ ...r, game: { ...r.game, i } })
  for (const moves of [2, 6, 20]) {
    const mine = emptySave()
    const theirs = emptySave()
    park(theirs, numbered(river(3), 70))
    park(theirs, numbered(left("dabble", moves), 71))
    markEnded(mine, 71)
    assert.deepEqual([mergeSaves(mine, theirs).resume, ...mergeSaves(mine, theirs).parked].map((x) => x && resumeKey(x)), ["up"], `${moves} moves`)
    // The same place and the same moves, but begun another time.
    const other = emptySave()
    park(other, numbered(left("dabble", moves), 72))
    assert.equal(mergeSaves(mine, other).resume?.mode, "match")
    // And one from before games had numbers.
    const old = emptySave()
    park(old, left("dabble", moves))
    assert.equal(mergeSaves(mine, old).resume?.mode, "match")
  }
})

const KIND: SaveKind<SaveData> = { version: SAVE_VERSION, empty: emptySave, read: readSave, merge: mergeSaves, join: joinSaves } as never

test("every field comes back, whatever another device or a slow load did meanwhile", () => {
  assert.deepEqual(saveFaults(KIND, fullSave()), [])
})

test("what waits to be shown waits once, in order, and the list has an end", () => {
  const s = emptySave()
  tell(s, ["pond:dash", "look:frogs:lemon"])
  tell(s, ["rival:nibble", "pond:dash"])
  assert.deepEqual(s.unshown, ["pond:dash", "look:frogs:lemon", "rival:nibble"])
  tell(s, Array.from({ length: 200 }, (_, i) => `feat:f${i}`))
  assert.ok(s.unshown.length <= 48)
})
