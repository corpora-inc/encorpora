// What a child finds new, for one who only taps Play, and how each kind of child fares.

import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults } from "../../../parts/career/index.ts"
import { visits } from "./career.ts"
import { CHILDREN } from "./core/mind.ts"
import { PLANTS, plantAt } from "./core/plants.ts"

test("something new in each of the first ten visits, and never ten without, for all three", async () => {
  for (const [name, child] of Object.entries(CHILDREN)) {
    const { career } = await visits(60, child)
    assert.deepEqual(careerFaults(career), [], name)
  }
})

test("and it goes on past the fiftieth: never ten without, to the ninetieth", async () => {
  const { career } = await visits(90, CHILDREN.middling)
  let dry = 0
  for (const s of career.sessions) {
    dry = s.new.length > 0 ? 0 : dry + 1
    assert.ok(dry < 10, `nothing new to session ${s.n}`)
  }
})

test("a careful child keeps more blossoms, and even a careless one is seldom carried", async () => {
  const [careless, middling, careful] = await Promise.all([visits(30, CHILDREN.careless), visits(30, CHILDREN.middling), visits(30, CHILDREN.careful)])
  const three = (v: typeof careless) => v.blooms[2] / v.holes
  assert.ok(three(careful) > three(middling) && three(middling) > three(careless))
  assert.ok(careless.nudges / careless.holes < 0.2, `carried ${careless.nudges} of ${careless.holes}`)
  // Three holes in under two minutes: about nine seconds a stroke, looking and rolling.
  assert.ok((careless.strokes / careless.holes) * 3 * 9 < 120)
})

test("no two plants alike, and each comes later than the last", () => {
  assert.equal(new Set(PLANTS.map((p) => p.id)).size, PLANTS.length)
  assert.equal(new Set(PLANTS.map((p) => `${p.form} ${p.n} ${p.color}`)).size, PLANTS.length)
  for (let k = 1; k < PLANTS.length; k++) assert.ok(plantAt(k) > plantAt(k - 1))
})
