import assert from "node:assert/strict"
import { test } from "node:test"

import { SCORE } from "../../../../parts/music/scores/noodlewyrm.ts"
import { Child, CHILDREN } from "../core/child.ts"
import { GARDENS } from "../core/gardens.ts"
import { KNOTS } from "../core/knots.ts"
import { Run } from "../core/run.ts"
import { closeAhead, stateOf, Warner } from "./sound.ts"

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

test("each flourish is on the beat, in a chord and with a rest of its own", () => {
  const cues = KNOTS.map((_, i) => (SCORE.cues as Record<string, { on: string; chord?: string; duck?: object }>)[`guest${i}`])
  assert.ok(cues.every((c) => c?.on === "beat"))
  assert.equal(new Set(cues.map((c) => c?.chord)).size, KNOTS.length)
  assert.equal(new Set(cues.map((c) => JSON.stringify(c?.duck))).size, KNOTS.length)
})

test("the lid knocks for a danger that is new, and is quiet most of the time, however long the wyrm", () => {
  let [bumps, warned, steps, knocks, longSteps, longKnocks] = [0, 0, 0, 0, 0, 0]
  for (const garden of GARDENS) for (const who of ["careless", "careful"] as const) for (let seed = 1; seed <= 5; seed++) {
    const run = new Run({ garden, seed, pace: 0 })
    const child = new Child(CHILDREN[who], seed)
    const warner = new Warner()
    let ago = 99
    while (!run.over) {
      const d = child.press(run)
      if (d !== null) run.turn(d)
      const { bumps: was } = run
      const near = closeAhead(run)
      run.step()
      if (run.bumps > was) {
        bumps += 1
        if (near && ago <= 12) warned += 1
      }
      const knock = warner.step(run)
      ago = knock ? 0 : ago + 1
      steps += 1
      if (knock) knocks += 1
      if (run.length > 40) {
        longSteps += 1
        if (knock) longKnocks += 1
      }
    }
  }
  assert.ok(knocks / steps < 0.09, `${knocks} knocks in ${steps} steps`)
  assert.ok(longSteps > 500 && longKnocks / longSteps < 0.09, `${longKnocks} knocks in ${longSteps} steps of a long wyrm`)
  assert.ok(warned > bumps * 0.4, `${warned} of ${bumps}`)
})
