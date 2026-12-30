// What the score is told: every change of play once, each action in its own
// words, a suit's dance left to its end, and nothing after time is up.

import assert from "node:assert/strict"
import { test } from "node:test"

import { SCORE } from "../../../../parts/music/scores/fernpatience.ts"
import pools from "../core/deals.json" with { type: "json" }
import { deal } from "../core/rules.ts"
import { variant } from "../core/variants.ts"
import { dealState, type PlayState } from "./score.ts"
import { type Band, Sound } from "./sound.ts"

function listen() {
  const said: string[] = []
  let playing = "title"
  const band: Band = {
    to: (s) => {
      said.push(`to ${s}`)
      playing = s
      return 0
    },
    set: () => {},
    cue: (c) => {
      said.push(`cue ${c}`)
      playing = (SCORE.cues[c] as { next?: string }).next ?? playing
    },
    sound: (e, how) => said.push(`${e} ${how?.degree ?? 0}`),
    stop: () => said.push("stop"),
    beat: () => ({ state: playing, beat: 0, phase: 0, bar: 0, step: 0, steps: 12 }),
  }
  const sound = new Sound(band)
  const scene = (state: PlayState, home = 0) => sound.scene({ state, home })
  return { said, sound, scene, now: (s: string) => (playing = s), take: () => said.splice(0) }
}

test("each change of play is said once; the end stops the music and nothing begins it again", () => {
  const { sound, scene, take } = listen()
  for (const s of ["title", "title", "shelf", "deal", "deal", "run", "end", "deal", "title"] as const) scene(s)
  assert.deepEqual(take(), ["to title", "to shelf", "to deal", "to run", "stop"])
  sound.update(1)
  assert.deepEqual(take(), [])
})

test("a flourish leads where it goes, and is not asked for twice", () => {
  const { sound, scene, take } = listen()
  scene("deal")
  sound.stuck()
  scene("stuck")
  scene("problem")
  scene("stuck")
  assert.deepEqual(take(), ["to deal", "cue stuck", "to problem", "to stuck"])
  scene("flying")
  scene("won", 1)
  sound.win()
  scene("problem")
  scene("won", 1)
  assert.deepEqual(take(), ["to flying", "cue win", "to problem", "to rest"], "back at the card it is quiet")
  scene("deal")
  assert.deepEqual(take(), ["to deal"])
})

test("a finished suit has its dance to the end; ordinary play waits, and a new screen does not", () => {
  const { sound, scene, take, now } = listen()
  scene("deal")
  sound.suit(1)
  scene("run")
  for (let i = 0; i < 40; i++) sound.update(0.25)
  assert.deepEqual(take(), ["to deal", "cue fern"], "the dance goes on")
  now("deal")
  sound.update(0.25)
  assert.deepEqual(take(), ["to run"])
  sound.suit(0)
  scene("shelf")
  assert.deepEqual(take(), ["cue berry", "to shelf"])
})

test("a suit finished in the middle of a run goes back to the run", () => {
  const { sound, scene, take, now } = listen()
  scene("run")
  sound.suit(2)
  scene("run")
  now("deal")
  for (let i = 0; i < 20; i++) sound.update(0.25)
  assert.deepEqual(take(), ["to run", "cue maple", "to run"])
})

test("a card home sounds its rank in its suit's voice, and no action sounds the same three times running", () => {
  const { sound, take } = listen()
  sound.home(2, 5)
  sound.home(0, 0)
  assert.deepEqual(take(), ["homeMaple 5", "homeBerry 0"])
  for (const act of ["no", "back", "undo", "hint", "squeak", "dig", "click", "page", "around", "turnUp"] as const) {
    for (let i = 0; i < 6; i++) sound[act]()
    const s = take()
    for (let i = 2; i < s.length; i++) assert.ok(!(s[i] === s[i - 1] && s[i] === s[i - 2]), act)
  }
  for (let i = 0; i < 6; i++) sound.lay(1)
  assert.equal(new Set(take()).size, 2)
})

test("a deal is calm, then a run, then nearly out", () => {
  const s = deal(variant("classic"), pools.classic.gentle[0] as number)
  assert.equal(dealState(s, true, 0), "deal")
  assert.equal(dealState(s, true, 3), "run")
  const bare = { ...s, cols: s.cols.map(() => []), down: s.down.map(() => 0), waste: [5] }
  assert.equal(dealState(bare, true, 0), "nearly")
  assert.equal(dealState(bare, false, 0), "deal")
})
