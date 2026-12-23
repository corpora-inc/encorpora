// Where Play leads: a jar left in the middle, a jar just opened, today's jar
// once a day, then every open jar in turn. The whole of it, over weeks, is in
// tools/career.test.ts.

import assert from "node:assert/strict"
import { test } from "node:test"

import { fullSave } from "./full.ts"
import { emptySave, type Kept, type SaveData } from "./save.ts"
import { dailyFor } from "./sim/daily.ts"
import { JAR_IDS } from "./sim/jars.ts"
import { dailyDue, suggest, visited } from "./tour.ts"

const today = dailyFor(new Date(2027, 0, 5))
const ALL = 2 ** 12 - 1
const played = (save: SaveData, ...jars: (typeof JAR_IDS)[number][]) => {
  for (const jar of jars) {
    visited(save, jar)
    save.turns[jar] = (save.turns[jar] ?? 0) + 1
    save.runs += 1
  }
}

test("a new child begins in the Pantry Jar, and stays while it is the only one", () => {
  const save = emptySave()
  assert.deepEqual(suggest(save, today), { jar: "pantry", daily: null })
  played(save, "pantry")
  assert.deepEqual(suggest(save, today), { jar: "pantry", daily: null })
})

test("a jar that has just opened comes next", () => {
  const save = emptySave()
  played(save, "pantry")
  save.stars = { pantry: 0b11 }
  assert.equal(suggest(save, today).jar, "teacup")
  played(save, "teacup")
  save.stars = { pantry: 0b111, teacup: 0b11 }
  assert.equal(suggest(save, today).jar, "moon")
})

test("a jar left in the middle is where Play goes back to", () => {
  const save = fullSave()
  assert.deepEqual(suggest(save, today), { jar: "moon", daily: null })
})

test("a jar left in the middle comes before anything new, from the first run to the last", () => {
  for (const runs of [0, 3, 10, 23, 24, 200]) {
    const save = fullSave()
    save.runs = runs
    assert.equal(dailyDue(save, today), runs >= 3)
    assert.deepEqual(suggest(save, today), { jar: "moon", daily: null }, `after ${runs} runs`)
  }
})

test("a daily jar left in the middle is carried on too, on another day still as its own", () => {
  const save = emptySave()
  const yesterday = dailyFor(new Date(2027, 0, 4))
  const { game, ...left } = fullSave().kept.moon as Kept
  save.runs = 10
  save.kept.daily = { ...left, turn: 0, day: yesterday.day, game }
  assert.deepEqual(suggest(save, yesterday), { jar: yesterday.jar, daily: yesterday })
  assert.deepEqual(suggest(save, today), { jar: yesterday.jar, daily: yesterday })
  delete save.kept.daily
  played(save, "pantry")
  assert.deepEqual(suggest(save, today), { jar: today.jar, daily: today }, "and today's when nothing waits")
})

test("today's jar once a day, after the first few runs", () => {
  const save = emptySave()
  played(save, "pantry", "pantry", "pantry")
  assert.deepEqual(suggest(save, today), { jar: today.jar, daily: today })
  save.daily = { day: today.day, best: 10, done: false }
  assert.equal(suggest(save, today).daily, null)
})

test("then the open jars in turn; one with every star won waits until the others have theirs", () => {
  const save = emptySave()
  save.daily = { day: today.day, best: 10, done: true }
  save.stars = { pantry: ALL, teacup: ALL, moon: 1 }
  played(save, ...JAR_IDS)
  const seen: string[] = []
  for (let i = 0; i < 8; i++) {
    const { jar } = suggest(save, today)
    seen.push(jar)
    played(save, jar)
  }
  assert.deepEqual(seen, ["moon", "storm", "honey", "globe", "moon", "storm", "honey", "globe"])
  for (const id of JAR_IDS) save.stars[id] = ALL
  assert.equal(suggest(save, today).jar, "pantry", "all won: the one not played for longest")
})

test("two daily jars never come one after the other: a jar of the child's own is between them", () => {
  const save = emptySave()
  save.stars = { pantry: 0b111 }
  played(save, "pantry", "teacup", "pantry")
  const days = Array.from({ length: 6 }, (_, i) => dailyFor(new Date(2027, 0, 5 + i)))
  const went = days.map((day) => {
    const stop = suggest(save, day)
    if (stop.daily) {
      visited(save, "daily")
      save.daily = { day: day.day, best: 1, done: false }
      save.runs += 1
    } else played(save, stop.jar)
    return stop.daily ? "daily" : "own"
  })
  assert.deepEqual(went, ["daily", "own", "daily", "own", "daily", "own"])
})

test("a jar with an old best has been played: it is not taken for one that has just opened", () => {
  const save = emptySave()
  save.stars = { pantry: 0b111 }
  save.oldBest = { teacup: 3100 }
  played(save, "pantry")
  save.daily = { day: today.day, best: 10, done: false }
  save.last["daily"] = 9
  save.last["teacup"] = 5
  save.last["pantry"] = 1
  assert.equal(suggest(save, today).jar, "pantry", "the one not played for longest, not the Teacup as new")
})
