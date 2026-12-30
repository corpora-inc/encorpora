// Missions: three short goals at a time; every three done raise the rank.

import assert from "node:assert/strict"
import { test } from "node:test"

import { simulateVisits } from "../../../parts/career/index.ts"
import { Seam } from "./game/seam.ts"
import { CHILDREN, createChild } from "./sim/child.ts"
import { checkLive, endRun, type Mission, MAX_RANK, MISSION_KINDS, missionIcon, missionText, multiplierOf, newMission, progressOf, shownAfterRun, startingMissions, tire, wayShown } from "./missions.ts"
import { emptyCounts, World } from "./sim/world.ts"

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

test("new missions differ from the ones held and the one before, and fit the child's own runs", () => {
  for (const typ of [120, 300, 900, 3000]) {
    for (let done = 0; done < 100; done += 7) {
      for (let seed = 1; seed < 40; seed++) {
        const others = startingMissions().slice(0, 2)
        const m = newMission(seed, { typ, done, forms: 1 + (done > 5 ? 2 : 0) }, others, "distance")
        assert.ok(!others.some((o) => o.k === m.k) && m.k !== "distance", "unlike the others")
        assert.ok(m.t >= 1)
        assert.ok(missionText(m).length > 0 && missionText(m).length <= 40, missionText(m))
        assert.ok(missionIcon(m.k).startsWith("i-"))
      }
    }
  }
  for (let seed = 1; seed < 400; seed++) {
    const m = newMission(seed, { typ: 300, done: 30, forms: 3 }, [])
    if (m.k === "distance") assert.ok(m.t <= 400, `a child who runs 300 m is asked for ${m.t}`)
    if (m.k === "biome") assert.equal(m.t, 1)
  }
})

test("shapes a child has not met are never asked for", () => {
  for (let seed = 1; seed < 300; seed++) {
    const m = newMission(seed, { typ: 400, done: 40, forms: 1 }, [])
    assert.ok(m.k !== "smash" && m.k !== "boing")
  }
})

test("a mission held long comes down to the child, and one that never moves gives way", () => {
  const m: Mission = { k: "distance", t: 2000, p: 0, d: false }
  const gone = Array.from({ length: 10 }, () => tire(m))
  assert.ok(m.t < 1200, String(m.t))
  assert.deepEqual(gone.indexOf(true), 9)
  const near: Mission = { k: "hops", t: 10, p: 0, d: false, h: 9 }
  for (let i = 0; i < 12; i++) assert.equal(tire(near), false, "one nearly done stays")
  const kept: Mission = { k: "starsTotal", t: 400, p: 390, d: false }
  for (let i = 0; i < 20; i++) assert.equal(tire(kept), false, "one under way stays")
  assert.ok(kept.t > 390)
})

test("one of a thing is one", () => {
  for (const k of MISSION_KINDS) assert.ok(!/\b1 \w+s\b/.test(missionText({ k, t: 1, p: 0, d: false }).replace("stars", "")), missionText({ k, t: 1, p: 0, d: false }))
})

test("rank multiplies the score and stops at its top", () => {
  assert.equal(multiplierOf(0), 1)
  assert.equal(multiplierOf(4), 5)
  assert.equal(multiplierOf(MAX_RANK + 10), MAX_RANK + 1)
})

test("the big number of a run passes what a mission for metres asks for when, and only when, that mission is met", async () => {
  let held = 0
  for (let seed = 1; seed <= 5; seed++) {
    await simulateVisits({
      sessions: 8,
      open: (arcade) => new Seam(arcade, { seed: () => ++held + seed * 1000 }),
      play: (seam) => {
        for (let i = 0; i < 5; i++) {
          const start = seam.startRun()
          assert.ok(start)
          const asked = seam.save.missions.find((m) => m.k === "distance" && !m.d)
          const world = new World({ ...start })
          const child = createChild(world, CHILDREN.middling, start.seed)
          for (let t = 0; t < 600 && world.status === "running"; t += 1 / 60) {
            child.step(1 / 60)
            world.update(1 / 60)
            for (const e of world.drain()) if (e.type === "taught") seam.learned(e.move)
            const shown = wayShown(seam.save.missions, world.distance)
            seam.liveMissions(world)
            if (!asked) continue
            assert.equal(asked.d, shown.metres >= asked.t, `${shown.metres} m of ${asked.t}`)
            if (!asked.d) assert.equal(shown.of, asked.t)
          }
          seam.finishRun(world, "crash")
        }
      },
      had: () => ({}),
    })
  }
})
