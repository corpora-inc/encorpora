// The garden: a place for each of the first ten mountains, found for good and
// opened again on each; pools with their own guests; festival nights; the
// wishing well; and the collection's second layer, sparkling kinds.

import assert from "node:assert/strict"
import { test } from "node:test"

import { COMMONS, POOL_GUESTS, SPECIES, sparkleAt, sparkleProgress, sparkling, speciesById } from "./dragons.ts"
import { emptySave, readSave, writeSave } from "./save.ts"
import { buy, catchFirework, collection, greet, makeWish, move, moveChoices, newState, priceOf, purchases, rates, type State, sparklingSpecies, startSession, tick } from "./state.ts"
import { moveEarned } from "./economy.ts"
import { found, foundWings, nextWing, WINGS } from "./wings.ts"

/** A place that has moved `n` times, with three stations going. */
function onMountain(n: number): State {
  const s = newState(11)
  s.mountain = n
  s.run.wl = WINGS.map(() => 0)
  s.run.lv = [40, 30, 20, 0, 0]
  s.run.ot = [10, 10, 10, 0, 0]
  startSession(s)
  return s
}

test("each of the first ten mountains finds one new place, in order, and the move card can name it", () => {
  const ats = WINGS.map((w) => w.at)
  assert.deepEqual(
    ats,
    [...ats].sort((a, b) => a - b),
  )
  assert.equal(new Set(ats).size, WINGS.length, "one place a mountain")
  assert.ok(Math.max(...ats) <= 10)
  for (let m = 0; m <= 10; m++) assert.equal(foundWings(m).length, WINGS.filter((w) => w.at <= m).length)
  assert.equal(nextWing(0)?.id, "tea")
  assert.equal(nextWing(10), null)
})

test("a place can be bought only once found; opening it and levels cost pearls; a move closes it but it stays found", () => {
  const s = onMountain(1)
  const tea = WINGS.findIndex((w) => w.id === "tea")
  assert.equal(priceOf(s, { kind: "wing", wing: tea }), null, "the Tea House is found on the second mountain")
  s.mountain = 2
  const open = priceOf(s, { kind: "wing", wing: tea })
  assert.ok(open !== null && open > 0)
  assert.ok(purchases(s).some((p) => p.id.kind === "wing"), "the garden is among what can be bought")
  s.run.pearls = open
  const before = rates(s).average
  assert.ok(buy(s, { kind: "wing", wing: tea }))
  assert.equal(s.run.wl[tea], 1)
  assert.ok(rates(s).average > before, "tea for the line: dragons tip")
  s.run.pearls = priceOf(s, { kind: "wing", wing: tea }) ?? 0
  assert.ok(buy(s, { kind: "wing", wing: tea }))
  assert.equal(s.run.wl[tea], 2)
  s.run.earned = moveEarned(s.mountain, s.run.toll) * 1.01
  assert.ok(move(s, moveChoices(s)[0]?.id ?? ""))
  assert.equal(s.run.wl[tea], 0, "opened again on each mountain")
  assert.ok(found(WINGS[tea] as (typeof WINGS)[number], s.mountain), "and still found")
})

test("a pool brings its own guests into the book and pays beside the baths", () => {
  const s = onMountain(3)
  const mud = WINGS.findIndex((w) => w.id === "mud")
  s.run.pearls = 1e60
  const before = rates(s)
  for (let i = 0; i < 20; i++) buy(s, { kind: "wing", wing: mud })
  const after = rates(s)
  assert.ok(after.pools > 0 && after.average > before.average)
  for (let i = 0; i < 600; i++) tick(s, 0.5, { taps: 0, geyserTaps: [0, 0, 0], crates: false })
  assert.ok((s.book["bog"] ?? 0) >= 1, "bog dragons come for the mud")
  assert.ok((s.book["puddle"] ?? 0) >= 1)
  assert.equal(s.book["snowpuff"] ?? 0, 0, "snow dragons wait for the Snow Plunge")
})

test("a festival night comes round, rushes the springs, and its fireworks can be caught, each once", () => {
  const s = onMountain(7)
  const fest = WINGS.findIndex((w) => w.kind === "festival")
  s.run.pearls = 1e60
  assert.ok(buy(s, { kind: "wing", wing: fest }))
  assert.equal(catchFirework(s), 0, "no fireworks before the night")
  let started = false
  for (let i = 0; i < 2000 && !started; i++) started = tick(s, 0.25, { taps: 0, geyserTaps: [0, 0, 0], crates: false }).some((e) => e.kind === "festival")
  assert.ok(started)
  assert.ok(s.run.rush > 0, "the night is a rush")
  const fireworks = s.fireworks
  assert.ok(fireworks > 0)
  let caught = 0
  while (catchFirework(s) > 0) caught++
  assert.equal(caught, fireworks)
})

test("the wishing well: a wish brings the kind nearest to sparkling nearer, and pearls when every kind sparkles", () => {
  const s = onMountain(10)
  for (const sp of SPECIES) s.book[sp.id] = 1
  const ember = speciesById("ember")
  assert.ok(ember)
  s.book["ember"] = sparkleAt(ember) * 0.9
  s.wish = true
  const w = makeWish(s)
  assert.equal(w?.kind, "sparkle")
  assert.ok(w?.kind === "sparkle" && w.species === "ember" && w.sparkled)
  assert.ok(sparkling(ember, s.book["ember"] ?? 0))
  assert.equal(makeWish(s), null, "one wish at a time")
  for (const sp of SPECIES) s.book[sp.id] = sparkleAt(sp)
  s.wish = true
  const last = makeWish(s)
  assert.equal(last?.kind, "pearls")
})

test("sparkling: every kind has its mark, the bar moves by the log, and a sparkling kind counts twice in the collection", () => {
  for (const sp of SPECIES) assert.ok(sparkleAt(sp) > 1, sp.id)
  const ember = COMMONS[0]
  assert.ok(ember)
  assert.ok(sparkleProgress(ember, sparkleAt(ember) / 100) > 0.5, "the bar shows growth a child can see")
  assert.equal(sparkleProgress(ember, sparkleAt(ember)), 1)
  const s = onMountain(4)
  s.book["ember"] = 1
  assert.equal(collection(s), 1)
  s.book["ember"] = sparkleAt(ember)
  assert.equal(collection(s), 2)
  assert.deepEqual(
    sparklingSpecies(s).map((sp) => sp.id),
    ["ember"],
  )
  assert.ok(POOL_GUESTS.every((sp) => sp.pool !== undefined && WINGS.some((w) => w.id === sp.pool)))
})

test("a visitor greeted at its mark sparkles", () => {
  const s = onMountain(2)
  const golden = speciesById("golden")
  assert.ok(golden)
  s.book["golden"] = sparkleAt(golden) - 1
  s.visitor = { species: "golden" }
  const g = greet(s)
  assert.ok(g?.sparkled)
})

test("the garden's levels, the festival and the wish are kept in the save, and a place not yet found reads as closed", () => {
  const s = onMountain(5)
  s.run.wl = WINGS.map((_, i) => i + 1)
  s.wish = true
  s.wishIn = 12
  s.festivalIn = 40
  const back = readSave(JSON.parse(JSON.stringify(writeSave({ ...emptySave(), state: s }, 1))))
  assert.ok(back)
  const wl = back.state.run.wl
  WINGS.forEach((w, i) => {
    assert.equal(wl[i], found(w, 5) ? i + 1 : 0, w.id)
  })
  assert.equal(back.state.wish, true)
  assert.equal(back.state.festival, 0, "a night does not carry over")
})
