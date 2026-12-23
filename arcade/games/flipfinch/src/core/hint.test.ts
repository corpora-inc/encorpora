// A hint may never lead the wrong way. Small towers are counted to their end;
// large ones are played out, alone and with every hint.

import assert from "node:assert/strict"
import { test } from "node:test"

import { PROVEN, Search } from "../../../../parts/search/index.ts"
import { deal, emptyLeft, type GardenId, GARDENS, place, rulesOf, type State } from "./board.ts"
import { canHint, childMove, hintFor, hintsIn, hintsLeft, hintTrial, type RivalId } from "./rivals.ts"

const ends = (garden: GardenId, s: State) => new Search(rulesOf(garden), s, { depth: 20, nodes: 400_000, margin: Number.POSITIVE_INFINITY }).finish()
const lit = (garden: GardenId, s: State) => {
  const hint = hintFor(garden, s)
  hint.think(60_000)
  assert.ok(hint.places().includes(hint.decide()))
  return hint.places()
}

test("in a tower of sixteen no place a hint lights gives away a match that is won, or one that is shared", () => {
  let won = 0
  let choice = 0
  for (const garden of ["sill", "cradle"] as const) for (let seed = 1; seed <= 40; seed++) for (const child of ["mindless", "careless"] as const) {
    let s = deal(garden, seed)
    for (let n = 0; s.moves.length > 0; n++) {
      if (canHint(s, 0)) {
        const { solved, scores } = ends(garden, s)
        assert.ok(solved)
        const how = (x: number) => (x >= PROVEN ? 1 : x <= -PROVEN ? -1 : 0)
        const top = how(scores[0]?.score ?? 0)
        const places = lit(garden, s)
        for (const p of places) assert.equal(how(scores.find((x) => x.move === p)?.score ?? 0), top, `${garden} ${seed}, move ${n}`)
        if (top === 1) won += 1
        if (places.length > 1) choice += 1
      }
      s = place(s, childMove(child, garden, s, seed, n))
    }
  }
  assert.ok(won > 200, `${won} won positions tried`)
  assert.ok(choice > 100, `and ${choice} times the child had a choice left`)
})
test("the towers of the first stops: whoever takes every hint wins as often as without, or more", () => {
  // Half a standard error or so of chance is allowed for, and no more.
  for (const [rival, garden, games] of [["pud", "sill", 200], ["pud", "cradle", 200], ["crumb", "sill", 200], ["crumb", "kite", 120], ["crumb", "court", 120], ["crumb", "nests", 120]] as readonly (readonly [RivalId, GardenId, number])[]) for (const child of ["careless", "middle"] as const) {
    const { alone, helped } = hintTrial({ rival, garden }, child, games)
    assert.ok(helped >= alone - games * 0.03, `${rival}, ${garden}, ${child}: ${alone} alone, ${helped} with hints, of ${games}`)
  }
})
test("a few in a match, none for the last birds, and in a large tower none before half way", () => {
  for (const { id } of GARDENS.filter((g) => g.id !== "riddle")) for (let seed = 1; seed <= 4; seed++) {
    let s = deal(id, seed)
    const all = s.board.perches.length
    for (let n = 0; s.moves.length > 0; n++) {
      const left = emptyLeft(s)
      if (left <= all / 3) assert.deepEqual([canHint(s, 0), hintsLeft(s, 0)], [false, 0])
      else assert.equal(hintsLeft(s, 0), hintsIn(s))
      if (all > 16 && left > all / 2) assert.equal(canHint(s, 0), false)
      assert.equal(canHint(s, hintsIn(s)), false)
      s = place(s, childMove("mindless", id, s, seed, n))
    }
  }
})
test("each tower's hints light one to three places, all of them open", () => {
  for (const { id } of GARDENS.filter((g) => g.id !== "riddle")) {
    let s = deal(id, 3)
    for (let n = 0; s.moves.length > 0; n++) {
      if (canHint(s, 0)) {
        const places = lit(id, s)
        assert.ok(places.length >= 1 && places.length <= 3 && places.every((p) => s.moves.includes(p)), id)
      }
      s = place(s, childMove("careless", id, s, 3, n))
    }
  }
})
