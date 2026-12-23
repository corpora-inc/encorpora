// Where Play leads: a jar left in the middle, a jar just opened, today's jar
// once a day, then every open jar in turn. The whole of it, over weeks, is in
// tools/career.test.ts.

import assert from "node:assert/strict"
import { test } from "node:test"

import { fullSave } from "./full.ts"
import { emptySave, type SaveData } from "./save.ts"
import { dailyFor } from "./sim/daily.ts"
import { JAR_IDS } from "./sim/jars.ts"
import { suggest, visited } from "./tour.ts"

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
  assert.deepEqual(suggest(save, today), { jar: "pantry", daily: false })
  played(save, "pantry")
  assert.deepEqual(suggest(save, today), { jar: "pantry", daily: false })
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
  assert.deepEqual(suggest(save, today), { jar: "moon", daily: false })
})

test("in the first weeks today's jar comes before one left in the middle: its twist is still new", () => {
  const save = fullSave()
  save.runs = 10
  assert.deepEqual(suggest(save, today), { jar: today.jar, daily: true })
  save.daily = { day: today.day, best: 1, done: false }
  assert.deepEqual(suggest(save, today), { jar: "moon", daily: false })
})

test("today's jar once a day, after the first few runs", () => {
  const save = emptySave()
  played(save, "pantry", "pantry", "pantry")
  assert.deepEqual(suggest(save, today), { jar: today.jar, daily: true })
  save.daily = { day: today.day, best: 10, done: false }
  assert.equal(suggest(save, today).daily, false)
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
