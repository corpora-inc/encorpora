import assert from "node:assert/strict"
import { test } from "node:test"

import { SCORE } from "../../../../parts/music/scores/noodlewyrm.ts"
import { Child, CHILDREN } from "../core/child.ts"
import { GARDENS } from "../core/gardens.ts"
import { KNOTS } from "../core/knots.ts"
import { Run } from "../core/run.ts"
import { dangerOf, stateOf } from "./sound.ts"

test("the gardens do not all sound alike, and a guest's gift is heard while it lasts", () => {
  const states = new Set(GARDENS.map((garden) => stateOf({ garden, ride: 0, slow: 0 })))
  assert.deepEqual([...states].sort(), ["clay", "moon", "play", "river"])
  assert.equal(stateOf({ garden: GARDENS[4] as (typeof GARDENS)[number], ride: 3, slow: 0 }), "ride")
  assert.equal(stateOf({ garden: GARDENS[4] as (typeof GARDENS)[number], ride: 0, slow: 3 }), "slow")
  for (const s of [...states, "ride", "slow"]) assert.ok(s in SCORE.states)
})

test("every guest has a flourish, and no two are the same", () => {
  const cues = KNOTS.map((_, i) => JSON.stringify((SCORE.cues as Record<string, unknown>)[`guest${i}`]))
  assert.ok(cues.every((c) => c !== undefined))
  assert.equal(new Set(cues).size, KNOTS.length)
})

test("the lid knocks before every bump into something ahead, and not all the time", () => {
  let [bumps, warned, steps, loud] = [0, 0, 0, 0]
  for (const garden of GARDENS) for (let seed = 1; seed <= 6; seed++) {
    const run = new Run({ garden, seed, pace: 0 })
    const child = new Child(CHILDREN.careless, seed)
    while (!run.over) {
      const d = child.press(run)
      if (d !== null) run.turn(d)
      const danger = dangerOf(run)
      const { bumps: was } = run
      const queued = run.queue.length
      run.step()
      steps += 1
      if (danger >= 0.5) loud += 1
      if (run.bumps > was && queued <= 1) {
        bumps += 1
        if (danger === 1) warned += 1
      }
    }
  }
  assert.ok(bumps > 100 && warned / bumps > 0.95, `${warned} of ${bumps}`)
  assert.ok(loud / steps < 0.35, `${loud} of ${steps} steps`)
})
