// The words: many of each, none back until the rest are seen, and what a
// result says is true.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Dealer, isClose, PILES, type Pile, resultLine } from "./lines.ts"

test("a dozen or more of each, short, and all different", () => {
  for (const [name, lines] of Object.entries(PILES)) {
    assert.ok(lines.length >= 12, `${name}: ${lines.length}`)
    assert.equal(new Set(lines).size, lines.length, name)
    for (const l of lines) assert.ok(l.length <= 21, `${name}: "${l}"`)
  }
})

test("a line is not said again until the others have been", () => {
  const d = new Dealer(5)
  for (const pile of Object.keys(PILES) as Pile[]) {
    const n = PILES[pile].length
    let last = ""
    for (let round = 0; round < 4; round++) {
      const said = Array.from({ length: n }, () => d.draw(pile))
      assert.equal(new Set(said).size, n, pile)
      assert.notEqual(said[0], last, pile)
      last = said[n - 1] as string
    }
  }
})

test("a result is close only when it was", () => {
  const base = { won: false, place: 2, of: 2, friend: null }
  assert.equal(resultLine({ ...base, mine: 7, rival: 104 }, "boss").pile, "lost")
  assert.equal(resultLine({ ...base, mine: 95, rival: 104 }, "boss").pile, "close")
  assert.equal(resultLine({ ...base, mine: 12, rival: 40 }, "buddies").pile, "lost")
  assert.equal(resultLine({ ...base, of: 5, mine: 9, rival: 10 }, "scramble").pile, "hair", "one jelly is said only of one jelly")
  assert.equal(resultLine({ ...base, of: 5, mine: 50, rival: 60 }, "scramble").pile, "close")
  assert.equal(resultLine({ ...base, of: 5, mine: 0, rival: 0 }, "splash").pile, "closeSplash", "jellies do not decide Splash Out")
  assert.equal(resultLine({ ...base, of: 5, mine: 9, rival: 30 }, "scramble").place, "2nd")
  assert.equal(resultLine({ ...base, place: 4, of: 5, mine: 0, rival: 0 }, "splash").pile, "lost")
  assert.equal(resultLine({ ...base, won: true, place: 1, mine: 9, rival: 3 }, "splash", true).pile, "wonSplash")
  assert.equal(resultLine({ ...base, won: true, place: 1, mine: 9, rival: 3 }, "splash").pile, "wonBalance", "others were still on")
  for (const mode of ["boss", "buddies", "scramble"] as const) assert.equal(resultLine({ ...base, mine: 20, rival: 20 }, mode).pile, "tie", `${mode}: a tie is not a jelly short`)
  assert.ok(isClose(3, 5) && !isClose(3, 9))
})
