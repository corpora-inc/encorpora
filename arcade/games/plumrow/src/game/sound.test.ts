import assert from "node:assert/strict"
import { test } from "node:test"

import { Sound } from "./sound.ts"

test("a moment that comes often never sounds the same twice running", () => {
  const sound = new Sound(() => null, () => true)
  const ways = ["a", "b", "c"]
  const seen = new Set<string>()
  let last = ""
  for (let i = 0; i < 200; i++) {
    const way = sound.way("win", ways)
    assert.notEqual(way, last)
    last = way
    seen.add(way)
  }
  assert.equal(seen.size, 3)
})

test("the score hears each action, even with nothing to play it on", () => {
  const sound = new Sound(() => null, () => true)
  const heard: string[] = []
  sound.onCue = (action) => heard.push(action)
  sound.land(2, 6, 1, true)
  sound.land(2, 6, 1, false)
  sound.place(0, 3, true)
  sound.win()
  assert.deepEqual(heard, ["land", "their-land", "place", "win"])
  sound.setState("danger")
  assert.equal(sound.state, "danger")
})
