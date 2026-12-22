// The action sounds' shape, and what the score is told, with no audio at all.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { ScoreAction, ScoreNow } from "./score.ts"
import { runStep, Sound } from "./sound.ts"

test("a clear's run climbs, turns at the top, and never strikes one note three times running", () => {
  for (let swell = 1; swell <= 8; swell++) {
    // Two tiles to a step, as `burst` counts them.
    const steps = Array.from({ length: 24 }, (_, i) => runStep(swell - 1, Math.floor(i / 2)))
    for (let i = 2; i < steps.length; i++) assert.ok(!(steps[i] === steps[i - 1] && steps[i] === steps[i - 2]), `swell ${swell}: ${steps}`)
    assert.ok(Math.max(...steps) <= 12)
    assert.equal(steps[0], swell - 1)
  }
})

test("the score hears every action with its weight, and a state only when it changes", () => {
  const sound = new Sound(() => null, () => false)
  const actions: ScoreAction[] = []
  const states: ScoreNow[] = []
  sound.score = {
    state: (now) => states.push(now),
    action: (what) => {
      actions.push(what)
      return undefined
    },
  }
  const calm: ScoreNow = { state: "calm", look: "shallows", swell: 0, full: 0.2, progress: 0 }
  sound.now(calm)
  sound.now({ ...calm })
  sound.now({ ...calm, state: "swell", swell: 2 })
  assert.deepEqual(states.map((s) => s.state), ["calm", "swell"])
  sound.place(4)
  sound.wash(2, 3)
  sound.freed(7)
  sound.win()
  sound.click()
  assert.deepEqual(actions.map((a) => [a.kind, a.n]), [["place", 4], ["splash", 2], ["freed", 7], ["win", 0], ["tap", 0]])
  for (const a of actions) assert.ok(a.weight > 0 && a.weight <= 1, a.kind)
  assert.ok((actions[3]?.weight ?? 0) > (actions[0]?.weight ?? 1), "a win weighs more than a piece landing")
})
