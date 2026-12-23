// Never canned, and never untrue: a dozen lines or more for each occasion
// whatever happened, none said again until the others that fit have been, and
// every line that praises something said only when it is so.

import assert from "node:assert/strict"
import { test } from "node:test"

import { ANIMALS } from "../wardrobe.ts"
import { allLines, createWords, type Facts, linesFor, noFacts, OCCASIONS } from "./words.ts"

test("every occasion has a dozen lines or more for a run in which nothing happened, all short", () => {
  for (const o of OCCASIONS) {
    for (const { id } of ANIMALS) {
      const lines = linesFor(o, noFacts(id))
      assert.ok(lines.length >= 12, `${o}, as a ${id}: ${lines.length}`)
    }
    assert.equal(new Set(allLines(o)).size, allLines(o).length, o)
    for (const line of allLines(o)) assert.ok(line.length <= 34, line)
  }
})

test("no line comes back until the others that fit have been said, nor twice running", () => {
  const say = createWords()
  for (const o of OCCASIONS) {
    const n = linesFor(o).length
    let last = ""
    for (let round = 0; round < 20; round++) {
      const said = new Set<string>()
      for (let i = 0; i < n; i++) {
        const line = say(o)
        assert.notEqual(line, last)
        last = line
        said.add(line)
      }
      assert.equal(said.size, n, o)
    }
  }
})

/** What must be so for a line with this in it, written apart from the lines themselves. */
const CLAIMS: readonly (readonly [RegExp, (f: Facts) => boolean])[] = [
  [/you folded|folded by|lot of folding/i, (f) => f.folds > 0],
  [/lot of folding/i, (f) => f.folds >= 3],
  [/over everything/i, (f) => f.planes > 0],
  [/little boat/i, (f) => f.smashes > 0],
  [/boing/i, (f) => f.boings > 1],
  [/you made it/i, (f) => f.near > 0],
  [/row of stars/i, (f) => f.streak >= 10],
  [/pockets full|so many stars/i, (f) => f.stars >= 50],
  [/over the hedges/i, (f) => f.hops > 1],
  [/under the arches/i, (f) => f.ducks > 1],
  [/rooftops/i, (f) => f.roof > 10],
  [/new land/i, (f) => f.newLands > 0],
  [/land to land/i, (f) => f.gates > 1],
  [/pal piece/i, (f) => f.pals > 0],
]

test("a line that says what happened is said only when it did", () => {
  let seed = 5
  const chance = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const some = (most: number) => (chance() < 0.5 ? 0 : Math.floor(chance() * most))
  const say = createWords(chance)
  const heard = new Set<string>()
  for (let i = 0; i < 6000; i++) {
    const animal = ANIMALS[Math.floor(chance() * ANIMALS.length)]?.id ?? "fox"
    const f: Facts = { animal, metres: some(2000), stars: some(200), streak: some(40), folds: some(6), smashes: some(9), boings: some(9), near: some(4), hops: some(9), ducks: some(9), roof: some(90), gates: some(5), newLands: some(2), pals: some(3), planes: some(3) }
    for (const o of ["run", "end"] as const) {
      const text = say(o, f)
      heard.add(text)
      for (const [claim, so] of CLAIMS) if (claim.test(text)) assert.ok(so(f), `"${text}" of ${JSON.stringify(f)}`)
    }
  }
  assert.ok(heard.size > 40)
})

test("a line that names an animal, its paws or its tail is said to one that has them", () => {
  const PAWLESS = ["frog", "penguin", "dragon"]
  const TAILED = ["fox", "tiger", "raccoon", "dragon"]
  for (const { id } of ANIMALS) {
    for (const o of OCCASIONS) {
      for (const text of linesFor(o, noFacts(id))) {
        for (const other of ANIMALS) if (new RegExp(`\\b${other.id}\\b`, "i").test(text)) assert.equal(other.id, id, text)
        if (/\bpaws?\b/i.test(text)) assert.ok(!PAWLESS.includes(id), `${id}: ${text}`)
        if (/\btail\b/i.test(text)) assert.ok(TAILED.includes(id), `${id}: ${text}`)
      }
    }
  }
  for (const { id } of ANIMALS) assert.ok(allLines("right").length - 0 > 0 && linesFor("right", noFacts(id)).some((l) => !linesFor("right", noFacts(id === "fox" ? "frog" : "fox")).includes(l)), `${id} has lines of its own`)
})

test("nothing is called a best that the rank could have made, and no line speaks for other people", () => {
  for (const o of OCCASIONS) for (const text of allLines(o)) assert.ok(!/\bsafe\b|\bsaved\b.*!|\bkept!/i.test(text), `${text}: the host may keep nothing`)
  for (const o of OCCASIONS) for (const text of allLines(o)) assert.ok(!/\bbest\b|\brecord\b|nobody|everyone/i.test(text), text)
})
