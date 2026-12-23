// Endless: the course grows ahead and is forgotten behind, the same for a
// seed, and every pattern can be flown.

import assert from "node:assert/strict"
import { test } from "node:test"

import { EndlessGrower, emptyWorld, type Pattern, PATTERNS, rng } from "./endless.ts"
import { pilot } from "./pilot.ts"
import { Sim, TICK_HZ } from "./sim.ts"

function fly(seed: number, seconds: number, only?: Pattern) {
  const grower = new EndlessGrower(seed, only ? { only } : {})
  const sim = new Sim(emptyWorld(), { respawn: false, grower })
  for (let i = 0; i < seconds * TICK_HZ && sim.mode !== "fallen"; i++) sim.step(pilot(sim))
  return { sim, grower }
}

test("a seed gives the same numbers, another seed others", () => {
  const a = rng(7)
  const b = rng(7)
  const c = rng(8)
  const xs = [a(), a(), a()]
  assert.deepEqual([b(), b(), b()], xs)
  assert.notDeepEqual([c(), c(), c()], xs)
  for (const x of xs) assert.ok(x >= 0 && x < 1)
})

test("the course grows ahead of Bobbin and forgets what is far behind", () => {
  const { sim } = fly(3, 20)
  const anchors = sim.world.anchors
  assert.ok(anchors.length > 0)
  assert.ok((anchors.at(-1)?.x ?? 0) >= sim.x + 60, "grown ahead")
  assert.ok((anchors[0]?.x ?? 0) >= sim.x - 60, "pruned behind")
})

test("the same seed lays the same course", () => {
  const a = fly(11, 8)
  const b = fly(11, 8)
  assert.deepEqual(a.grower.laid, b.grower.laid)
  assert.equal(a.sim.x, b.sim.x)
})

for (const [only, from] of PATTERNS) {
  test(`the pilot flies far on ${only}`, () => {
    // Patterns that open late are flown where they open.
    const startAt = Math.ceil(from * 1200)
    const grower = new EndlessGrower(2, { only, startAt })
    const world = emptyWorld()
    ;(world.perches[0] as { x: number }).x = startAt
    const sim = new Sim(world, { respawn: false, grower })
    for (let i = 0; i < 25 * TICK_HZ && sim.mode !== "fallen"; i++) sim.step(pilot(sim))
    assert.ok(sim.maxX - startAt > 250, `reached ${Math.floor(sim.maxX - startAt)} m`)
  })
}

test("no two runs start alike: the first 300 m differ from seed to seed, and each mixes many patterns", () => {
  const starts = new Set<string>()
  let kinds = 0
  const seeds = 24
  for (let seed = 1; seed <= seeds; seed++) {
    const grower = new EndlessGrower(seed)
    grower.grow(emptyWorld(), 300)
    const first = grower.laid.filter((_, i) => (grower.laidAt[i] ?? 0) < 300)
    starts.add(first.join(","))
    kinds += new Set(first).size
    for (let i = 1; i < first.length; i++) assert.notEqual(first[i], first[i - 1], "never the same pattern twice in a row")
  }
  assert.equal(starts.size, seeds, "every seed starts its own way")
  assert.ok(kinds / seeds >= 5, `${(kinds / seeds).toFixed(1)} kinds of pattern in the first 300 m on average`)
})

test("the same pattern differs by its numbers from one laying to the next", () => {
  const a = new EndlessGrower(5, { only: "zigzag" })
  const b = new EndlessGrower(6, { only: "zigzag" })
  const wa = emptyWorld()
  const wb = emptyWorld()
  a.grow(wa, 100)
  b.grow(wb, 100)
  assert.notDeepEqual(
    wa.anchors.slice(0, 6).map((x) => [x.x.toFixed(1), x.y.toFixed(1)]),
    wb.anchors.slice(0, 6).map((x) => [x.x.toFixed(1), x.y.toFixed(1)]),
  )
})

test("a mixed course gets harder, and the pilot still flies a long way", () => {
  const { sim, grower } = fly(1, 40)
  assert.ok(sim.maxX > 600, `reached ${Math.floor(sim.maxX)} m`)
  assert.ok(new Set(grower.laid).size >= 4, `patterns ${[...new Set(grower.laid)].join(",")}`)
})

test("berries gathered never go down, however much course is forgotten behind", () => {
  const sim = new Sim(emptyWorld(), { respawn: false, grower: new EndlessGrower(5, { ways: ["breezes", "snaps", "rings", "floats"] }) })
  let before = 0
  let taken = 0
  for (let i = 0; i < 120 * TICK_HZ && sim.mode !== "fallen" && sim.maxX < 1500; i++) {
    sim.step(pilot(sim))
    for (const e of sim.events) if (e.k === "berry") taken += 1
    assert.ok(sim.berriesTaken >= before, `fell from ${before} to ${sim.berriesTaken} at ${Math.floor(sim.x)} m`)
    before = sim.berriesTaken
  }
  assert.ok(sim.maxX > 600, `flew ${Math.floor(sim.maxX)} m`)
  assert.equal(sim.berriesTaken, taken)
  assert.ok(taken > 50)
})

test("the later worlds' ways are laid only once met", () => {
  const laid = (ways: readonly ("breezes" | "snaps")[]) => {
    const grower = new EndlessGrower(9, { ways })
    grower.grow(emptyWorld(), 3000)
    return new Set(grower.laid)
  }
  assert.ok(!laid([]).has("breezes"))
  assert.ok(laid(["breezes"]).has("breezes"))
  assert.ok(!laid(["breezes"]).has("snaps"))
})

test("far out, past 1,200 m, the rests grow rare", () => {
  const restful = (from: number, to: number) => {
    let rests = 0
    let all = 0
    for (let seed = 1; seed <= 12; seed++) {
      const grower = new EndlessGrower(seed)
      grower.grow(emptyWorld(), to)
      grower.laid.forEach((p, i) => {
        if ((grower.laidAt[i] ?? 0) < from) return
        all += 1
        if (["run", "caps", "dip", "bounces", "wave"].includes(p)) rests += 1
      })
    }
    return rests / all
  }
  assert.ok(restful(3600, 5200) < restful(600, 1200) * 0.5)
})
