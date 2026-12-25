// A hint may never lead the wrong way. Small towers are counted to their end;
// all are played out, alone and with every hint.

import assert from "node:assert/strict"
import { test } from "node:test"

import { PROVEN, Search } from "../../../../parts/search/index.ts"
import { deal, emptyLeft, type GardenId, GARDENS, place, rulesOf, type State } from "./board.ts"
import { canHint, childMove, hintFor, hintsIn, hintsLeft, hintTrial, type RivalId } from "./rivals.ts"

const ends = (garden: GardenId, s: State) => new Search(rulesOf(garden), s, { depth: 20, nodes: 400_000, margin: Number.POSITIVE_INFINITY }).finish()
const lit = (garden: GardenId, s: State, mayBeNone = false) => {
  const hint = hintFor(garden, s)
  hint.think(60_000)
  if (!mayBeNone) assert.ok(hint.places().includes(hint.decide()))
  return hint.places()
}

test("in a large tower too: from the seeds tried, every hint is counted to the end and gives nothing away", () => {
  for (const garden of ["kite", "nests", "court", "bridge", "rose", "great"] as const) for (let seed = 1; seed <= 4; seed++) {
    let s = deal(garden, seed)
    for (let n = 0; s.moves.length > 0; n++) {
      if (canHint(s, 0)) {
        const { solved, scores } = ends(garden, s)
        assert.ok(solved)
        const how = (x: number) => (x >= PROVEN ? 1 : x <= -PROVEN ? -1 : 0)
        for (const p of lit(garden, s)) assert.equal(how(scores.find((x) => x.move === p)?.score ?? 0), how(scores[0]?.score ?? 0), `${garden} ${seed}, move ${n}`)
      }
      s = place(s, childMove("careless", garden, s, seed, n))
    }
  }
})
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
  // The same matches both ways: three in a hundred are left to chance, and no more.
  for (const [rival, garden, games] of [["pud", "sill", 100], ["pud", "cradle", 100], ["crumb", "sill", 100], ["crumb", "kite", 60], ["crumb", "court", 60], ["crumb", "nests", 60], ["bossun", "bridge", 60]] as readonly (readonly [RivalId, GardenId, number])[]) for (const child of ["careless", "middle", "careful"] as const) {
    const { alone, helped } = hintTrial({ rival, garden }, child, games)
    assert.ok(helped >= alone - games * 0.03, `${rival}, ${garden}, ${child}: ${alone} alone, ${helped} with hints, of ${games}`)
  }
})
test("a few in a match, none for the last birds, and in a large tower only where they can be counted", () => {
  for (const { id } of GARDENS.filter((g) => g.id !== "riddle")) for (let seed = 1; seed <= 4; seed++) {
    let s = deal(id, seed)
    const small = s.board.perches.length <= 16
    for (let n = 0; s.moves.length > 0; n++) {
      const left = emptyLeft(s)
      if (left <= 4) assert.deepEqual([canHint(s, 0), hintsLeft(s, 0)], [false, 0])
      if (left > 5) assert.equal(hintsLeft(s, 0), hintsIn(s))
      if (left > (small ? 12 : 10)) assert.equal(canHint(s, 0), false)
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
test("a count that is not finished shows nothing: a guess is never given for a hint", () => {
  let hints = 0
  for (const garden of ["great", "rose", "palace"] as const) for (let seed = 100; seed < 112; seed++) {
    let s = deal(garden, seed)
    for (let n = 0; s.moves.length > 0; n++) {
      if (canHint(s, 0)) {
        const { solved, scores } = ends(garden, s)
        const best = scores[0]?.score ?? 0
        for (const p of lit(garden, s, true)) {
          hints += 1
          assert.ok(solved || best <= -PROVEN)
          const how = (x: number) => (x >= PROVEN ? 1 : x <= -PROVEN ? -1 : 0)
          assert.equal(how(scores.find((x) => x.move === p)?.score ?? 0), how(best), `${garden} ${seed}, move ${n}`)
        }
      }
      s = place(s, childMove("middle", garden, s, seed, n))
    }
  }
  assert.ok(hints > 100)
  // Given no room to count in, it says nothing at all.
  const s = deal("great", 1)
  assert.deepEqual(hintFor("great", s).places(), [])
})
