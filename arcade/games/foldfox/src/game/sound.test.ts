// What play says to the score: the right state, once; pitch with meaning; nothing the same three times running.

import assert from "node:assert/strict"
import { test } from "node:test"

import { SCORE } from "../../../../parts/music/scores/foldfox.ts"
import { BIOME_NAMES } from "../biomes.ts"
import { type Band, Sound, starStep } from "./sound.ts"

/** A band that writes down what it is told, and knows every name in the score. */
function listener(over = false) {
  const said: string[] = []
  const known = (kind: "states" | "cues" | "sounds", name: string) => assert.ok(name in SCORE[kind], `${kind}: ${name}`)
  const band: Band = {
    to: (state) => {
      known("states", state)
      said.push(`to ${state}`)
      return null
    },
    set: (levels) => {
      for (const v of Object.values(levels)) assert.ok(v >= 0 && v <= 1)
    },
    cue: (name) => {
      known("cues", name)
      said.push(`cue ${name}`)
    },
    sound: (name, how) => {
      known("sounds", name)
      assert.ok(Number.isInteger(how?.degree ?? 0) && (how?.degree ?? 0) >= 0)
      said.push(how?.degree === undefined ? name : `${name} ${how.degree}`)
    },
  }
  return { said, sound: new Sound(band, () => over) }
}

test("stars one after another climb, and at the top the note keeps moving", () => {
  for (let n = 2; n <= 12; n++) assert.equal(starStep(n), starStep(n - 1) + 1)
  for (let n = 2; n < 500; n++) {
    assert.notEqual(starStep(n), starStep(n - 1), `star ${n}`)
    assert.ok(starStep(n) >= 0 && starStep(n) <= 12)
  }
})

test("a state is asked for once, however often play reports it", () => {
  const { said, sound } = listener()
  sound.report("title")
  for (let i = 0; i < 60; i++) sound.report("run")
  sound.report("fold")
  sound.folded("boat")
  for (let i = 0; i < 60; i++) sound.report("boat")
  sound.report("run")
  assert.deepEqual(said, ["to title", "to meadow", "to fold", "cue boat", "to boat", "to meadow"])
})

test("every land has its music, and a gate changes it", () => {
  for (let land = 0; land < BIOME_NAMES.length; land++) {
    const { said, sound } = listener()
    sound.setLand(land)
    sound.report("run")
    assert.equal(said.length, 1)
  }
  const { said, sound } = listener()
  sound.report("run")
  sound.gate()
  sound.setLand(1)
  sound.report("run")
  assert.deepEqual(said, ["to meadow", "cue gate", "to lantern"])
})

test("a crash falls into the quiet of the choice by itself, and carrying on brings the land back", () => {
  const { said, sound } = listener()
  sound.report("run")
  sound.crash("hedge")
  sound.report("loss")
  sound.report("choice")
  sound.report("countdown")
  for (const left of [3, 2, 1]) sound.count(left)
  sound.report("run")
  assert.deepEqual(said, ["to meadow", "cue crash", "count 0", "count 1", "count 2", "to meadow"])
})

test("a problem is asked for in the calm state", () => {
  const { said, sound } = listener()
  sound.report("results")
  sound.report("choice")
  assert.deepEqual(said, ["to results", "to problem"])
})

test("after time is up nothing starts the music again", () => {
  const { said, sound } = listener(true)
  sound.report("results")
  assert.deepEqual(said, [])
})

test("what the hand does often never sounds the same twice running", () => {
  for (const what of ["jump", "near", "smash", "boing", "powerEnd", "gentle"] as const) {
    const { said, sound } = listener()
    for (let i = 0; i < 80; i++) sound[what]()
    for (let i = 1; i < said.length; i++) assert.notEqual(said[i], said[i - 1], what)
  }
})
