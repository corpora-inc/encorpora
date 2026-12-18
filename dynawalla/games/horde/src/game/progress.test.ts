import assert from "node:assert/strict"
import { test } from "node:test"

import {
  BONUS_WEAPONS,
  chooseStart,
  freshProgress,
  mergeProgress,
  nextUnlock,
  readProgress,
  recordRun,
  unlocked,
} from "./progress.ts"

const run = (slain: number, seconds = 60, level = 4) => ({ slain, seconds, level })

test("a first run is counted, and is not called a new best", () => {
  const news = recordRun(freshProgress(), run(40))
  assert.equal(news.progress.runs, 1)
  assert.equal(news.progress.slain, 40)
  assert.equal(news.progress.best.slain, 40)
  assert.equal(news.newBest, false)
  assert.deepEqual(news.earned, [])
})

test("a later run that slays more is a new best; one that slays less keeps the old", () => {
  const first = recordRun(freshProgress(), run(40)).progress
  assert.equal(recordRun(first, run(41)).newBest, true)
  const worse = recordRun(first, run(10, 300, 9))
  assert.equal(worse.newBest, false)
  assert.equal(worse.progress.best.slain, 40)
  // Each figure of the best is the best of its own.
  assert.equal(worse.progress.best.seconds, 300)
  assert.equal(worse.progress.best.level, 9)
})

test("the lifetime total earns the bonus weapons, and the newest is the next dive's", () => {
  const first = BONUS_WEAPONS[0]
  const news = recordRun(freshProgress(), run(first.slain))
  assert.deepEqual(news.earned, [first.name])
  assert.equal(news.progress.start, first.key)
  assert.deepEqual(unlocked(news.progress), [first.key])
})

test("a huge run can earn several at once; the newest leads", () => {
  const news = recordRun(freshProgress(), run(BONUS_WEAPONS[2].slain))
  assert.deepEqual(news.earned, BONUS_WEAPONS.slice(0, 3).map((w) => w.name))
  assert.equal(news.progress.start, BONUS_WEAPONS[2].key)
})

test("the next unlock says how many more it needs, and nothing once all are earned", () => {
  const p = recordRun(freshProgress(), run(100)).progress
  assert.deepEqual(nextUnlock(p), { name: BONUS_WEAPONS[0].name, more: BONUS_WEAPONS[0].slain - 100 })
  const all = recordRun(freshProgress(), run(BONUS_WEAPONS.at(-1)!.slain)).progress
  assert.equal(nextUnlock(all), null)
})

test("a child may choose only a weapon they have earned", () => {
  const p = recordRun(freshProgress(), run(BONUS_WEAPONS[1].slain)).progress
  assert.equal(chooseStart(p, BONUS_WEAPONS[0].key).start, BONUS_WEAPONS[0].key)
  assert.equal(chooseStart(p, BONUS_WEAPONS[3].key).start, p.start)
})

test("a stale save merges to the larger of every number", () => {
  const phone = recordRun(freshProgress(), run(120, 90, 6)).progress
  const tablet = recordRun(recordRun(freshProgress(), run(30, 200, 3)).progress, run(30)).progress
  const merged = mergeProgress(phone, tablet)
  assert.equal(merged.runs, 2)
  assert.equal(merged.slain, 120)
  assert.deepEqual(merged.best, { slain: 120, seconds: 200, level: 6 })
})

test("a merge keeps this device's weapon, and drops one the total does not pay for", () => {
  const rich = recordRun(freshProgress(), run(BONUS_WEAPONS[1].slain)).progress
  const poor = freshProgress()
  assert.equal(mergeProgress(rich, poor).start, rich.start)
  assert.equal(mergeProgress(poor, rich).start, rich.start)
  const forged = { ...poor, start: BONUS_WEAPONS[4].key }
  assert.equal(mergeProgress(forged, poor).start, null)
})

test("reading a save never throws, and trusts only what holds up", () => {
  for (const junk of [null, undefined, 7, "x", [], { runs: -3, slain: Number.NaN, best: "no" }]) {
    assert.deepEqual(readProgress(junk), freshProgress())
  }
  const read = readProgress({ v: 1, runs: 4.7, slain: 600, best: { slain: 300, seconds: 1e12, level: 12 }, start: "arc" })
  assert.equal(read.runs, 4)
  assert.equal(read.best.seconds, 86_400)
  assert.equal(read.start, "arc")
  // A weapon the total has not earned, or one that is not a weapon at all.
  assert.equal(readProgress({ slain: 10, start: "lance" }).start, null)
  assert.equal(readProgress({ slain: 1e6, start: "splinter" }).start, null)
})

test("a full save is far inside the arcade's 32 KB", () => {
  const p = recordRun(freshProgress(), run(1e9, 86_400, 10_000)).progress
  assert.ok(JSON.stringify(p).length < 256)
})
