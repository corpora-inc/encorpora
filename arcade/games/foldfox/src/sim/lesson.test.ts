// The lessons cannot be failed: whatever a child presses first, however
// often, the way the finger shows then carries them on.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Action } from "./physics.ts"
import { World } from "./world.ts"

const MOVES: readonly Action[] = ["left", "right", "jump", "slide"]

/** Run until every lesson is done, answering each with `first` and then the way shown. */
function lessons(seed: number, first: readonly Action[], when: "slow" | "still", lane: Action | null = null): World {
  const world = new World({ seed })
  if (lane) world.input(lane)
  for (let i = 0; i < 60 * 60 && world.status === "running" && !(["jump", "slide", "lane"] as const).every((m) => world.hasLearned(m)); i++) {
    world.update(1 / 60)
    const t = world.teaching
    if (!t || (when === "still" ? world.timeScale > 0 : world.timeScale > 0.65)) continue
    for (const action of first) {
      world.input(action)
      for (let k = 0; k < 9; k++) world.update(1 / 60)
    }
    // What the finger shows now.
    for (let tries = 0; tries < 6 && world.teaching; tries++) {
      const now = world.teaching
      world.input(now.move === "jump" ? "jump" : now.move === "slide" ? "slide" : now.dir < 0 ? "left" : "right")
      for (let k = 0; k < 30; k++) world.update(1 / 60)
    }
  }
  return world
}

test("any one or two wrong moves, then the way shown: the lesson is learned and the run goes on", () => {
  const fails: string[] = []
  for (const when of ["slow", "still"] as const) {
    for (let seed = 1; seed <= 4; seed++) {
      for (const a of MOVES) {
        for (const b of [null, ...MOVES, "from the left", "from the right"] as const) {
          const from = b === "from the left" ? "left" : b === "from the right" ? "right" : null
          const first = b === null || from ? [a] : [a, b as Action]
          const w = lessons(seed, first, when, from)
          if (w.status !== "running" || !w.hasLearned("lane")) fails.push(`seed ${seed}, ${when}, ${first.join(" ")}${from ? ` in the ${from} lane` : ""}: ${w.status} at ${w.distance.toFixed(0)} m`)
        }
      }
    }
  }
  assert.deepEqual(fails, [])
})

/** A child who knows only some moves: one tried every `every` seconds, for as long as the run goes on, or `seconds`. How long the longest wait was. */
function knowsOnly(world: World, moves: readonly Action[], every: number, seconds: number): { longest: number; plain: boolean; shown: number } {
  let [longest, wait, next, n, plain, shown] = [0, 0, 0, 0, false, 0]
  for (let t = 0; t < seconds && world.status === "running"; t += 1 / 60) {
    if (moves.length > 0 && t >= next) {
      world.input(moves[n++ % moves.length] as Action)
      next = t + every
    }
    world.update(1 / 60)
    for (const e of world.drain()) if (e.type === "shown") shown++
    const still = world.folding !== null || (world.teaching !== null && world.timeScale === 0)
    wait = still ? wait + 1 / 60 : 0
    longest = Math.max(longest, wait)
    plain ||= world.help === "plain"
  }
  return { longest, plain, shown }
}

test("a child who only taps, or only ever swipes one way, or does nothing, is let through every lesson: shown more plainly, then it is done for them", () => {
  for (const [who, moves, every, most] of [["taps", ["jump"], 0.6, 6], ["taps slowly", ["jump"], 2, 9], ["only slides", ["slide"], 0.6, 6], ["left and right", ["left", "right"], 0.7, 6], ["does nothing", [], 1, 14]] as const) {
    for (let seed = 1; seed <= 6; seed++) {
      const world = new World({ seed })
      const { longest, plain, shown } = knowsOnly(world, moves, every, 90)
      assert.ok(longest < most, `${who}, seed ${seed}: stood still for ${longest.toFixed(1)} s`)
      assert.ok(plain && shown > 0, `${who}, seed ${seed}: shown plainly, then done for them`)
      assert.ok(world.distance > 75, `${who}, seed ${seed}: past the first lessons, ${world.distance} m`)
    }
  }
})

test("a move done for a child is not taken as learned: it is shown again the next time, and theirs when they do it", () => {
  const world = new World({ seed: 1 })
  for (let i = 0; i < 60 * 60 && !(world.teaching?.move === "slide" && world.timeScale === 0); i++) {
    world.update(1 / 60)
    if (world.teaching?.move === "jump" && world.timeScale === 0) world.input("jump")
  }
  assert.equal(world.teaching?.move, "slide")
  const at = world.distance
  knowsOnly(world, ["jump"], 0.5, 6)
  assert.ok(world.distance > at + 5 && world.status === "running", "through it, and running")
  assert.equal(world.hasLearned("slide"), false)
})

test("a sheet finishes itself for a child whose swipes are not the ones it asks for; untouched, it waits and shows the way plainly", () => {
  const atSheet = () => {
    const world = new World({ seed: 2, learned: ["jump", "slide", "lane"], invincible: true, forms: ["plane"] })
    world.folding = { form: "plane", ways: ["left", "slide", "right"], want: "left", step: 0 }
    return world
  }
  const tapped = atSheet()
  knowsOnly(tapped, ["jump"], 0.6, 12)
  assert.equal(tapped.folding, null)
  assert.equal(tapped.counts.folds, 1, "it is their sheet all the same")
  const left = atSheet()
  const { plain } = knowsOnly(left, [], 1, 25)
  assert.equal(left.folding?.step, 0)
  assert.ok(plain)
})

test("a lesson that stops a runner in the air sets it down, and the jump it asks for works", () => {
  // Landing from a shape or a leap just where the first hedge stops time.
  for (const up of [0.6, 1.5, 3]) {
    for (const help of [true, false]) {
      const world = new World({ seed: 1 })
      for (let i = 0; i < 60 * 60 && !(world.teaching && world.timeScale === 0); i++) world.update(1 / 60)
      const hedge = world.teaching?.obstacle
      assert.ok(hedge && world.teaching?.move === "jump")
      Object.assign(world.runner, { y: up, vy: 0, grounded: false, coyote: 0 })
      for (let i = 0; i < 60; i++) world.update(1 / 60)
      if (help) world.input("jump")
      else knowsOnly(world, ["slide"], 0.5, 8)
      for (let i = 0; i < 60; i++) world.update(1 / 60)
      assert.ok(world.runner.z > hedge.z, `from ${up} m, ${help ? "their own jump" : "done for them"}`)
      assert.equal(world.status, "running")
    }
  }
})

const sheet = (ways: readonly Action[]) => {
  const world = new World({ seed: 2, learned: ["jump", "slide", "lane"], invincible: true, forms: ["plane"] })
  world.folding = { form: "plane", ways, want: ways[0] as Action, step: 0 }
  return world
}

test("no sheet waits without end: not one begun and left, not one touched once at once, not one never touched", () => {
  for (const [who, first] of [["begun and left", "left"], ["touched once, at once", "jump"], ["never touched", null]] as const) {
    const world = sheet(["left", "slide", "right"])
    if (first) world.input(first)
    knowsOnly(world, [], 1, 90)
    assert.equal(world.folding, null, who)
  }
})

test("a crease the child makes puts the next in their hands again, and help before does not hurry a move later", () => {
  const world = sheet(["left", "slide", "right"])
  while (world.folding?.step === 0) {
    world.input("jump")
    for (let k = 0; k < 20; k++) world.update(1 / 60)
  }
  world.input("slide")
  assert.equal(world.folding?.step, 2)
  for (let k = 0; k < 5 * 60; k++) world.update(1 / 60)
  assert.equal(world.folding?.step, 2, "five seconds to look at it")
  world.input("right")
  assert.equal(world.folding, null)
  // The next sheet asks for the move that was made for them: large at once, and theirs to make.
  world.folding = { form: "plane", ways: ["left", "right"], want: "left", step: 0 }
  for (let k = 0; k < 5 * 60; k++) world.update(1 / 60)
  assert.equal(world.folding?.step, 0)
  assert.equal(world.help, "plain")
})
