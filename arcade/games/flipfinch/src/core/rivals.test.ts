import assert from "node:assert/strict"
import { test } from "node:test"

import type { GardenId } from "./board.ts"
import { FEATS } from "./feats.ts"
import { type ChildId, playOut, RIVALS, type RivalId, wonBy } from "./rivals.ts"
import { gardensOpen, isOpen, nextStop, OPEN_AT_ONCE, TOUR } from "./tour.ts"

/** Wins in a hundred, half of them begun by each. */
function wins(child: ChildId, rival: RivalId, garden: GardenId, games: number, ease = 0): number {
  let won = 0
  for (let g = 0; g < games; g++) {
    const side = g % 2 === 0 ? 0 : 1
    if (wonBy(playOut({ rival, garden, seed: g + 1, side, ease, child }).over, side) === "won") won += 1
  }
  return (100 * won) / games
}

test("the youngest beats Pud, and Soot is still hard for the oldest", () => {
  assert.ok(wins("careless", "pud", "sill", 60) >= 65)
  assert.ok(wins("careful", "soot", "court", 12) < 75)
})
test("thinking pays: a child who looks beats one who taps whatever is lit", () => {
  for (const rival of ["crumb", "wicket"] as const) {
    const [none, some, more] = (["mindless", "careless", "middle"] as const).map((c) => wins(c, rival, "court", 40)) as [number, number, number]
    assert.ok(none < more - 30 && some < more, `${rival}: ${none} ${some} ${more}`)
  }
})
test("a bird that keeps winning eases", () => {
  for (const rival of ["wicket", "rosehip"] as const) assert.ok(wins("careless", rival, "sill", 60, 4) > wins("careless", rival, "sill", 60) + 5, rival)
})
test("a match is the same from the same seed", () => {
  const one = () => playOut({ rival: "bossun", garden: "wild", seed: 77, side: 1, ease: 2, child: "middle" }).moves
  assert.deepEqual(one(), one())
})

test("the tour: small first, every bird and garden in it once at most together, three open at a time, and one lost at is not a wall", () => {
  assert.equal(new Set(TOUR.map((s) => `${s.rival} ${s.garden}`)).size, TOUR.length)
  assert.equal(new Set(TOUR.map((s) => s.rival)).size, RIVALS.length)
  const none = TOUR.map(() => 0)
  assert.deepEqual(gardensOpen(none).slice(0, 1), ["sill"])
  assert.equal(TOUR.filter((_, i) => isOpen(none, i)).length, OPEN_AT_ONCE)
  assert.equal(nextStop(none, none), 0)
  assert.equal(nextStop(none, [1, ...none.slice(1)]), 1)
  assert.equal(nextStop(none, [1, 1, 1, ...none.slice(3)]), 0)
  assert.equal(nextStop(TOUR.map(() => 1), none), TOUR.length)
})
test("twenty feathers, each with a name and words of its own", () => {
  assert.equal(FEATS.length, 20)
  for (const k of ["id", "name", "say"] as const) assert.equal(new Set(FEATS.map((f) => f[k])).size, FEATS.length)
})
