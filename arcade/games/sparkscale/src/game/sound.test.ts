// What play says to the score: every mood is a state of it, once a change;
// every act is one of its sounds or cues; none is the same three times running.

import assert from "node:assert/strict"
import { test } from "node:test"

import { SCORE } from "../../../../parts/music/scores/sparkscale.ts"
import { type Act, type Band, type Light, type Mood, Sound } from "./sound.ts"

const MOODS: readonly Mood[] = ["title", "calm", "busy", "rush", "festival", "geysers", "nests", "garden", "shelf", "problem", "win", "rest"]
const ACTS: readonly Act[] = ["splash", "wash", "buy", "open", "leave", "burst", "visitor", "greet", "goal", "sparkle", "firework", "wish", "scrub", "part", "wake", "crate", "card", "press", "short", "move", "right", "wrong", "rest"]

function listening() {
  const said: string[] = []
  const heard: { name: string; degree: number }[] = []
  const levels: Record<string, number>[] = []
  const band: Band = {
    to: (s) => {
      assert.ok(s in SCORE.states, `state ${s}`)
      said.push(s)
      return 0
    },
    set: (l) => {
      levels.push({ ...l })
    },
    cue: (c) => {
      assert.ok(c in SCORE.cues, `cue ${c}`)
      heard.push({ name: `cue ${c}`, degree: 0 })
    },
    sound: (name, how = {}) => {
      assert.ok(name in SCORE.sounds, `sound ${name}`)
      heard.push({ name, degree: how.degree ?? 0 })
    },
  }
  return { sound: new Sound(band), said, heard, levels }
}

test("every mood is a state of the score, told once a change, in every light", () => {
  const { sound, said, levels } = listening()
  for (const light of ["night", "dawn", "bloom", "snow", "moon"] as const satisfies readonly Light[]) for (const mood of MOODS) for (let i = 0; i < 3; i++) sound.state(mood, light)
  assert.equal(said.length, MOODS.length * 5)
  sound.levels(Number.NaN, 7)
  for (const l of levels) for (const v of Object.values(l)) assert.ok(v >= 0 && v <= 1)
})

test("every act is heard, and none of the hand's sounds is the same three times running", () => {
  for (const act of ACTS) {
    const { sound, heard } = listening()
    for (let i = 0; i < 9; i++) sound.act(act, 0.5, 2)
    assert.equal(heard.length, 9, act)
    if (heard[0]?.name.startsWith("cue")) continue
    for (let i = 2; i < 9; i++) assert.ok(!(heard[i]?.degree === heard[i - 1]?.degree && heard[i]?.degree === heard[i - 2]?.degree), act)
  }
})

test("a new look rings out over the purchase", () => {
  const { sound, heard } = listening()
  sound.act("buy", 1, 0)
  assert.deepEqual(heard.map((h) => h.name), ["buy", "cue grand"])
})
