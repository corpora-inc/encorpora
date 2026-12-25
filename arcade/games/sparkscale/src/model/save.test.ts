// The save: written small, read back whole, anything unreadable dropped, two
// devices' saves merged without losing a collection.

import assert from "node:assert/strict"
import { test } from "node:test"

import { fullSave } from "../../tools/full-save.ts"
import { earnedForScales, leastScales, moveEarned } from "./economy.ts"
import { emptySave, mergeSaves, readSave, SAVE_VERSION, writeSave } from "./save.ts"
import { goalProgress, goalText } from "./goals.ts"
import { canMove, move, moveChoices, rates, startSession, tick } from "./state.ts"

const LIMIT = 32 * 1024

test("a save is written and read back the same", () => {
  const save = emptySave(42)
  const s = save.state
  s.run.lv = [30, 20, 10, 0, 0]
  s.run.ot = [9, 8, 7, 0, 0]
  s.run.gl = [3, 0, 0]
  s.run.gf = [0.4567, 0, 0]
  s.run.pearls = 123_456
  s.run.earned = earnedForScales(0, 5)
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
    s.run.earned = moveEarned(s.mountain, s.run.toll) * 1.01
    move(s, "")
  }
  for (const id of ["ember", "moss", "sand", "coral", "frost", "storm", "night", "bloom", "cloud", "star", "golden", "granny", "snowball", "moon", "prince", "crystal", "rainbow", "thunder"]) s.book[id] = 1e12 / 7
  s.run.lv = [1e5, 1e5, 1e5, 1e5, 1e5]
  save.own = Array.from({ length: 12 }, (_, i) => `sku-${i}`)
  const size = JSON.stringify(writeSave(save, Date.now())).length
  assert.ok(size < LIMIT / 4, `${size} bytes`)
})

test("a full save: every field away from a new child's, far under the host's limit, and read back whole", () => {
  const full = fullSave()
  const size = JSON.stringify(full).length
  if (process.env["TABLE"]) console.log(`a full save is ${size} bytes of ${LIMIT}`)
  // An eighth of what the host keeps, however far a child goes.
  assert.ok(size < LIMIT / 8, `${size} bytes`)
  const back = readSave(JSON.parse(JSON.stringify(full)))
  assert.deepEqual(writeSave(back, full.t), full)
  const blank = writeSave(emptySave(1), 0)
  for (const [key, value] of Object.entries(full.state)) if (key !== "v" && key !== "festival" && key !== "fireworks") assert.notDeepEqual(value, blank.state[key as keyof typeof blank.state], key)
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
  // The brushes are slower work since the third version: a line from before is given the otters it needs.
  assert.deepEqual(s.run.ot, [2, 6, 0, 0, 0])
  assert.deepEqual(s.run.gl, [0, 0, 0])
  assert.ok((s.run.gf[0] as number) < 1)
  assert.equal(s.run.pearls, 0)
  assert.deepEqual(s.nests, ["moss", "", "", ""])
  assert.equal(s.book["nope"], undefined)
  assert.equal(s.visitor, null, "a common dragon is not a visitor")
  assert.deepEqual(s.charms, { soap: 2 })
})

test("a goal half done is still half done at the next visit, and goals all done make way for new ones", () => {
  const save = emptySave(8)
  startSession(save.state)
  tick(save.state, 0.1, { taps: 12 })
  const goal = save.state.goals[0]
  assert.ok(goal)
  assert.equal(goalText(goal), "Splash 20 times")
  const back = readSave(JSON.parse(JSON.stringify(writeSave(save, 1))))
  startSession(back.state)
  assert.deepEqual(back.state.goals, save.state.goals)
  assert.deepEqual(goalProgress(back.state, back.state.goals[0] as typeof goal), { have: 12, need: 20 })
  // Eight more, and it is done.
  tick(back.state, 0.1, { taps: 8 })
  assert.ok(back.state.goals[0]?.done)
  for (const g of back.state.goals) g.done = true
  const fresh = readSave(JSON.parse(JSON.stringify(writeSave(back, 1))))
  startSession(fresh.state)
  assert.equal(fresh.state.goals.length, 3)
  assert.ok(fresh.state.goals.every((g) => !g.done))
  // Goals that make no sense are dropped, never thrown on.
  const odd = readSave({ v: 3, state: { counts: { taps: "x" }, goals: [{ kind: "open", at: 99, target: 1 }, null, 7] } })
  assert.deepEqual(odd.state.goals, [])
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

test("of two devices on one mountain the one that has earned more leads, however far the mountain", () => {
  for (const mountain of [0, 1, 40]) {
    const [stale, played] = [emptySave(1), emptySave(1)]
    stale.state.mountain = played.state.mountain = mountain
    stale.state.life.earned = 1e6
    played.state.life.earned = 1.01e6
    stale.state.run.lv[0] = 10
    played.state.run.lv[0] = 50
    assert.equal(mergeSaves(stale, played).state.run.lv[0], 50, `mountain ${mountain}`)
    assert.equal(mergeSaves(played, stale).state.run.lv[0], 50, `mountain ${mountain}`)
  }
})

test("golden scales are never lost: a place saved on any of the first sixty mountains pays the same when it is opened again", () => {
  const save = emptySave(3)
  let s = save.state
  for (let m = 1; m <= 60; m++) {
    s.run.earned = moveEarned(s.mountain, s.run.toll) * 1.01
    assert.ok(canMove(s), `mountain ${m}`)
    assert.ok(move(s, moveChoices(s)[0]?.id ?? ""))
    s.run.ot[0] = 3
    const before = rates(s)
    const back = readSave(JSON.parse(JSON.stringify(writeSave(save, 1)))).state
    assert.equal(back.scales, s.scales, `scales on mountain ${m}`)
    assert.ok(Math.abs(rates(back).perDragon / before.perDragon - 1) < 1e-9, `pay on mountain ${m}`)
    assert.ok(Math.abs(back.run.toll / s.run.toll - 1) < 1e-9)
    save.state = back
    s = back
  }
})

test("a save from the first version loads whole: scales an old cap took are given back, and a place grown far can move on", () => {
  // As version 1 wrote it after the twelfth mountain: scales cut to 1e15, no toll, no Sleeper.
  const old = { v: 1, t: 5, state: { v: 1, mountain: 15, scales: 1e15, charms: { soap: 3 }, book: { ember: 9e7 }, nests: ["ember"], run: { pearls: 1e40, earned: 1e62, lv: [311, 292, 283, 270, 263], ot: [72, 72, 72, 72, 72], gl: [5, 0, 0], wl: [40, 30, 0, 0, 0, 0, 0, 0, 0] } } }
  const s = readSave(old).state
  assert.equal(s.mountain, 15)
  assert.equal(s.scales, leastScales(15))
  assert.deepEqual(s.run.lv, [311, 292, 283, 270, 263])
  assert.equal(s.run.pearls, 1e40)
  assert.equal(s.great, 0)
  assert.ok(canMove(s), "a mountain already lived in for long is ready to leave")
  assert.ok(move(s, moveChoices(s)[0]?.id ?? ""))
  // And the next is on the new prices: a first level within reach, not all of them.
  tick(s, 30)
  assert.ok(s.run.pearls > 0)
})

test("a save with absurd numbers never breaks the sums", () => {
  for (const state of [{ mountain: 100_000 }, { mountain: 300, scales: 1e300, run: { ot: [9], pearls: 1e308 } }, { mountain: 80, run: { lv: [99_999, 99_999], ot: [99_999, 99_999] } }]) {
    const s = readSave({ v: 2, t: 1, state }).state
    for (let i = 0; i < 40; i++) tick(s, 0.5, { taps: 1 })
    assert.ok(Number.isFinite(s.run.pearls) && Number.isFinite(rates(s).average), JSON.stringify(state))
  }
})
