import assert from "node:assert/strict"
import { test } from "node:test"

import { REASONS, reasonOf, reasonsFor } from "./endings.ts"
import { KINDS } from "./kinds.ts"
import { Match, type Why } from "./match.ts"
import { AMERICAN, type Board, padAt, readBoard } from "./rules.ts"
import { Rng } from "./rng.ts"

test("every way a game can end says why, in short words", () => {
  for (const why of ["cleared", "stuck", "crown", "repeat", "quiet", "hands"] as Why[]) {
    for (const goal of ["last", "lose", "crown"] as const) {
      for (const winner of [1, -1, 0] as const) {
        const list = reasonsFor({ winner, why }, goal)
        assert.ok(list.length >= (why === "cleared" && goal === "last" && winner !== 0 ? 12 : 6), `${why} ${goal} ${winner}`)
        for (const line of list) assert.ok(line.replace("@", "Mossback").length <= 46, line)
      }
    }
  }
  const all = Object.values(REASONS).flatMap((r) => [...new Set([...r.won, ...r.lost])])
  assert.equal(new Set(all).size, all.length)
})

test("random games on every pond all end with a reason", () => {
  const rng = new Rng(3)
  const met = new Set<string>()
  for (const kind of KINDS) for (let g = 0; g < 12; g++) {
    const m = new Match(kind.rules)
    while (!m.over) m.play(rng.pick(m.moves()))
    met.add(reasonOf(m.over, m.rules.goal))
    assert.ok(reasonsFor(m.over, m.rules.goal).length > 0)
  }
  assert.ok(met.size >= 4, [...met].join(" "))
})

test("the second time a pond comes round is known, so a tie never comes unsaid", () => {
  const b = new Int8Array(32) as Board
  b[padAt(8, 0, 7)] = 2
  b[padAt(8, 7, 0)] = -2
  const m = new Match(AMERICAN, 1, b)
  const go = (fx: number, fy: number, tx: number, ty: number) => m.play(m.moves().find((x) => x.from === padAt(8, fx, fy) && x.path[0] === padAt(8, tx, ty)) as never)
  assert.equal(m.seenBefore, 1)
  go(0, 7, 1, 6)
  go(7, 0, 6, 1)
  go(1, 6, 0, 7)
  assert.equal(m.seenBefore, 1)
  go(6, 1, 7, 0)
  assert.equal(m.seenBefore, 2)
  assert.ok(readBoard("................................", 32))
})
