// Missions: three short goals at a time; every three done raise the rank.

import assert from "node:assert/strict"
import { test } from "node:test"

import { checkLive, endRun, type Mission, MAX_RANK, missionIcon, missionText, multiplierOf, newMission, progressOf, shownAfterRun, startingMissions } from "./missions.ts"
import { emptyCounts } from "./sim/world.ts"

test("a new player starts with three easy, different missions", () => {
  const m = startingMissions()
  assert.equal(m.length, 3)
  assert.equal(new Set(m.map((x) => x.k)).size, 3)
  for (const x of m) assert.ok(missionText(x).length > 0 && missionText(x).length <= 36, missionText(x))
})

test("one-run missions finish during the run, once", () => {
  const missions: Mission[] = [{ k: "hops", t: 3, p: 0, d: false }]
  const counts = emptyCounts()
  counts.hops = 2
  assert.deepEqual(checkLive(missions, counts, 0), [])
  counts.hops = 3
  assert.equal(checkLive(missions, counts, 0).length, 1)
  assert.equal(checkLive(missions, counts, 0).length, 0, "not twice")
  assert.ok(missions[0]?.d)
})

test("one-run missions start again each run; running totals carry over", () => {
  const missions: Mission[] = [
    { k: "stars", t: 100, p: 0, d: false },
    { k: "starsTotal", t: 100, p: 0, d: false },
    { k: "runs", t: 2, p: 0, d: false },
  ]
  const counts = emptyCounts()
  counts.stars = 60
  assert.deepEqual(endRun(missions, counts, 200), [])
  assert.equal(progressOf(missions[0] as Mission, emptyCounts(), 0), 0)
  assert.equal(progressOf(missions[1] as Mission, emptyCounts(), 0), 60)
  assert.equal(shownAfterRun(missions[0] as Mission, counts, 200), 60, "the card shows what this run did")
  const done = endRun(missions, counts, 200)
  assert.deepEqual(
    done.map((m) => m.k),
    ["starsTotal", "runs"],
  )
})

test("new missions differ from the ones held, grow with experience, and stay in reach", () => {
  for (let done = 0; done < 200; done += 7) {
    for (let seed = 1; seed < 40; seed++) {
      const others = startingMissions().slice(0, 2)
      const m = newMission(seed, done, others)
      assert.ok(!others.some((o) => o.k === m.k), "unlike the others")
      assert.ok(m.t >= 1)
      assert.ok(missionText(m).length > 0)
      assert.ok(missionIcon(m.k).startsWith("i-"))
      if (m.k === "biome") assert.ok(m.t <= 4, "a land that exists")
      if (m.k === "distance") assert.ok(m.t <= 6000)
    }
  }
  const early = newMission(1, 0, []).t
  const sameKindLater = (() => {
    const kind = newMission(1, 0, []).k
    for (let seed = 1; seed < 500; seed++) {
      const m = newMission(seed, 60, [])
      if (m.k === kind) return m.t
    }
    return early
  })()
  assert.ok(sameKindLater >= early)
})

test("rank multiplies the score and stops at its top", () => {
  assert.equal(multiplierOf(0), 1)
  assert.equal(multiplierOf(4), 5)
  assert.equal(multiplierOf(MAX_RANK + 10), MAX_RANK + 1)
})
