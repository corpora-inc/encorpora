// What play says to the band: each state once, every act in the score's own
// words with a step that means something, and nothing the same way twice
// running where the pitch has no meaning.

import assert from "node:assert/strict"
import { test } from "node:test"

import { SCORE } from "../../../../parts/music/scores/dragonjar.ts"
import { answer, type Band } from "./music.ts"
import type { PlayState } from "./score.ts"
import { Sound } from "./sound.ts"

function listening() {
  const said: string[] = []
  const levels: { danger?: number; intensity?: number; progress?: number }[] = []
  const sounds: { name: string; degree: number; weight: number }[] = []
  const band: Band = {
    to: (state) => {
      assert.ok(state in SCORE.states, `state ${state}`)
      said.push(`to ${state}`)
      return 0
    },
    set: (l) => void levels.push({ ...l }),
    cue: (cue) => {
      assert.ok(cue in SCORE.cues, `cue ${cue}`)
      said.push(`cue ${cue}`)
    },
    sound: (name, how = {}) => {
      assert.ok(name in SCORE.sounds, `sound ${name}`)
      sounds.push({ name, degree: how.degree ?? -1, weight: how.weight ?? -1 })
    },
    stop: () => void said.push("stop"),
  }
  const sound = new Sound(() => null)
  sound.score.listen(answer(band))
  return { sound, said, levels, sounds }
}

test("every state of play has its music, said once a change; the end stops it and starts nothing", () => {
  const { sound, said } = listening()
  const states: PlayState[] = ["shelf", "calm", "rising", "danger", "hatching", "full", "problem", "results", "title"]
  for (const s of states) for (let i = 0; i < 3; i++) sound.score.enter(s)
  assert.deepEqual(said, states.map((s) => `to ${s}`))
  sound.score.enter("bye")
  assert.equal(said.at(-1), "stop")
})

test("every act is heard: a flourish or a sound the score has", () => {
  const { sound, said, sounds } = listening()
  sound.roar("ember")
  sound.newKind()
  sound.trick("jade")
  sound.sweep()
  sound.overflow()
  assert.deepEqual(said, ["cue roar", "cue kind", "cue trick", "cue sweep", "cue overflow"])
  const acts = [() => sound.drop(1), () => sound.land(3, 9), () => sound.merge(2, 1), () => sound.match(1), () => sound.streak(3), () => sound.powerReady(), () => sound.power(), () => sound.fizzle(), () => sound.bumper(), () => sound.gustWarn(), () => sound.gust(), () => sound.shakeWarn(), () => sound.shake(), () => sound.crack(2), () => sound.star(0), () => sound.warn(0.5), () => sound.good(), () => sound.soft(), () => sound.click()]
  for (const act of acts) {
    const n = sounds.length
    act()
    assert.equal(sounds.length, n + 1)
  }
  assert.equal(new Set(sounds.map((s) => s.name)).size, acts.length, "each its own")
  for (const s of sounds) assert.ok(s.weight >= 0 && s.weight <= 1 && s.degree >= 0, JSON.stringify(s))
})

test("pitch means something: a chain climbs and sparkles, matches climb, a bigger creature falls lower", () => {
  const { sound, sounds } = listening()
  for (let chain = 1; chain <= 5; chain++) sound.merge(1, chain)
  assert.deepEqual(sounds.filter((s) => s.name === "merge").map((s) => s.degree), [0, 1, 2, 3, 4])
  assert.equal(sounds.filter((s) => s.name === "spark").length, 3, "from the third on")
  sounds.length = 0
  for (let tier = 0; tier <= 4; tier++) sound.drop(tier)
  assert.deepEqual(sounds.map((s) => s.degree), [4, 3, 2, 1, 0])
  sounds.length = 0
  for (let run = 1; run <= 4; run++) sound.match(run)
  assert.deepEqual(sounds.map((s) => s.degree), [0, 1, 2, 3])
})

test("a press or a landing is never the same step twice running", () => {
  const { sound, sounds } = listening()
  for (let i = 0; i < 12; i++) sound.click()
  for (let i = 1; i < sounds.length; i++) assert.notEqual(sounds[i]?.degree, sounds[i - 1]?.degree)
})

test("the band hears how the run is going, when it has changed", () => {
  const { sound, levels } = listening()
  sound.score.feel({ tension: 0.5, intensity: 0.6, progress: 1 })
  sound.score.feel({ tension: 0.51, intensity: 0.61, progress: 1 })
  assert.deepEqual(levels, [{ danger: 0.5, intensity: 0.6, progress: 1 }])
})
