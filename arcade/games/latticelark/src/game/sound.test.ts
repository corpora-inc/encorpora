import assert from "node:assert/strict"
import { test } from "node:test"

import { BIRDS, garden, SCORE } from "../../../../parts/music/scores/latticelark.ts"
import { ITEMS } from "../catalog.ts"
import { makeSong } from "../core/song.ts"
import type { Act, Mood, Tune } from "./score.ts"
import { type Band, type Entrance, Sound, toBeat } from "./sound.ts"

/** A band that writes down what it was asked, and knows the score's names. */
function listening() {
  const told: string[] = []
  const known = (kind: "states" | "cues" | "sounds", name: string) => assert.ok(Object.hasOwn(SCORE[kind], name), `the score has no ${kind} "${name}"`)
  const levels = { intensity: 0, progress: 0 }
  /** Where the music is, as the engine says it; null while nothing sounds. */
  const at: { now: { beat: number; phase: number } | null; enter: Entrance | null; time: number; muted: boolean } = { now: null, enter: null, time: 0, muted: false }
  const sound = new Sound(
    (id, enter) => {
      told.push(`garden ${id}`)
      at.enter = enter ?? null
      return {
        to: (s) => {
          known("states", s)
          told.push(`to ${s}`)
          return null
        },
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
          assert.ok(how?.degree === undefined || how.degree >= 0, `${s} ${how?.degree}`)
          told.push(`${s}${how?.degree === undefined ? "" : ` ${how.degree}`}`)
        },
        beat: () => (at.now ? { state: "title", bar: 0, step: 0, steps: 28, ...at.now } : null),
        desk: () => (at.now && !at.muted ? ({ ctx: { currentTime: at.time } } as ReturnType<Band["desk"]>) : null),
        stop: () => {
          told.push("stop")
        },
        dispose: () => {
          told.push("dispose")
        },
      } satisfies Band
    },
  )
  return { sound, told, levels, at }
}

test("every mood is a state of the score, and time up stops it", () => {
  const { sound, told } = listening()
  sound.begin()
  const moods: Mood[] = ["shelf", "lesson", "thinking", "nearly", "last", "hint", "tangled", "won", "card", "problem", "title", "end"]
  for (const m of moods) sound.score.setMood(m)
  assert.deepEqual(told, ["garden morning", "to title", ...moods.slice(0, -1).map((m) => `to ${m}`), "stop"])
})

test("every action has its sound in the score", () => {
  const { sound, told } = listening()
  sound.begin()
  const act = (run: () => void) => {
    told.length = 0
    run()
    assert.ok(told.length > 0)
  }
  for (let d = 1; d <= 9; d++) for (const run of [() => sound.put(d, 0.5), () => sound.roll(d, 0), () => sound.clash(d), () => sound.erase(d), () => sound.undo(d), () => sound.undo(d, true), () => sound.digitDone(d)]) act(run)
  // Nothing under the hand: undo of a note has no number.
  act(() => sound.undo(0))
  act(() => sound.erase(0))
  for (const run of [() => sound.start(), () => sound.choose(), () => sound.pencil(true), () => sound.pencil(false), () => sound.no(), () => sound.bloom(1), () => sound.bloom(4), () => sound.won(), () => sound.look(), () => sound.why(), () => sound.yours(), () => sound.together(), () => sound.good(), () => sound.hatched(), () => sound.soft(), () => sound.visitor(), () => sound.click()]) act(run)
})

test("every garden there is has a dawn of its own, and putting one on goes on from the same mood", () => {
  const seen = new Set<string>()
  for (const item of ITEMS.filter((i) => i.shelf === "garden")) {
    const s = garden(item.id)
    seen.add(`${s.tonic} ${s.bpm} ${s.scale.cents.map(Math.round).join()}`)
    const { sound, told } = listening()
    sound.begin()
    sound.score.setMood("shelf")
    told.length = 0
    sound.wear(item.id)
    assert.deepEqual(told, item.id === "morning" ? [] : ["dispose", `garden ${item.id}`, "to shelf"])
    sound.wear(item.id)
    assert.equal(told.length, item.id === "morning" ? 0 : 3, "worn already")
  }
  assert.equal(seen.size, 6)
})

test("a garden put on while another plays comes in on its beat, and only then is the old one let go", () => {
  // Half way through a beat of four steps of a quarter of a second; and too near the next to make it.
  assert.equal(toBeat({ beat: 0, phase: 0.5 }, 0.25), 0.5)
  assert.ok(Math.abs(toBeat({ beat: 6, phase: 0.95 }, 0.25) - 1.05) < 1e-9)
  const { sound, told, at } = listening()
  sound.begin()
  at.now = { beat: 2, phase: 0.5 }
  told.length = 0
  sound.wear("orchard")
  sound.step(1, 0)
  sound.score.did({ act: "click" })
  assert.deepEqual(told, ["garden orchard", "to title"], "being made ready, and the old one plays on")
  // The title goes a little slower than the garden's own pace.
  at.time = 10
  assert.ok(Math.abs((at.enter?.(10.06) ?? 0) - 10 - (0.5 * 15) / 14) < 1e-9, "on the beat, whatever the engine's own start")
  at.time = 10.4
  sound.step(0.4, 0)
  assert.ok(!told.includes("dispose"))
  // The sound is turned off: the clock of the music stands, and both wait with it, however long.
  at.muted = true
  sound.step(9, 0)
  assert.ok(!told.includes("dispose"))
  at.muted = false
  sound.step(0.1, 0)
  assert.ok(!told.includes("dispose"))
  at.time = 10.6
  sound.step(0.1, 0)
  assert.deepEqual(told.slice(2), ["dispose"])
  // Another garden, and back again before it came in: nothing has changed, and what was made is let go.
  told.length = 0
  sound.wear("frost")
  sound.wear("orchard")
  sound.step(9, 0)
  assert.deepEqual(told, ["garden frost", "to title", "dispose"])
  // One that never hears its beat comes on all the same.
  told.length = 0
  sound.wear("rose")
  sound.step(9, 0)
  assert.deepEqual(told, ["garden rose", "to title", "dispose"])
  // Time is up with a garden on its way: it is let go, and the one that plays is stopped.
  told.length = 0
  sound.wear("frost")
  sound.score.setMood("end")
  assert.deepEqual(told, ["garden frost", "to title", "dispose", "stop"])
})

test("the bulb's third tap and a board done together do not sound like its first tap and a board found alone", () => {
  assert.notDeepEqual(SCORE.sounds.yours, SCORE.sounds.look)
  assert.notDeepEqual(SCORE.cues.together, SCORE.cues.won)
})

test("the bird sings its tune a note at a time, in its own voice, and stops when it is hushed", () => {
  for (const item of ITEMS.filter((i) => i.shelf === "bird")) {
    assert.ok(Object.hasOwn(BIRDS, item.id), `${item.name} has a voice in the score`)
    const { sound, told } = listening()
    sound.begin()
    sound.bird = item.id
    const song = makeSong(3, 12)
    const seconds = sound.sing(song, true, 0.2)
    told.length = 0
    let half = 0
    for (let t = 0; t < seconds + 0.1; t += 1 / 60) {
      sound.step(1 / 60, 0.5)
      if (t < seconds / 2) half = told.length
    }
    assert.equal(told.length, song.length)
    assert.ok(half > 0 && half < song.length, "spread over its time")
    assert.ok(told.every((x) => x.startsWith(`${item.id} `)))
    sound.sing(song, false)
    sound.hush()
    told.length = 0
    sound.step(5, 0.5)
    assert.equal(told.length, 0)
  }
})

test("how much is going on is the numbers put in lately; a win is all of it", () => {
  const { sound, levels } = listening()
  sound.begin()
  for (let i = 0; i < 4; i++) sound.put(1)
  sound.step(0.1, 0.25)
  assert.deepEqual(levels, { intensity: 0.5, progress: 0.25 })
  sound.step(40, 0.25)
  assert.equal(levels.intensity, 0)
  sound.score.setMood("won")
  sound.step(0.1, 1)
  assert.deepEqual(levels, { intensity: 1, progress: 1 })
})

test("whoever listens hears all of it, with its pitch and weight, even before the garden begins", () => {
  const { sound, told } = listening()
  const acts: Act[] = []
  const tunes: (Tune | null)[] = []
  const stop = sound.score.listen({ act: (a) => acts.push(a), tune: (t) => tunes.push(t) })
  const song = makeSong(3, 12)
  sound.put(3, 0.75)
  sound.sing(song.slice(0, 2), false)
  sound.grow(song, 2)
  sound.grow(null, 0)
  assert.deepEqual(acts[0], { act: "put", digit: 3, weight: 0.75 })
  assert.equal(acts[1]?.act, "sing")
  assert.equal(tunes[0]?.sung, 2)
  assert.equal(tunes[1], null)
  assert.deepEqual(told, [])
  stop()
  sound.click()
  assert.equal(acts.length, 2)
})
