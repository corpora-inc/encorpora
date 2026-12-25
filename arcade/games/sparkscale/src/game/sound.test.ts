// What play says to the score: every mood is a state of it, once a change;
// every act is one of its sounds or cues; none is the same three times running.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Conductor } from "../../../../parts/music/conductor.ts"
import { SCORE } from "../../../../parts/music/scores/sparkscale.ts"
import { REACTIONS } from "./reactions.ts"
import { type Act, type Band, type Doing, type Light, type Mood, moodOf, Sound } from "./sound.ts"

const MOODS: readonly Mood[] = ["title", "calm", "busy", "rush", "festival", "geysers", "nests", "garden", "shelf", "problem", "win", "rest"]
const ACTS: readonly Act[] = [...REACTIONS, "splash", "wash", "buy", "open", "leave", "burst", "visitor", "greet", "goal", "sparkle", "firework", "wish", "scrub", "part", "wake", "crate", "card", "press", "short", "move", "right", "wrong", "rest"]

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

test("each way of taking a splash has a sound of its own", () => {
  const { sound, heard } = listening()
  for (const what of REACTIONS) sound.act(what, 0.4, 0)
  assert.equal(new Set(heard.map((h) => h.name)).size, REACTIONS.length)
  // Not one phrase under sixteen names.
  const sounds = SCORE.sounds as Record<string, { phrase: string; voice: string; octave?: number }>
  assert.equal(new Set(REACTIONS.map((what) => JSON.stringify([sounds[what]?.phrase, sounds[what]?.voice, sounds[what]?.octave ?? 0]))).size, REACTIONS.length)
})

test("a new look rings out over the purchase", () => {
  const { sound, heard } = listening()
  sound.act("buy", 1, 0)
  assert.deepEqual(heard.map((h) => h.name), ["buy", "cue grand"])
})

test("only a right answer is a win: asking, and a wrong answer, stay calm", () => {
  const play: Doing = { screen: "play", asking: false, moment: null, sheet: false, festival: true, area: 0, rush: true, stations: 5 }
  // A crate: its card, the problem over it (the card is still there), then each answer's moment.
  assert.equal(moodOf({ ...play, sheet: true }), "shelf")
  assert.equal(moodOf({ ...play, sheet: true, asking: true }), "problem")
  assert.equal(moodOf({ ...play, sheet: true, moment: "wrong" }), "problem")
  assert.equal(moodOf({ ...play, sheet: true, moment: "right" }), "win")
  assert.equal(moodOf(play), "festival")
  assert.equal(moodOf({ ...play, festival: false }), "rush")
  assert.equal(moodOf({ ...play, festival: false, rush: false }), "busy")
  assert.equal(moodOf({ ...play, festival: false, rush: false, stations: 1 }), "calm")
  assert.equal(moodOf({ ...play, screen: "end", moment: "right" }), "rest")
})

test("after the Sleeper wakes, the geysers' music comes back by itself: the real conductor, the mood never changing", () => {
  let now = 0
  const conductor = new Conductor(SCORE as unknown as ConstructorParameters<typeof Conductor>[0], 7)
  conductor.start(0, "geysers")
  const band: Band = {
    to: (s) => conductor.to(s),
    set: (l) => conductor.set(l),
    cue: (c) => {
      conductor.cue(c, now)
    },
    sound: () => {},
  }
  const sound = new Sound(band, () => now)
  const heard: string[] = []
  const play = (seconds: number) => {
    for (const end = now + seconds; now < end; now += 0.1) {
      sound.state("geysers", "night")
      for (const e of conductor.advance(now + 0.24)) if (e.kind === "state") heard.push(e.state)
    }
  }
  play(5)
  sound.act("wake", 1)
  play(120)
  assert.ok(heard.includes("win"), heard.join())
  assert.equal(heard.at(-1), "geysers", heard.join())
})
