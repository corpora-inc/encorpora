import assert from "node:assert/strict"
import { test } from "node:test"

import { moved } from "./compose.ts"
import { chords, type Move, phrase, plan } from "./notation.ts"

test("a phrase", () => {
  const p = phrase("/2 0! 1?:3 . c2'~ | 0+3*:4")
  assert.equal(p.length, 13)
  assert.deepEqual(p.bars, [9])
  assert.deepEqual(p.notes.map((n) => [n.at, n.len, n.weight, n.slide, n.grace]), [[0, 2, 1, false, false], [2, 3, -1, false, false], [7, 2, 0, true, false], [9, 4, 0, false, true]].map((x) => x))
  assert.deepEqual(p.notes[2]?.pitches, [{ of: "chord", n: 2, up: 1 }])
  assert.equal(p.notes[3]?.pitches.length, 2)
  assert.equal(phrase("0:4/3").length, 4 / 3)
  assert.throws(() => phrase("0 x 1"), /"x"/)
})

test("chords", () => {
  const c = chords("0 | -2^7 4sus | % | [0,3,7]/0 | 1^9/4 | 4o")
  assert.equal(c.length, 6)
  assert.deepEqual(c[0], [{ steps: [0, 2, 4], bass: 0 }])
  assert.deepEqual(c[1], [{ steps: [-2, 0, 2, 4], bass: -2 }, { steps: [4, 7, 8], bass: 4 }])
  assert.equal(c[2], c[1])
  assert.deepEqual(c[4], [{ steps: [1, 3, 5, 7, 9], bass: 4 }])
  assert.throws(() => chords("% | 0"), /no bar before/)
  assert.throws(() => chords("0 | Am7"), /"Am7"/)
})

test("a plan, and what each move does to a motif", () => {
  const items = plan("call . call+2|~call reply' ...")
  assert.deepEqual(items.map((i) => ("rest" in i ? i.rest : i.choices.length)), [1, 1, 2, 1, 3])
  const p = phrase("0:2 1:1 2:1")
  const steps = (text: string) => moved(p, ((plan(text)[0] as { choices: Move[] }).choices[0] as Move)).notes.map((n) => [n.at, n.n[0]?.n, n.len])
  assert.deepEqual(steps("call+2"), [[0, 2, 2], [2, 3, 1], [3, 4, 1]])
  assert.deepEqual(steps("~call"), [[0, 0, 2], [2, -1, 1], [3, -2, 1]])
  assert.deepEqual(steps("<call"), [[0, 2, 1], [1, 1, 1], [2, 0, 2]])
  assert.deepEqual(steps("call*2"), [[0, 0, 4], [4, 1, 2], [6, 2, 2]])
  assert.deepEqual(steps("call%"), [[0, 0, 2]])
  assert.deepEqual(steps("~call%-1"), [[0, -1, 2]])
  assert.throws(() => plan("call Reply"), /Reply/)
})
