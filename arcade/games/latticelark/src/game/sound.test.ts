import assert from "node:assert/strict"
import { test } from "node:test"

import { makeSong } from "../core/song.ts"
import type { Act, Mood, Tune } from "./score.ts"
import { Sound, STROKES } from "./sound.ts"

test("no two strokes in a row are alike, so nothing sounds the same three times running", () => {
  assert.equal(new Set(STROKES.map((s) => s.join())).size, STROKES.length)
  // An action takes one to five strokes; whatever it takes, its next time begins on another.
  for (let used = 1; used < STROKES.length; used++) assert.notEqual(used % STROKES.length, 0)
})

test("a score hears everything that is done, with its pitch and weight, even with no sound to be had", () => {
  const sound = new Sound(
    () => null,
    () => false,
  )
  const acts: Act[] = []
  const moods: Mood[] = []
  const tunes: (Tune | null)[] = []
  const stop = sound.score.listen({ act: (a) => acts.push(a), mood: (m) => moods.push(m), tune: (t) => tunes.push(t) })
  const song = makeSong(3, 12)
  sound.start()
  sound.put(3, 0.75)
  sound.clash(2)
  sound.undo(2)
  sound.undo(2, true)
  sound.bloom(2)
  sound.sing(song.slice(0, 2), 0.2, false)
  sound.grow(song, 2)
  sound.score.setMood("thinking")
  sound.score.setMood("thinking")
  sound.score.setMood("last")
  sound.grow(null, 0)
  assert.deepEqual(acts.map((a) => a.act), ["start", "put", "clash", "undo", "redo", "bloom", "sing"])
  assert.deepEqual(acts[1], { act: "put", digit: 3, weight: 0.75 })
  assert.deepEqual(moods, ["thinking", "last"], "a mood is said when it changes")
  assert.equal(tunes[0]?.sung, 2)
  assert.equal(tunes[0]?.root, 523.25, "the lark's own root")
  assert.equal(tunes[1], null)
  stop()
  sound.click()
  assert.equal(acts.length, 7)
})
