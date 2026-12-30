import assert from "node:assert/strict"
import { test } from "node:test"

import { DOINGS, emptyGarden, flowersToThing, gardenOf, isLoved, LOVES, lovedCount, outToday, propKnown, setOut, THINGS, thingsFor, whereIs, LANDMARKS, landmarksBetween } from "./garden.ts"
import { FOLK } from "./pictures.ts"

test("every family loves one thing, and no two the same: all twenty can be pleased at once", () => {
  assert.equal(new Set(Object.values(LOVES)).size, FOLK.length)
  let garden = emptyGarden()
  FOLK.forEach((who, i) => {
    garden = setOut(garden, i, THINGS.indexOf(LOVES[who]))
  })
  assert.equal(lovedCount(garden), FOLK.length)
})

test("a garden has two places; a third thing takes the older one's; there is one of each thing", () => {
  let g = setOut(setOut(emptyGarden(), 4, 0), 4, 1)
  assert.deepEqual(gardenOf(g, 4), [0, 1])
  g = setOut(g, 4, 2)
  assert.deepEqual(gardenOf(g, 4), [1, 2])
  assert.equal(whereIs(g, 0), null)
  g = setOut(g, 7, 2)
  assert.deepEqual([gardenOf(g, 4), gardenOf(g, 7)], [[1, null], [2, null]])
  g = setOut(g, 7, 2)
  assert.equal(whereIs(g, 2), null, "tapped where it stands, it is taken in")
  assert.equal(isLoved(g, 4), false)
})

test("things come one at a time, a few errands apart, until all are here", () => {
  let last = 0
  for (let done = 0; done < 500; done++) {
    const have = thingsFor(done)
    assert.ok(have === last || have === last + 1)
    const wait = flowersToThing(done)
    if (wait !== null) assert.equal(thingsFor(done + wait), have + 1)
    last = have
  }
  assert.equal(last, THINGS.length)
})

test("a few are out each day, others the next, and no one goes in because someone moved in", () => {
  assert.ok(DOINGS.every((d) => propKnown(d.prop)))
  const all = FOLK.map(() => 1)
  const seen = new Set<string>()
  for (let i = 1; i <= 28; i++) {
    const day = `2027-02-${String(i).padStart(2, "0")}`
    const out = outToday(day, all)
    assert.equal(out.size, 4)
    assert.deepEqual([...outToday(day, all)], [...out])
    seen.add([...out.keys()].sort().join())
    const few = all.map((_, k) => (out.has(k) ? 1 : 0))
    assert.ok([...outToday(day, few).keys()].every((k) => out.has(k)))
  }
  assert.ok(seen.size > 24)
  assert.equal(outToday("2027-02-01", FOLK.map(() => 0)).size, 0)
})

test("places beside the walk: further and further apart, each passed for the first time once", () => {
  for (const [i, l] of LANDMARKS.entries()) assert.ok(i === 0 || l.at > (LANDMARKS[i - 1]?.at ?? 0), l.name)
  assert.equal(new Set(LANDMARKS.map((l) => l.thing)).size, LANDMARKS.length)
  assert.deepEqual(landmarksBetween(5, 12).map((l) => l.at), [12])
  assert.deepEqual(landmarksBetween(12, 12), [])
  // Pair by pair, as in play, none is missed and none comes twice.
  let told = 0
  for (let pairs = 1; pairs <= 300; pairs++) told += landmarksBetween(pairs - 1, pairs).length
  assert.equal(told, LANDMARKS.length)
})
