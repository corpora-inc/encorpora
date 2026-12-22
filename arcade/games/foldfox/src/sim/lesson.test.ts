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
