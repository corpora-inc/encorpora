// Children with no thought in it, against children who try to remember. The
// daisies are what a hill pays.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, playChildren, type Table, thinkingPays } from "../../../../parts/children/index.ts"
import { GRACE } from "./game.ts"
import { daisiesFor, dealt, gentler, type Hill, HILLS, MOON_HILLS, WORLDS } from "./hills.ts"
import { hillPlay, TRICKS } from "./mindless.ts"
import { CHILDREN, playAlone } from "./players.ts"
import { mindOf } from "../../../../parts/children/index.ts"
import { stream } from "../../../../parts/rng/index.ts"
import { findsItLong, emptySave } from "../save.ts"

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

/** The daisies of a hand with no memory, on one deal. */
const trick = (name: string, setup: Hill["setup"], seed: number): number => {
  const mind = (TRICKS[name] as (typeof TRICKS)[string])(stream(seed, name))
  const p = hillPlay(setup, seed, CHILDREN.middle)
  for (let n = 0; p.moves().length > 0 && n < 1500; n++) p.play(mind(p))
  return p.outcome().rewards
}

test("a hill dealt gently shows a young child's trying: two daisies on a third of them or more in every world, and hardly ever for a hand that keeps nothing in mind", () => {
  const youngs: number[] = []
  const ones: number[] = []
  const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length
  const seeds = Array.from({ length: 30 }, (_, i) => i + 1)
  for (const [name, hills] of [...WORLDS.map((w, i) => [w.name, HILLS.slice(i * 8, i * 8 + 8)] as const), ["By moonlight", MOON_HILLS] as const]) {
    const gentle = hills.map((h) => gentler(h.setup)).filter((s) => s.eased)
    const two = (daisies: (s: Hill["setup"], seed: number) => number) => {
      const all = gentle.flatMap((s, k) => seeds.slice(0, name === "By moonlight" ? 8 : 30).map((i) => daisies(dealt(s, i * 911 + k * 13 + 7), i * 97 + k)))
      return { share: all.filter((d) => d > 1).length / all.length, mean: all.reduce((a, b) => a + b, 0) / all.length }
    }
    const young = two((s, i) => daisiesFor(s, playAlone(s, CHILDREN.young, i).slips))
    assert.ok(young.share >= 1 / 3, `${name}: ${young.share}`)
    youngs.push(young.mean)
    for (const hand of Object.keys(TRICKS)) {
      const got = two((s, i) => trick(hand, s, i))
      // One door with all the others keeps that one in mind and comes nearest: held to it over all the worlds, below.
      if (hand === "one with all") {
        ones.push(got.mean)
        continue
      }
      assert.ok(got.mean < young.mean - 0.1, `${name}: ${hand} ${got.mean}, young ${young.mean}`)
      if (hand === "any door" || hand === "same two doors") assert.ok(got.share < 0.14, `${name}: ${hand} ${got.share}`)
    }
  }
  assert.ok(mean(ones) < mean(youngs) - 0.1, `one with all ${mean(ones)}, young ${mean(youngs)}`)
})

test("hill after hill as the game deals them, a young child wins more than one daisy on a third of those past the first world; any door stays at one", () => {
  const climb = (daisies: (s: Hill["setup"], seed: number) => number) => {
    let n = 0
    let more = 0
    for (let child = 1; child <= 16; child++) {
      const save = emptySave()
      for (const h of HILLS.slice(0, 48)) {
        const setup = findsItLong(save, h.index, false) ? gentler(h.setup) : h.setup
        const got = daisies(dealt(setup, child * 977 + h.index * 13), child * 101 + h.index)
        save.day[h.index] = got
        if (h.index >= 8) {
          n += 1
          more += Number(got > 1)
        }
      }
    }
    return more / n
  }
  const young = climb((s, i) => daisiesFor(s, playAlone(s, CHILDREN.young, i).slips))
  // 0.12 before hills were dealt gently for slips as well as doors.
  assert.ok(young > 0.3, `${young}`)
  assert.ok(climb((s, i) => trick("any door", s, i)) < 0.08)
})

test("on the two hills of six doors, who looks at the good morning does as well as one door tried with all the others", () => {
  let careless = 0
  let one = 0
  for (const h of HILLS.slice(0, 2)) {
    for (let i = 1; i <= 400; i++) {
      const setup = dealt(h.setup, i * 91 + 7)
      const mind = mindOf<number>("careless", stream(i, "careless"))
      const p = hillPlay(setup, i, CHILDREN.middle, false, true)
      for (let n = 0; p.moves().length > 0 && n < 1500; n++) p.play(mind(p))
      careless += p.outcome().rewards / 800
      one += trick("one with all", setup, i) / 800
    }
  }
  assert.ok(careless > one, `careless ${careless}, one with all ${one}`)
})
