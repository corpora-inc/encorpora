// That the music does what it is said to. The score itself is held by
// arcade/parts/music/scores.test.ts.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Conductor } from "../../../../parts/music/conductor.ts"
import type { ScoreSpec } from "../../../../parts/music/score.ts"
import { SCORE } from "../../../../parts/music/scores/eightowl.ts"
import { feelOf } from "./sound.ts"

const s: ScoreSpec = SCORE
const PIPES = ["first", "second", "third", "fourth"]

test("a pipe for each at the table: two, three or four, however few cards are left", () => {
  for (const players of [2, 3, 4])
    for (const fewest of [7, 5, 3, 1])
      for (const state of ["play", "close"]) {
        const c = new Conductor(s, 3)
        c.set(feelOf(players, fewest))
        c.start(0, state)
        const heard = new Set(c.advance(150).flatMap((e) => ("voice" in e ? [e.layer] : [])))
        assert.deepEqual(PIPES.filter((p) => heard.has(p)), PIPES.slice(0, players), `${players} play, ${fewest} left, ${state}`)
      }
})

test("the child's string is nobody else's", () => {
  const voice = s.sounds["lay"]?.voice
  assert.ok(Object.values(s.layers).every((l) => l.part === "groove" || l.voice !== voice))
  assert.notEqual(s.sounds["owls"]?.voice, voice)
})
