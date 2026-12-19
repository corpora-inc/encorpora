// The save: written small, read back whole, anything unreadable dropped, two
// devices' saves merged without losing a collection.

import assert from "node:assert/strict"
import { test } from "node:test"

import { earnedForScales } from "./economy.ts"
import { emptySave, mergeSaves, readSave, SAVE_VERSION, writeSave } from "./save.ts"
import { move, rates, tick } from "./state.ts"

const LIMIT = 32 * 1024

test("a save is written and read back the same", () => {
  const save = emptySave(42)
  const s = save.state
  s.run.lv = [30, 20, 10, 0, 0]
  s.run.ot = [9, 8, 7, 0, 0]
  s.run.gl = [3, 0, 0]
  s.run.gf = [0.4567, 0, 0]
  s.run.pearls = 123_456
  s.run.earned = earnedForScales(5)
  s.book["ember"] = 12.345
  s.book["golden"] = 1
  move(s, "soap")
  s.nests = ["golden"]
  save.own = ["roof-cherry"]
  save.decor.roof = "cherry"
  save.seen = 5
  const written = writeSave(save, 1_700_000_000_000)
  assert.equal(written.v, SAVE_VERSION)
  assert.equal(written.t, 1_700_000_000_000)
  const back = readSave(JSON.parse(JSON.stringify(written)))
  assert.equal(back.state.mountain, 1)
  assert.equal(back.state.scales, 5)
  assert.equal(back.state.charms["soap"], 1)
  assert.deepEqual(back.state.nests, ["golden"])
  assert.equal(back.state.book["ember"], 12.35)
  assert.deepEqual(back.own, ["roof-cherry"])
  assert.equal(back.decor.roof, "cherry")
  assert.equal(back.seen, 5)
  assert.equal(back.t, 1_700_000_000_000)
})

test("a save stays far under the host's limit, even late in the game", () => {
  const save = emptySave(1)
  const s = save.state
  for (let i = 0; i < 40; i++) {
    s.run.earned = earnedForScales(Math.max(3, s.scales * 2))
    move(s, "")
  }
  for (const id of ["ember", "moss", "sand", "coral", "frost", "storm", "night", "bloom", "cloud", "star", "golden", "granny", "snowball", "moon", "prince", "crystal", "rainbow", "thunder"]) s.book[id] = 1e12 / 7
  s.run.lv = [1e5, 1e5, 1e5, 1e5, 1e5]
  save.own = Array.from({ length: 12 }, (_, i) => `sku-${i}`)
  const size = JSON.stringify(writeSave(save, Date.now())).length
  assert.ok(size < LIMIT / 4, `${size} bytes`)
})

test("anything unreadable is dropped, never thrown on", () => {
  for (const junk of [null, 7, "x", [], { state: 3 }, { state: { run: { lv: "no" } } }, { t: -5, state: { mountain: Number.NaN } }]) {
    const save = readSave(junk)
    assert.equal(save.state.run.lv[0], 1, "the Soak Pool is always open")
    assert.ok(save.t >= 0)
    assert.equal(save.state.mountain, 0)
  }
})

test("a damaged save is mended: stations in order, friends only once and only met, rare visitors only", () => {
  const save = readSave({
    v: 1,
    t: 5,
    state: {
      run: { lv: [0, 5, 0, 7, 0], ot: [2, 3, 4, 5, 6], gl: [0, 4, 0], gf: [5, 0, 0], pearls: -9 },
      nests: ["moss", "moss", "golden", "dragonx"],
      book: { moss: 3, nope: 4 },
      visitor: { species: "ember" },
      charms: { soap: 2, fake: 9 },
    },
  })
  const s = save.state
  assert.deepEqual(s.run.lv, [1, 5, 0, 0, 0])
  assert.deepEqual(s.run.ot, [2, 3, 0, 0, 0])
  assert.deepEqual(s.run.gl, [0, 0, 0])
  assert.ok((s.run.gf[0] as number) < 1)
  assert.equal(s.run.pearls, 0)
  assert.deepEqual(s.nests, ["moss", "", "", ""])
  assert.equal(s.book["nope"], undefined)
  assert.equal(s.visitor, null, "a common dragon is not a visitor")
  assert.deepEqual(s.charms, { soap: 2 })
})

test("a save from another version reads what it knows and plays on", () => {
  // An older save without most fields, and a newer one with fields this build does not know.
  const older = readSave({ v: 0, state: { run: { pearls: 50, lv: [3] }, mountain: 2 } })
  assert.equal(older.state.run.pearls, 50)
  assert.equal(older.state.mountain, 2)
  const newer = readSave({ v: 9, t: 10, extra: { a: 1 }, state: { run: { pearls: 9, lv: [4, 1] }, future: true }, decor: { roof: "jade", lantern: "paper", pip: "teal", hat: "x" } })
  assert.equal(newer.state.run.lv[1], 1)
  assert.equal(newer.decor.roof, "jade")
  tick(newer.state, 1, {}, rates(newer.state))
})

test("two devices' saves merge to the further place with both collections", () => {
  const a = emptySave(1)
  const b = emptySave(2)
  a.state.mountain = 3
  a.state.book["moss"] = 10
  a.own = ["roof-jade"]
  a.decor.pip = "rose"
  a.state.scales = 30
  a.state.charms = { soap: 2 }
  b.state.mountain = 1
  b.state.scales = 3
  b.state.charms = { paws: 1 }
  b.state.book["golden"] = 2
  b.state.life.goals = 40
  b.own = ["pip-sun"]
  b.seen = 4
  b.t = 99
  const m = mergeSaves(a, b)
  assert.equal(m.state.mountain, 3)
  assert.equal(m.state.scales, 30)
  assert.deepEqual(m.state.charms, { soap: 2 }, "one move gives one charm: they come with the place that leads")
  assert.equal(m.state.book["moss"], 10)
  assert.equal(m.state.book["golden"], 2)
  assert.equal(m.state.life.goals, 40)
  assert.deepEqual([...m.own].sort(), ["pip-sun", "roof-jade"])
  assert.equal(m.seen, 4)
  assert.equal(m.decor.pip, "rose")
  assert.equal(m.t, 99)
})
