// Children with no thought in it, against children who try to remember. The
// daisies are what a hill pays.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, playChildren, type Table, thinkingPays } from "../../../../parts/children/index.ts"
import { GRACE } from "./game.ts"
import { daisiesFor, dealt, type Hill, HILLS, MOON_HILLS } from "./hills.ts"
import { hillPlay, TRICKS } from "./mindless.ts"
import { CHILDREN, playAlone } from "./players.ts"

const over = (name: string, hills: readonly Hill[], games: number): Table =>
  playChildren({
    name,
    games,
    most: 1500,
    tricks: TRICKS,
    start: (seed) => {
      const { setup } = hills[seed % hills.length] as Hill
      return hillPlay(dealt(setup, seed * 91 + 7), seed, CHILDREN.middle, true)
    },
  })
const got = (t: Table, child: string) => t.rows.find((r) => r.child === child)?.rewards ?? Number.NaN

test("remembering pays: no trick without a memory comes near a child who tries, on any part of the hills; nor does waking Nod for every door", () => {
  for (const [name, hills, games, by] of [
    ["Dandelion Down", HILLS.slice(0, 8), 320, 0.8],
    ["The near worlds", HILLS.slice(8, 48), 320, 1.3],
    ["The far worlds", HILLS.slice(48), 160, 1.3],
    ["By moonlight", MOON_HILLS, 256, 1.2],
  ] as const) {
    const t = over(name, hills, games)
    thinkingPays(t, { by, measure: "rewards" })
    hintDoesNotPlay(t, { below: 0.8, measure: "rewards" })
  }
})

test("nor does a new door each time Nod says so, nor the first few doors, come up to a careless child", () => {
  const t = over("Bramble Bank to Muddle Moor", HILLS.slice(8, 48), 640)
  for (const trick of ["a new one when told", "a few doors", "one with all"]) assert.ok(got(t, trick) < got(t, "careless") - 0.25, `${trick}: ${got(t, trick)}, careless ${got(t, "careless")}`)
})

test("a child who forgets is hardly ever charged for the same doors: under one hill in a hundred loses a daisy by it", () => {
  for (const hills of [HILLS.slice(0, 8), HILLS.slice(8, 48)]) {
    let lost = 0
    let n = 0
    for (const h of hills) {
      for (let i = 0; i < 100; i++) {
        const g = playAlone(dealt(h.setup, i * 91 + 7), CHILDREN.young, i)
        n += 1
        if (daisiesFor(g.setup, g.slips) < daisiesFor(g.setup, g.slips - Math.max(0, g.told - GRACE))) lost += 1
      }
    }
    assert.ok(lost / n < 0.01, `${lost} of ${n}`)
  }
})

test("knocking on the same two doors, and taking what the wind holds open, wins one daisy and no more", () => {
  assert.ok(got(over("every hill by day", HILLS, 640), "same two doors") < 1.1)
})

test("the first hills are kind: a careless child wins most of their daisies, and a young one is not made to pay for it", () => {
  firstIsKind(over("Good Morning to Four Up, Two Down", HILLS.slice(0, 3), 150), { least: 2.4, measure: "rewards" })
  const young = (hills: readonly Hill[]) => {
    let n = 0
    for (const h of hills) for (let i = 0; i < 60; i++) n += daisiesFor(h.setup, playAlone(dealt(h.setup, i * 91 + 7), CHILDREN.young, i).slips)
    return n / (hills.length * 60)
  }
  // 1.70 and 1.12 before opening the same doors again cost anything.
  const [first, near] = [young(HILLS.slice(0, 8)), young(HILLS.slice(8, 48))]
  assert.ok(first > 1.64, `${first}`)
  assert.ok(near > 1.09, `${near}`)
})
