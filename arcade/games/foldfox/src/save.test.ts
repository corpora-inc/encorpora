// The save: anything from the host is read safely; two devices merge kindly.

import assert from "node:assert/strict"
import { test } from "node:test"

import { emptySave, fitSave, joinSaves, learn, learnedMoves, MAX_HEADS, mergeSaves, readSave } from "./save.ts"
import { ALL_PIECES, keyOf, SKUS } from "./wardrobe.ts"

test("nothing, or nonsense, reads as a new save", () => {
  for (const data of [null, undefined, 3, "x", [], { best: "lots", missions: "no", own: [1, 2] }]) {
    const s = readSave(data)
    assert.equal(s.best, 0)
    assert.equal(s.missions.length, 3)
    assert.deepEqual(s.own, [])
  }
})

test("numbers are clamped and unknown skus and fields dropped", () => {
  const s = readSave({ v: 2, best: -5, heads: 99, learned: 255, own: ["paper-sky", "paper-sky", "free-money"], look: { a: "unicorn", p: "dots", t: "ribbon", l: "dragon" }, pals: -3, extra: true })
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

test("a save from the first version loads: everything earned is kept, whatever the terms are now", () => {
  const old = {
    v: 1,
    best: 9000,
    far: 1200,
    stars: 1400,
    runs: 40,
    rank: 5,
    done: 15,
    ms: 20,
    missions: [
      { k: "streak", t: 90, p: 0, d: false },
      { k: "distance", t: 1000, p: 0, d: false },
      { k: "biome", t: 2, p: 0, d: false },
    ],
    look: { a: "bunny", p: "stripes", t: "petals", l: "bird" },
    own: ["animal-tiger"],
    heads: 1,
    learned: 7,
    planes: 9,
    biome: 1,
    pals: 9,
  }
  const s = readSave(old)
  for (const key of ["animals:frog", "animals:bunny", "papers:sky", "papers:mint", "papers:dots", "papers:stripes", "trails:confetti", "trails:petals", "pals:butterfly", "pals:bird"]) assert.ok(s.got.includes(key), key)
  assert.ok(!s.got.includes("animals:penguin"))
  assert.deepEqual([s.best, s.stars, s.rank, s.done, s.pals, s.heads, s.learned], [9000, 1400, 5, 15, 9, 1, 7])
  assert.deepEqual(s.look, old.look)
  assert.deepEqual(s.own, ["animal-tiger"])
  assert.ok(s.missions[0] && s.missions[0].t <= 12, "a row of stars in reach")
  assert.equal(s.seen, 0b11, "both lands reached are known")
  assert.ok(s.total > 5000 && s.typ > 100)
  const again = readSave(JSON.parse(JSON.stringify({ ...s, v: 2 })))
  assert.deepEqual(again, fitSave(s), "and the next load changes nothing")
})

test("two devices: earned pieces and lands of both", () => {
  const a = { ...emptySave(), got: ["papers:sky"], seen: 3, total: 100 }
  const b = { ...emptySave(), got: ["trails:confetti"], seen: 5, total: 900 }
  const m = mergeSaves(a, b)
  assert.deepEqual(m.got.sort(), ["papers:sky", "trails:confetti"])
  assert.equal(m.seen, 7)
  assert.equal(m.total, 900)
})

test("a full save stays small", () => {
  const s = emptySave()
  s.got = ALL_PIECES.map(keyOf)
  s.own = [...SKUS]
  assert.ok(JSON.stringify(fitSave(s)).length < 4000)
})

test("a prize a newer game gave is kept by a page that does not know it, and is not shown there", () => {
  const s = readSave({ ...emptySave(), runs: 40, got: ["papers:sky", "papers:from-tomorrow", "nonsense", 7, "papers:<b>"], tell: ["papers:from-tomorrow"] })
  assert.deepEqual(s.got, ["papers:sky", "papers:from-tomorrow"])
  assert.deepEqual(s.tell, [])
  assert.ok(fitSave(s).got.includes("papers:from-tomorrow"), "stored again whole")
})

test("however many strange names a save holds, a prize this page knows is never pushed out", () => {
  const strange = Array.from({ length: 300 }, (_, i) => `papers:strange-${i}`)
  const s = readSave({ ...emptySave(), got: [...strange, "papers:picnic"] })
  assert.ok(s.got.includes("papers:picnic") && s.got.length <= 61, `${s.got.length}`)
})

test("two devices that each met something new and waited since keep the longer wait", () => {
  const base = { ...emptySave(), quiet: 4, still: 160, got: ["papers:sky"] }
  const mine = { ...base, got: ["papers:sky", "papers:picnic"], quiet: 2, still: 100 }
  const theirs = { ...base, got: ["papers:sky", "papers:picnic"], quiet: 3, still: 120 }
  const both = joinSaves(base, mine, theirs)
  assert.deepEqual([both.quiet, both.still], [3, 120])
  // With nothing new on either, the waits add up.
  const more = joinSaves(base, { ...base, quiet: 5, still: 200 }, { ...base, quiet: 6, still: 230 })
  assert.deepEqual([more.quiet, more.still], [7, 270])
})
