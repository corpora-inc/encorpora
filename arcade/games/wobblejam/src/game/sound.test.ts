// What play says to the score: where the child is, once a change; how a round
// ended, danced once; every sound of the hand with a height and a weight that
// mean something, and none said the same way three times running.

import assert from "node:assert/strict"
import { test } from "node:test"

import { SCORE } from "../../../../parts/music/scores/wobblejam.ts"
import { ARENA_ORDER } from "../sim/arenas.ts"
import { type Band, moodOf, Sound } from "./sound.ts"

function listening() {
  const said: string[] = []
  const levels: { intensity?: number; danger?: number }[] = []
  const effects: { name: string; degree: number; weight: number }[] = []
  const band: Band = {
    to: (s) => {
      assert.ok(s in SCORE.states, `state ${s}`)
      said.push(`to ${s}`)
      return 0
    },
    set: (l) => {
      levels.push({ ...l })
    },
    cue: (c) => {
      assert.ok(c in SCORE.cues, `cue ${c}`)
      said.push(`cue ${c}`)
    },
    sound: (name, how = {}) => {
      assert.ok(name in SCORE.sounds, `sound ${name}`)
      effects.push({ name, degree: how.degree ?? 0, weight: how.weight ?? 0 })
    },
    stop: () => {
      said.push("stop")
    },
  }
  return { sound: new Sound(band), said, levels, effects }
}

test("each arena has its own music, and danger leans it without leaving it", () => {
  for (const arena of ARENA_ORDER) {
    const { sound, said, levels } = listening()
    for (const s of ["title", "title", "count", "calm", "calm", "danger", "danger", "danger", "danger", "danger", "danger", "danger", "danger", "danger"] as const) sound.mood(s, arena)
    assert.deepEqual(said, ["to title", "to count", `to ${arena}`])
    assert.ok((levels.at(-1)?.danger ?? 0) > 0.9)
    for (let i = 0; i < 200; i++) sound.mood("calm", arena)
    assert.ok((levels.at(-1)?.danger ?? 1) < 0.05)
    for (const l of levels) for (const v of Object.values(l)) assert.ok(v >= 0 && v <= 1)
  }
})

test("the rush is called once, and comes back without its call after a card", () => {
  const { sound, said } = listening()
  sound.mood("calm", "green")
  sound.rush()
  sound.mood("rush", "green")
  sound.mood("rush", "green")
  sound.mood("offer", "green")
  sound.mood("rush", "green")
  assert.deepEqual(said, ["to green", "cue rush", "to offer", "to rush"])
})

test("an ending is danced once a round, not again after a crate; the next round's is danced again", () => {
  for (const [state, cue] of [
    ["won", "win"],
    ["lost", "lost"],
    ["friend", "friend"],
  ] as const) {
    const { sound, said } = listening()
    sound.mood("rush", "pond")
    for (const s of [state, state, "offer", state, "count", "calm", state] as const) sound.mood(s, "pond")
    assert.deepEqual(said, ["to rush", `cue ${cue}`, "to offer", `to ${state}`, "to count", "to pond", `cue ${cue}`])
  }
})

test("when time is up the band stops", () => {
  const { sound, said } = listening()
  sound.mood("title", "green")
  sound.mood("end", "green")
  assert.equal(said.at(-1), "stop")
})

test("every action is a sound or a cue of the score", () => {
  const { sound, said, effects } = listening()
  for (const mine of [true, false]) {
    sound.grab(5, mine, false)
    sound.grab(5, mine, true)
    sound.bigGold(mine)
    sound.charge(mine)
    sound.dash(0.5, mine)
    sound.topple(mine)
    sound.splash(true, mine)
    sound.splash(false, mine)
    sound.back(mine)
    sound.zip(mine)
  }
  for (const k of ["rain", "star", "squeeze"] as const) sound.soon(k)
  for (const p of [0, 1, 2] as const) sound.gust(p)
  for (const n of [3, 2, 1, 0]) sound.count(n)
  for (const f of ["clang", "splat", "growl", "clash", "shrug", "bump", "whomp", "stomp", "flip", "land", "bell", "stamp", "good", "soft", "click"] as const) sound[f]()
  sound.puff(0.5)
  sound.star(1)
  sound.bonk(3, false, 1)
  sound.bonk(9, true, 1)
  sound.bonk(9, true, 0.1)
  assert.equal(said.filter((s) => s === "cue pin").length, 1, "a pin far away is only a bonk")
  // Nothing of the score's hand is left unused.
  assert.deepEqual(Object.keys(SCORE.sounds).filter((n) => !effects.some((e) => e.name === n)), [])
})

test("height and weight mean something, and nothing often heard is the same three times running", () => {
  const { sound, effects } = listening()
  const last = () => effects.at(-1) as (typeof effects)[number]
  sound.grab(2, true, false)
  const low = last().degree
  sound.grab(38, true, false)
  assert.ok(last().degree > low + 8, "a taller tower squelches higher")
  sound.bonk(1, false, 1)
  const light = last().weight
  sound.bonk(10, false, 1)
  assert.ok(last().weight > light + 0.4, "a bigger spill is heavier")
  for (const [name, play] of Object.entries({
    grab: () => sound.grab(12, true, false),
    bonk: () => sound.bonk(3, false, 1),
    bump: () => sound.bump(),
    clash: () => sound.clash(),
    charge: () => sound.charge(true),
    land: () => sound.land(),
    click: () => sound.click(),
  })) {
    const run = Array.from({ length: 24 }, () => {
      play()
      return JSON.stringify(last())
    })
    for (let i = 2; i < run.length; i++) assert.ok(!(run[i] === run[i - 1] && run[i] === run[i - 2]), `${name} at ${i}`)
    assert.ok(new Set(run).size >= 3, name)
  }
})

test("a crate's problem is asked in the calm, over a win or a loss; the ending's own state comes back after it, undanced", () => {
  for (const ending of ["won", "lost"] as const) {
    const card = { screen: "results", busy: false, menu: false, tension: "calm", ending } as const
    assert.equal(moodOf(card), ending)
    assert.equal(moodOf({ ...card, busy: true }), "offer")
    const { sound, said } = listening()
    sound.mood("calm", "green")
    for (const busy of [false, true, false]) sound.mood(moodOf({ ...card, busy }), "green")
    assert.deepEqual(said, ["to green", `cue ${ending === "won" ? "win" : "lost"}`, "to offer", `to ${ending}`])
  }
  assert.equal(moodOf({ screen: "play", busy: false, menu: false, tension: "danger", ending: "won" }), "danger")
  assert.equal(moodOf({ screen: "play", busy: false, menu: true, tension: "danger", ending: "won" }), "offer")
  assert.equal(moodOf({ screen: "revive", busy: false, menu: false, tension: "calm", ending: "won" }), "offer")
  assert.equal(moodOf({ screen: "home", busy: false, menu: false, tension: "calm", ending: "won" }), "title")
  assert.equal(moodOf({ screen: "pick", busy: false, menu: false, tension: "calm", ending: "won" }), "shelf")
})
