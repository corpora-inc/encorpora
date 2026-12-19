// The save: anything from the host is read safely; two devices merge kindly.

import assert from "node:assert/strict"
import { test } from "node:test"

import { emptySave, fitSave, learn, learnedMoves, MAX_HEADS, mergeSaves, readSave } from "./save.ts"

test("nothing, or nonsense, reads as a new save", () => {
  for (const data of [null, undefined, 3, "x", [], { best: "lots", missions: "no", own: [1, 2] }]) {
    const s = readSave(data)
    assert.equal(s.best, 0)
    assert.equal(s.missions.length, 3)
    assert.deepEqual(s.own, [])
  }
})

test("numbers are clamped and unknown skus and fields dropped", () => {
  const s = readSave({ best: -5, heads: 99, learned: 255, own: ["paper-sky", "paper-sky", "free-money"], look: { a: "unicorn", p: "dots", t: "ribbon", l: "dragon" }, pals: -3, extra: true })
  assert.equal(s.best, 0)
  assert.equal(s.heads, MAX_HEADS)
  assert.equal(s.learned, 7, "clamped to the moves there are")
  assert.deepEqual(s.own, ["paper-sky"])
  assert.equal(s.look.a, "fox")
  assert.equal(s.look.p, "dots")
  assert.equal(s.look.l, "none", "an unknown pal is no pal")
  assert.equal(s.pals, 0)
  assert.ok(!("extra" in fitSave(s)))
})

test("a save survives a round trip through JSON", () => {
  const s = emptySave()
  s.best = 1234
  s.far = 900
  s.stars = 321
  s.own.push("trail-petals")
  s.pals = 9
  s.look.l = "bird"
  s.missions[1] = { k: "ducks", t: 6, p: 0, d: false }
  learn(s, "slide")
  const back = readSave(JSON.parse(JSON.stringify(s)))
  assert.deepEqual(back, fitSave(s))
  assert.equal(back.pals, 9)
  assert.equal(back.look.l, "bird")
  assert.deepEqual(learnedMoves(back), ["slide"])
})

test("a move is learned once", () => {
  const s = emptySave()
  assert.equal(learn(s, "jump"), true)
  assert.equal(learn(s, "jump"), false)
  learn(s, "lane")
  assert.deepEqual(learnedMoves(s).sort(), ["jump", "lane"])
})

test("two devices: the best of each record, every purchase, every move", () => {
  const a = emptySave()
  a.best = 500
  a.stars = 100
  a.own = ["paper-sky"]
  a.learned = 1
  a.done = 2
  a.pals = 7
  const b = emptySave()
  b.best = 300
  b.stars = 900
  b.own = ["trail-confetti"]
  b.learned = 4
  b.done = 5
  b.missions = [
    { k: "near", t: 3, p: 0, d: false },
    { k: "roof", t: 60, p: 0, d: false },
    { k: "carts", t: 3, p: 0, d: false },
  ]
  const m = mergeSaves(a, b)
  assert.equal(m.best, 500)
  assert.equal(m.stars, 900)
  assert.deepEqual(m.own.sort(), ["paper-sky", "trail-confetti"])
  assert.equal(m.learned, 5)
  assert.equal(m.pals, 7, "pal pieces: the most found")
  assert.equal(m.missions[0]?.k, "near", "missions from the one further along")
})
