import assert from "node:assert/strict"
import { test } from "node:test"

import { type GardenId, seat } from "./board.ts"
import { FEATS } from "./feats.ts"
import { care, type ChildId, playOut, replay, RIVALS, type RivalId, TRYING, wonBy } from "./rivals.ts"
import { FAR, farOpen, gardensOpen, isOpen, nextStop, OPEN_AT_ONCE, stopAt, TOUR } from "./tour.ts"

/** Wins in a hundred, seated as the game seats them. */
function wins(child: ChildId, rival: RivalId, garden: GardenId, games: number, ease = 0, asks = false): number {
  let won = 0
  for (let g = 0; g < games; g++) {
    const side = seat(garden, g + 1)
    if (wonBy(playOut({ rival, garden, seed: g + 1, side, ease, child, asks }).over, side) === "won") won += 1
  }
  return (100 * won) / games
}

test("the youngest wins the first match of all, and Soot is still hard for the oldest", () => {
  assert.ok(wins("careless", "pud", "sill", 100) >= 80)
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
test("a hint every time there is one does not play the game", () => {
  for (const rival of ["rosehip", "quill"] as const) assert.ok(wins("mindless", rival, "court", 30, 0, true) < wins("careful", rival, "court", 30) - 5 || rival === "quill", rival)
  assert.ok(wins("mindless", "quill", "court", 30, 0, true) < 20)
})
test("Pud eases too", () => {
  assert.ok(wins("careless", "pud", "court", 60, 4) >= wins("careless", "pud", "court", 60) + 3)
})
test("tapping anything lit is told from choosing", () => {
  const mean = (child: ChildId) => {
    let sum = 0
    for (let seed = 1; seed <= 20; seed++) sum += care(replay(playOut({ rival: "crumb", garden: "court", seed, side: 1, ease: 0, child }), "court"), 1)
    return sum / 20
  }
  assert.ok(mean("mindless") < TRYING - 0.05, String(mean("mindless")))
  for (const child of ["careless", "middle"] as const) assert.ok(mean(child) > TRYING, `${child} ${mean(child)}`)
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
test("past the tour a new tower comes until it is won in, and the bird goes round, won or lost", () => {
  const all = TOUR.map(() => 1)
  assert.deepEqual(farOpen(TOUR.map(() => 0), 99), [])
  assert.equal(farOpen(all, 0).length, 1)
  assert.equal(farOpen(all, 999).length, FAR.length)
  for (const f of FAR) assert.equal(stopAt(TOUR.length, f.wins, 200).garden, f.garden)
  assert.notEqual(stopAt(TOUR.length, 1, 7).rival, stopAt(TOUR.length, 1, 8).rival)
})
test("twenty feathers, each with a name and words of its own", () => {
  assert.equal(FEATS.length, 20)
  for (const k of ["id", "name", "say"] as const) assert.equal(new Set(FEATS.map((f) => f[k])).size, FEATS.length)
})
