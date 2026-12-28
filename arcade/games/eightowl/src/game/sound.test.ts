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

test("nothing the pipes play comes back: in twenty minutes no passage of eight seconds returns note for note, and no eight notes are heard more than a handful of times", () => {
  for (const players of [2, 3, 4])
    for (const seed of [1, 2]) {
      const c = new Conductor(s, seed)
      c.set(feelOf(players, 4))
      c.start(0, "play")
      const pipes = c.advance(1200).flatMap((e) => ("voice" in e && PIPES.includes(e.layer) ? [e] : [])).sort((a, b) => a.time - b.time)
      // Who, which note, and how long after the one before, to the half step of the bar.
      const said = pipes.map((e, i) => `${e.layer} ${Math.round(1200 * Math.log2((e.freq ?? 1) / s.tonic))} ${Math.round((e.time - (pipes[i - 1]?.time ?? 0)) / 0.135)}`)
      let longest = 0
      // The same run of notes at two places: how far each pair of places goes on alike.
      let before = new Int32Array(said.length + 1)
      for (let i = 1; i <= said.length; i++) {
        const now = new Int32Array(said.length + 1)
        for (let j = i + 1; j <= said.length; j++)
          if (said[i - 1] === said[j - 1]) {
            const run = (before[j - 1] as number) + 1
            now[j] = run
            longest = Math.max(longest, (pipes[i - 1]?.time ?? 0) - (pipes[i - run]?.time ?? 0))
          }
        before = now
      }
      assert.ok(longest <= 8, `${players} play, seed ${seed}: ${longest.toFixed(1)} s come back exactly`)
      const heard = new Map<string, number>()
      for (let i = 0; i + 8 <= said.length; i++) {
        const passage = said.slice(i, i + 8).join()
        heard.set(passage, (heard.get(passage) ?? 0) + 1)
      }
      assert.ok(Math.max(...heard.values()) <= 6, `${players} play, seed ${seed}: eight notes heard ${Math.max(...heard.values())} times`)
    }
})

test("the child's string is nobody else's", () => {
  const voice = s.sounds["lay"]?.voice
  assert.ok(Object.values(s.layers).every((l) => l.part === "groove" || l.voice !== voice))
  assert.notEqual(s.sounds["owls"]?.voice, voice)
})
