import assert from "node:assert/strict"
import { test } from "node:test"

import { fakeArcade } from "../seam/fake.ts"
import { FixedStep, Governor, runLoop, Waits } from "./index.ts"

test("what waits comes in its time, once; a key replaces the last of its key", () => {
  const waits = new Waits()
  const said: string[] = []
  waits.after(0.3, () => said.push("a"))
  waits.after(0.1, () => said.push("old"), "k")
  waits.after(0.2, () => said.push("new"), "k")
  waits.run(0.15)
  assert.deepEqual(said, [])
  waits.run(0.1)
  assert.deepEqual(said, ["new"])
  assert.equal(waits.has("k"), false)
  waits.run(1)
  waits.run(1)
  assert.deepEqual(said, ["new", "a"])
})

test("one that runs may cancel the rest, or ask for more", () => {
  const waits = new Waits()
  const said: string[] = []
  waits.after(0.1, () => {
    said.push("first")
    waits.cancel()
    waits.after(0, () => said.push("next"))
  })
  waits.after(0.1, () => said.push("never"))
  waits.run(0.2)
  assert.deepEqual(said, ["first"])
  waits.run(0.01)
  assert.deepEqual(said, ["first", "next"])
})

test("a tap hurries what is near, and leaves what is not", () => {
  const waits = new Waits()
  let came = 0
  waits.after(1.4, () => (came += 1), "finish")
  waits.hurry("finish", 0, 0.9)
  waits.run(0.01)
  assert.equal(came, 0)
  waits.run(0.6)
  waits.hurry("finish", 0, 0.9)
  waits.run(0.01)
  assert.equal(came, 1)
  waits.after(0.1, () => (came += 1), "friend")
  waits.hurry("friend", 0.18)
  waits.run(0.11)
  assert.equal(came, 2, "never put off")
})

test("equal steps make the same count on any screen, and a stall is dropped", () => {
  for (const hz of [30, 60, 75, 144]) {
    const fixed = new FixedStep(120)
    let n = 0
    for (let i = 0; i < hz * 2; i++) {
      const between = fixed.run(1 / hz, () => (n += 1))
      assert.ok(between >= 0 && between <= 1)
    }
    assert.ok(Math.abs(n - 240) <= 1, `${hz} Hz: ${n}`)
  }
  const fixed = new FixedStep(120, 6)
  let n = 0
  fixed.run(0.1, () => (n += 1))
  assert.equal(n, 6)
  fixed.run(1 / 120, () => (n += 1))
  assert.equal(n, 7, "and not made up later")
})

const governor = (more: { first?: "pixels" | "effects"; pixelsReturn?: boolean } = {}) => {
  let sized = 0
  const g = new Governor({ first: "pixels", pixelsReturn: false, least: { pixels: 0.5, effects: 0.3 }, onPixels: () => (sized += 1), ...more })
  let now = 1000
  return {
    g,
    sized: () => sized,
    run: (seconds: number, fps: number) => {
      for (let t = 0; t < seconds; t += 1 / fps) {
        now += 1000 / fps
        g.tick(now)
      }
    },
  }
}

test("a slow device gives up pixels, then effects, and never more than the least", () => {
  const { g, run, sized } = governor()
  run(3, 60)
  assert.deepEqual([g.pixels, g.effects], [1, 1])
  run(4, 25)
  assert.equal(g.pixels, 0.5)
  assert.equal(sized(), 2)
  run(20, 25)
  assert.deepEqual([g.pixels, g.effects], [0.5, 0.3])
  run(60, 60)
  assert.deepEqual([g.pixels, g.effects], [0.5, 1], "effects come back; pixels were told not to")
})

test("a game may give up effects first, and have its pixels back", () => {
  const { g, run } = governor({ first: "effects", pixelsReturn: true })
  run(1.6, 25)
  assert.ok(g.effects < 1 && g.pixels === 1)
  run(20, 25)
  assert.equal(g.pixels, 0.5)
  run(60, 60)
  assert.deepEqual([g.pixels, g.effects], [1, 1])
})

test("a pause or a menu is not a slow frame", () => {
  const { g } = governor()
  let now = 1000
  for (let i = 0; i < 100; i++) {
    g.rest()
    now += 200
    g.tick(now)
  }
  assert.equal(g.pixels, 1)
  assert.equal(g.scale(3), 2)
  assert.equal(g.scale(0), 1)
})

test("the loop: held, nothing moves; covered, what waits goes on and nothing is drawn; paused, nothing at all", () => {
  const { arcade, frames, emit } = fakeArcade()
  const waits = new Waits()
  let held = false
  let covered = false
  let updates = 0
  let draws = 0
  runLoop(arcade, { waits, governor: governor().g, held: () => held, covered: () => covered, update: () => (updates += 1), draw: () => (draws += 1) })
  let came = 0
  waits.after(0.5, () => (came += 1))
  held = true
  frames(1)
  assert.deepEqual([updates, draws, came], [0, 0, 0])
  held = false
  covered = true
  frames(1)
  assert.deepEqual([updates, draws, came], [0, 0, 1])
  covered = false
  frames(0.5)
  assert.ok(updates === 30 && draws === 30)
  emit("pause")
  frames(1)
  emit("resume")
  emit("time-up")
  frames(1)
  assert.equal(updates, 30)
})
