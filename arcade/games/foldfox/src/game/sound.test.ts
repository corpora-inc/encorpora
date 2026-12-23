// What play says to the score: the right state, once; pitch with meaning; nothing the same three times running.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Conductor } from "../../../../parts/music/conductor.ts"
import type { Layer, State } from "../../../../parts/music/score.ts"
import { SCORE } from "../../../../parts/music/scores/foldfox.ts"
import { BIOME_NAMES } from "../biomes.ts"
import { type Band, JUMP_TUNES, LAND_STATES, Sound, starStep } from "./sound.ts"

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
  assert.deepEqual(said, ["to title", "to meadow", "to fold-meadow", "cue boat", "to boat-meadow", "to meadow"])
})

test("every land has its music, and a gate changes it", () => {
  for (let land = 0; land < BIOME_NAMES.length; land++) {
    const { said, sound } = listener()
    sound.setLand(land)
    sound.report("run")
    assert.deepEqual(said, [`to ${LAND_STATES[land]}`])
  }
  const { said, sound } = listener()
  sound.report("run")
  sound.gate()
  sound.setLand(1)
  sound.report("run")
  assert.deepEqual(said, ["to meadow", "cue gate", "to lantern"])
})

test("no two lands share a scale, a home note, a ground, a tune or the player that leads it", () => {
  const states = LAND_STATES.map((name) => ({ name, ...(SCORE.states[name] as State) }))
  const lines = states.map(({ name }) => Object.values<Layer>(SCORE.layers).filter((l) => l.part === "line" && l.in.split(" ").includes(name))[0] as Layer & { part: "line" })
  const all = (list: readonly unknown[]) => assert.equal(new Set(list).size, BIOME_NAMES.length, list.join("; "))
  all(states.map((s) => (s.scale ?? SCORE.scale).name))
  all(states.map((s) => s.shift ?? 0))
  all(states.map((s) => s.form))
  all(lines.map((l) => l.plan))
  // Lands one after another on the road never have the same instrument in front.
  for (const [i, l] of lines.entries()) assert.notEqual(l.voice, lines[(i + 1) % lines.length]?.voice, LAND_STATES[i])
  assert.ok(new Set(lines.map((l) => l.voice)).size >= 7)
})

test("the road has one pace, which rises with the speed: no land is slower than the one before it", () => {
  for (const name of LAND_STATES) assert.equal((SCORE.states[name] as State).tempo ?? 1, 1, name)
  assert.ok((SCORE.rush ?? 0) >= 0.15)
  // And no land thins out as the run quickens.
  const notes = (name: (typeof LAND_STATES)[number], intensity: number) => {
    const c = new Conductor(SCORE, 3)
    c.set({ intensity, danger: 0.3, progress: 0.5 })
    c.start(0, name)
    return c.advance(120).filter((e) => e.kind === "music").length
  }
  for (const name of LAND_STATES) {
    const at = [0.2, 0.4, 0.6, 0.8, 1].map((x) => notes(name, x))
    for (let i = 1; i < at.length; i++) assert.ok((at[i] as number) > (at[i - 1] as number), `${name}: ${at.join(", ")} notes in two minutes`)
    assert.ok((at[4] as number) >= (at[0] as number) * 1.3, `${name}: ${at.join(", ")}`)
  }
})

test("what is folded keeps the scale and the home note of its land", () => {
  for (const [land, name] of LAND_STATES.entries()) {
    const own = SCORE.states[name] as State
    for (const shape of ["fold", "flight", "boat", "hopper"] as const) {
      const { said, sound } = listener()
      sound.setLand(land)
      sound.report(shape)
      assert.deepEqual(said, [`to ${shape}-${name}`])
      const state = SCORE.states[`${shape}-${name}`] as State
      assert.equal(state.scale, own.scale)
      assert.equal(state.shift, own.shift)
    }
  }
})

test("jumps play the land's own tune, a note each, from its start in every land and after every crash", () => {
  assert.equal(JUMP_TUNES.length, BIOME_NAMES.length)
  assert.equal(new Set(JUMP_TUNES.map(String)).size, JUMP_TUNES.length)
  for (const [land, tune] of JUMP_TUNES.entries()) {
    const { said, sound } = listener()
    sound.setLand(land)
    for (let i = 0; i < tune.length + 2; i++) sound.jump()
    assert.deepEqual(said, [...tune, ...tune.slice(0, 2)].map((n) => `jump ${n}`))
    sound.crash("hedge")
    sound.jump()
    assert.equal(said.at(-1), `jump ${tune[0]}`)
  }
  const { said, sound } = listener()
  sound.jump()
  sound.jump(1)
  assert.deepEqual(said, ["jump 3", "jump 9"], "the hopper's spring is higher")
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
