// What play says to the score: every place is a state of it, told once a
// change; everything that happens is one of its sounds or cues.

import assert from "node:assert/strict"
import { test } from "node:test"

import { SCORE } from "../../../../parts/music/scores/flip-canyon.ts"
import { LEVELS, type LevelRef, trackOf } from "../levels.ts"
import { createSim, GAS, type SimEvent, step } from "../sim/sim.ts"
import { VEHICLES, type Vehicle } from "../sim/vehicles.ts"
import { type Band, type Mood, Sound } from "./sound.ts"

function listening() {
  const states: string[] = []
  const heard: { name: string; degree: number }[] = []
  const levels: { intensity?: number; danger?: number; progress?: number }[] = []
  const band: Band = {
    to: (s) => {
      assert.ok(s in SCORE.states, `state ${s}`)
      states.push(s)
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
    desk: () => null,
  }
  return { sound: new Sound(band), states, heard, levels }
}

test("every place in the game is a state of the score, told once a change", () => {
  const { sound, states } = listening()
  const moods: Mood[] = ["title", "shelf", "play", "frost", "moon", "wild", "problem", "results", "over"]
  for (const mood of moods) for (let i = 0; i < 3; i++) sound.state(mood)
  assert.deepEqual(states, moods)
})

test("everything that happens in a run is heard, a flip by its way and its size", () => {
  const events: [SimEvent, string][] = [
    [{ kind: "land", impact: 9, air: 1 }, "jump-land"],
    [{ kind: "stunt", flips: 1, back: true, perfect: false, air: 1.4, boost: 1 }, "cue flip"],
    [{ kind: "stunt", flips: 1, back: false, perfect: false, air: 1.4, boost: 1 }, "cue flip-front"],
    [{ kind: "stunt", flips: 2, back: true, perfect: false, air: 2, boost: 2 }, "cue flip-big"],
    [{ kind: "stunt", flips: 0, back: false, perfect: true, air: 1, boost: 1 }, "perfect"],
    [{ kind: "crash", why: "roof" }, "cue crash"],
    [{ kind: "gate", index: 0, by: "flip" }, "cue chest"],
    [{ kind: "crash", why: "gate" }, "latch"],
    [{ kind: "hard" }, "plank"],
    [{ kind: "respawn" }, "respawn"],
    [{ kind: "spring", index: 0 }, "spring"],
    [{ kind: "boost-pad" }, "boost"],
    [{ kind: "plank", index: 0 }, "plank"],
    [{ kind: "checkpoint", index: 0 }, "checkpoint"],
    [{ kind: "finish" }, "cue finish"],
  ]
  for (const [event, name] of events) {
    const { sound, heard } = listening()
    sound.event(event)
    assert.deepEqual(heard.map((h) => h.name), [name])
  }
})

test("the bell climbs with each clean landing in a row, and a crash brings it down", () => {
  const { sound, heard } = listening()
  const clean: SimEvent = { kind: "stunt", flips: 0, back: false, perfect: true, air: 1, boost: 1 }
  for (let i = 0; i < 4; i++) sound.event(clean)
  sound.event({ kind: "crash", why: "roof" })
  sound.event(clean)
  assert.deepEqual(heard.filter((h) => h.name === "perfect").map((h) => h.degree), [0, 1, 2, 3, 0])
})

test("sounds that turn are never the same three times running", () => {
  const { sound, heard } = listening()
  for (let i = 0; i < 12; i++) sound.choose()
  for (let i = 2; i < heard.length; i++) assert.ok(new Set([heard[i]?.degree, heard[i - 1]?.degree, heard[i - 2]?.degree]).size > 1)
})

test("the band grows with speed, and every level it is told is from 0 to 1", () => {
  const { sound, levels } = listening()
  const track = trackOf(LEVELS[4] as LevelRef)
  const sim = createSim(track, VEHICLES[0] as Vehicle, { openGates: true })
  while (sim.status !== "finished") {
    step(sim, GAS)
    step(sim, GAS)
    sound.frame(sim, GAS, sim.chassis.x / track.finishX)
  }
  for (const l of levels) for (const v of Object.values(l)) assert.ok(v >= 0 && v <= 1)
  assert.ok((levels[0]?.intensity ?? 1) < 0.2)
  assert.ok(Math.max(...levels.map((l) => l.intensity ?? 0)) > 0.8)
  assert.ok(levels.some((l) => l.danger === 1) && levels.some((l) => l.danger === 0), "a boost lifts it, and it settles")
})
