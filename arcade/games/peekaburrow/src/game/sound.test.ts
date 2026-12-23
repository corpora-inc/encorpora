import assert from "node:assert/strict"
import { test } from "node:test"

import { SCORE } from "../../../../parts/music/scores/peekaburrow.ts"
import { WORLDS } from "../core/hills.ts"
import { WAYS } from "../core/ways.ts"
import { FOLK, SETS, sizeOf } from "../core/pictures.ts"
import type { Mood, MoodState } from "./mood.ts"
import { type Band, Sound } from "./sound.ts"

/** A band that writes down what it was asked, and knows the score's names. */
function listening() {
  const told: string[] = []
  const known = (kind: "states" | "cues" | "sounds", name: string) => assert.ok(Object.hasOwn(SCORE[kind], name), `the score has no ${kind} "${name}"`)
  const levels = { intensity: 0, progress: 0, danger: 0 }
  const state = (how: string) => (s: string) => {
    known("states", s)
    told.push(`${how} ${s}`)
    return null
  }
  const band: Band = {
    start: state("start"),
    to: state("to"),
    set: (l) => {
      for (const v of Object.values(l)) assert.ok(v >= 0 && v <= 1)
      Object.assign(levels, l)
    },
    cue: (c) => {
      known("cues", c)
      told.push(`cue ${c}`)
    },
    sound: (s, how) => {
      known("sounds", s)
      assert.ok(how?.degree === undefined || (Number.isInteger(how.degree) && how.degree >= 0), `${s} ${how?.degree}`)
      told.push(`${s} ${how?.degree ?? ""}`)
    },
  }
  return { sound: new Sound(band), told, levels }
}
const mood = (state: MoodState, more: Partial<Mood> = {}): Mood => ({ state, world: "meadow", night: false, full: 0, run: 0, ...more })

test("every mood is a state of the score; the eight worlds have a ground each, and moonlight one more", () => {
  const { sound, told } = listening()
  for (const s of ["title", "shelf", "calm", "last", "danger", "friend", "party", "problem", "moment", "end"] as const) sound.tell(mood(s))
  assert.deepEqual(told, ["start title", "to shelf", "to down", "to friend", "to party", "to problem", "to shelf", "to title"])
  const grounds = WORLDS.map(({ look: world }) => {
    const w = listening()
    w.sound.tell(mood("calm", { world }))
    return w.told[0]
  })
  assert.equal(grounds.length, 8)
  assert.equal(new Set([...grounds, "start night"]).size, 9)
  const night = listening()
  night.sound.tell(mood("calm", { world: "ridge", night: true }))
  assert.deepEqual(night.told, ["start night"])
})

test("homes filled and matches in a row bring the village in; the last pair thins it", () => {
  const { sound, levels } = listening()
  sound.tell(mood("calm", { full: 0.5, run: 3 }))
  assert.equal(levels.progress, 0.5)
  assert.ok(levels.intensity > 0.6 && levels.danger === 0)
  sound.tell(mood("last", { full: 0.9, run: 40 }))
  assert.deepEqual([levels.intensity, levels.danger], [1, 0.5])
})

test("a flourish leads on to its card by itself; after it the hill has its ground again", () => {
  const { sound, told } = listening()
  sound.tell(mood("party"))
  sound.win()
  sound.tell(mood("won"))
  sound.tell(mood("calm"))
  assert.deepEqual(told, ["start party", "cue win", "to down"])
})

test("whoever looks out sounds the same behind both doors, and no two of a set alike", () => {
  const { sound, told } = listening()
  const heard = (set: (typeof SETS)[number]["id"], i: number) => {
    told.length = 0
    sound.peek({ set, i, tone: 0 })
    return told.join(", ")
  }
  for (const set of SETS) {
    const all = Array.from({ length: sizeOf(set) }, (_, i) => heard(set.id, i))
    assert.equal(new Set(all).size, all.length, set.name)
    assert.equal(heard(set.id, 3), all[3])
  }
  assert.equal(heard("folk", 7), `${FOLK[7]} `)
})

test("every action has its sound in the score", () => {
  const { sound, told } = listening()
  const pic = { set: "tea", i: 4, tone: 0 } as const
  for (const act of [() => sound.knock(1), () => sound.knock(0, true), () => sound.nudge(), () => sound.shut(), () => sound.voice(3), () => sound.match(9, 4), () => sound.miss(1), () => sound.miss(0, true), () => sound.puff(), () => sound.light(2), () => sound.walk(), () => sound.wind(), () => sound.yawn(), () => sound.dim(), () => sound.cheer(0, 3, pic), () => sound.cheer(3, 3, null), () => sound.daisy(2), () => sound.gold(), () => sound.win(), () => sound.rest(), () => sound.good(), () => sound.soft(), () => sound.lookOut(pic, 0.4), () => sound.hello(), () => sound.click(), () => sound.step()]) {
    told.length = 0
    act()
    assert.ok(told.length > 0)
  }
})

test("each way of going home is heard: a sound for each path, and what rings, drums or roars does so", () => {
  const { sound, told } = listening()
  const heard = (way: (typeof WAYS)[number]) => {
    told.length = 0
    sound.home(way)
    return (told[0] as string).split(" ")[0] as string
  }
  const plain = new Map(WAYS.filter((w) => !["bell", "drum", "rocket"].includes(w.prop ?? "")).map((w) => [w.path, heard(w)]))
  assert.equal(new Set(plain.values()).size, 7)
  assert.equal(new Set(WAYS.map(heard)).size, 10)
})
