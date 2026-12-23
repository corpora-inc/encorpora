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

test("no pipe is nobody's: as many pipe lines sound as there are players, and in a round of the tune no two pipes strike together", () => {
  const pipes = Object.entries(s.layers).filter(([, l]) => "voice" in l && (l.voice === "hoot" || l.voice === "pipe")).map(([name]) => name)
  for (const players of [2, 3, 4])
    for (const state of ["play", "close"]) {
      const c = new Conductor(s, 7)
      c.set(feelOf(players, 4))
      c.start(0, state)
      const notes = c.advance(240).flatMap((e) => ("voice" in e && pipes.includes(e.layer) ? [e] : []))
      assert.equal(new Set(notes.map((e) => e.layer)).size, players, `${players} play, ${state}`)
      const times = notes.map((e) => [e.time, e.layer] as const).sort((a, b) => a[0] - b[0])
      const together = times.filter(([at, layer], i) => i > 0 && layer !== times[i - 1]?.[1] && at - (times[i - 1]?.[0] ?? 0) < 0.06).length
      assert.ok(together / times.length < 0.03, `${together} of ${times.length} struck together`)
      // Nobody is drowned: each is heard often enough to be somebody.
      for (const name of new Set(notes.map((e) => e.layer))) assert.ok(notes.filter((e) => e.layer === name).length >= notes.length / (players * 3), name)
    }
  // And nobody's is louder than another's.
  const levels = PIPES.map((name) => (s.layers[name] as { level?: number }).level ?? 0)
  assert.ok(Math.max(...levels) - Math.min(...levels) <= 2, String(levels))
})

test("the child's string is nobody else's", () => {
  const voice = s.sounds["lay"]?.voice
  assert.ok(Object.values(s.layers).every((l) => l.part === "groove" || l.voice !== voice))
  assert.notEqual(s.sounds["owls"]?.voice, voice)
})
