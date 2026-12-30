import assert from "node:assert/strict"
import { test } from "node:test"

import { KINDS, kindOf, rulesOf } from "./kinds.ts"
import { Match, QUIET_DRAW, QUIET_HANDS } from "./match.ts"
import { AMERICAN, boardText, movesFor, padAt, play, readBoard, type Rules } from "./rules.ts"
import { Rng } from "./rng.ts"
import { keyOf } from "./search.ts"

const blank = (pads: Record<string, number>) => {
  const b = new Int8Array(32)
  for (const [at, v] of Object.entries(pads)) {
    const [x, y] = at.split(",").map(Number) as [number, number]
    b[padAt(8, x, y)] = v
  }
  return b
}

test("random games in every pond end, save short, and come back the same from the save", () => {
  const rng = new Rng(9)
  const ends = new Set<string>()
  for (const kind of KINDS) {
    for (const must of [true, false]) {
      const rules = rulesOf(kind, must)
      for (let g = 0; g < 30; g++) {
        const match = new Match(rules, g % 2 ? 1 : -1)
        while (!match.over) match.play(rng.pick(match.moves()))
        ends.add(match.over.why)
        const text = JSON.stringify(match.toData())
        assert.ok(text.length < 6000, `${text.length} characters`)
        const back = Match.from(rules, JSON.parse(text))
        assert.ok(back)
        assert.equal(boardText(back.board), boardText(match.board))
        assert.deepEqual([back.over, back.bestHop, back.crowned, back.behind, back.quiet], [match.over, match.bestHop, match.crowned, match.behind, match.quiet])
      }
    }
  }
  assert.ok(ends.has("cleared") && ends.has("crown"))
})

test("a damaged save is refused, never thrown on", () => {
  const match = new Match(AMERICAN)
  const m = match.moves()[0]
  assert.ok(m)
  match.play(m)
  const good = match.toData()
  for (const bad of [null, 7, [], {}, { ...good, m: [[0, 31]] }, { ...good, m: ["x"] }, { ...good, b: "zz" }, { ...good, m: [[good.m[0]?.[0], 99]] }]) assert.equal(Match.from(AMERICAN, bad), null)
})

test("a take-back returns to before the child's last move, and counts", () => {
  const rng = new Rng(4)
  for (const first of [1, -1] as const) {
    const match = new Match(AMERICAN, first)
    assert.equal(match.canTakeBack, false)
    if (first === -1) match.play(rng.pick(match.moves()))
    const before = boardText(match.board)
    match.play(rng.pick(match.moves()))
    match.play(rng.pick(match.moves()))
    assert.equal(match.takeBack(), true)
    assert.equal(boardText(match.board), before)
    assert.equal(match.turn, 1)
    assert.equal(match.takebacks, 1)
    assert.equal(match.canTakeBack, false)
  }
})

test("the same position three times is a draw", () => {
  const match = new Match(AMERICAN, 1, blank({ "0,7": 2, "7,0": -2, "1,0": -1 }))
  const go = (fx: number, fy: number, tx: number, ty: number) => {
    const m = match.moves().find((x) => x.from === padAt(8, fx, fy) && x.path[0] === padAt(8, tx, ty))
    assert.ok(m, `${fx},${fy} to ${tx},${ty}`)
    match.play(m)
  }
  for (let k = 0; k < 2; k++) {
    assert.equal(match.over, null)
    go(0, 7, 1, 6)
    go(7, 0, 6, 1)
    go(1, 6, 0, 7)
    go(6, 1, 7, 0)
  }
  assert.deepEqual(match.over, { winner: 0, why: "repeat" })
})

test("a long while with nothing gained lets both shake hands, and at forty moves each it is a draw", () => {
  const rng = new Rng(8)
  let quiet = 0
  for (let g = 0; g < 40; g++) {
    const match = new Match(AMERICAN, 1, blank({ "0,7": 2, "7,0": -2, "3,4": 2, "4,1": -2, "2,1": 2 }))
    let shaken = false
    while (!match.over) {
      assert.equal(match.canShake, match.quiet >= QUIET_HANDS)
      if (match.canShake && g % 5 === 0) {
        match.shake()
        shaken = true
        break
      }
      // Moves that hop nothing, offer nothing and go nowhere met before.
      const other = match.turn === 1 ? -1 : 1
      const calm = match.moves().filter((m) => m.caps.length === 0 && !match.keys.includes(keyOf(boardText(play(AMERICAN, match.board, m)), other)) && movesFor(AMERICAN, play(AMERICAN, match.board, m), other).every((r) => r.caps.length === 0))
      match.play(rng.pick(calm.length > 0 ? calm : match.moves()))
    }
    if (shaken) assert.equal(match.over?.why, "hands")
    if (match.over?.why === "quiet") {
      quiet += 1
      assert.equal(match.quiet, QUIET_DRAW)
    }
  }
  assert.ok(quiet > 0)
})

test("Crown Dash ends at the first crown; Topsy Pond is won by having nothing left", () => {
  const dash = kindOf("dash")?.rules as Rules
  const a = new Match(dash, 1, blank({ "2,1": 1, "5,2": -1 }))
  a.play(a.moves()[0] as never)
  assert.deepEqual(a.over, { winner: 1, why: "crown" })
  const topsy = kindOf("topsy")?.rules as Rules
  const b = new Match(topsy, 1, blank({ "3,6": 1, "4,3": -1 }))
  const step = b.moves().find((m) => m.path[0] === padAt(8, 4, 5))
  assert.ok(step)
  b.play(step)
  // The rival comes beside it, the child's lone frog must hop or be hopped: play on to an end.
  const rng = new Rng(2)
  while (!b.over) b.play(rng.pick(b.moves()))
  const left = readBoard(boardText(b.board), 32)
  assert.ok(left)
  if (b.over.why === "cleared") assert.equal(b.frogs(b.over.winner as 1), 0)
})
