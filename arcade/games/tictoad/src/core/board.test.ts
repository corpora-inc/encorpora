import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { Board, cellAt, LONGEST_SINKING, placeOf, type Rules } from "./board.ts"
import { pebblesFor } from "./pebbles.ts"
import { MOON, PONDS, rulesFor } from "./ponds.ts"

const play = (rules: Rules, moves: readonly number[], first: 1 | 2 = 1, seed = 5) => moves.reduce((b, m) => b.after(m), new Board(rules, seed, first))
const THREE: Rules = { size: 3, need: 3 }

test("three in a row wins, every way it runs, and a full board is shared", () => {
  for (const row of [[0, 1, 2], [0, 3, 6], [0, 4, 8], [2, 4, 6]]) {
    const others = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((c) => !row.includes(c))
    const b = play(THREE, [row[0] as number, others[0] as number, row[1] as number, others[2] as number, row[2] as number])
    assert.equal(b.winner, 1)
    assert.deepEqual([...(b.wins()[0] ?? [])].sort(), [...row].sort())
    assert.deepEqual(b.legal(), [])
  }
  assert.equal(play(THREE, [0, 1, 2, 4, 3, 5, 7, 6, 8]).winner, 3)
})

test("four in a row, not three, on the big pond", () => {
  const rules: Rules = { size: 5, need: 4 }
  assert.equal(play(rules, [0, 20, 1, 21, 2]).winner, 0)
  assert.equal(play(rules, [0, 20, 1, 21, 2, 22, 3]).winner, 1)
  // A row does not go round the edge.
  assert.equal(play(rules, [3, 20, 4, 21, 5, 23, 6]).winner, 0)
})

test("a board is left as it was by a move, and a pad taken cannot be played", () => {
  const a = play(THREE, [4])
  const b = a.after(0)
  assert.equal(a.cells[0], 0)
  assert.equal(b.cells[0], 2)
  assert.equal(b.can(4), false)
  assert.throws(() => b.after(4))
})

test("the dragonfly comes when each has played, never wins at a stroke, and gives another turn", () => {
  const rules: Rules = { ...THREE, dragonfly: true }
  for (let seed = 1; seed <= 200; seed++) {
    const rng = new Rng(seed)
    const first = rng.int(9)
    const one = new Board(rules, seed).after(first)
    assert.equal(one.fly, -1)
    const two = one.after(rng.pick(one.legal()))
    assert.ok(two.can(two.fly))
    const three = two.after(two.fly)
    assert.equal(three.turn, two.turn)
    assert.equal(three.fly, -1)
    assert.deepEqual(three.threats(1), [], `seed ${seed}`)
  }
})

test("in a sinking pond each side keeps three, and it ends", () => {
  const rules: Rules = { ...THREE, sinks: true }
  const b = play(rules, [0, 1, 4, 8, 5, 3])
  assert.equal(b.sinking(1), 0)
  // The row through what is about to sink is no row.
  const c = b.after(2)
  assert.equal(c.cells[0], 0)
  assert.equal(c.cells.filter((x) => x === 1).length, 3)
  for (let seed = 1; seed <= 100; seed++) {
    const rng = new Rng(seed)
    let d = new Board(rules, seed)
    while (d.winner === 0) d = d.after(rng.pick(d.legal()))
    assert.ok(d.count <= LONGEST_SINKING)
  }
})

test("on nine ponds a pad sends the other side to its board, and three boards win", () => {
  const rules = (PONDS[6] as (typeof PONDS)[number]).rules
  const b = new Board(rules, 1).after(4 * 9 + 2)
  assert.equal(b.target, 2)
  assert.ok(b.legal().every((c) => Math.floor(c / 9) === 2))
  for (let seed = 1; seed <= 40; seed++) {
    const rng = new Rng(seed)
    let d = new Board(rules, seed)
    while (d.winner === 0) {
      assert.ok(d.legal().length > 0)
      d = d.after(rng.pick(d.legal()))
    }
    if (d.winner !== 3) {
      const row = d.boardRow()
      assert.ok(row?.length === 3 && row.every((k) => d.boards[k] === d.winner), "the row that won is a row of boards")
    } else assert.equal(d.boardRow(), null)
  }
})

test("places go there and back, and no pond has too few pads to win on", () => {
  for (const [i] of PONDS.entries())
    for (let seed = 1; seed <= 60; seed++) {
      const rules = rulesFor(i, seed)
      const b = new Board(rules, seed)
      for (const [c] of b.cells.entries()) assert.equal(cellAt(rules, placeOf(rules, c).x, placeOf(rules, c).y), c)
      const open = b.shape.lines.filter((l) => l.every((c) => b.cells[c] === 0))
      assert.ok(open.length >= 4, `${PONDS[i]?.id} ${seed}`)
      if (i !== MOON) break
    }
})

test("a pebble says only what was done", () => {
  const across = [3, 0, 4, 1, 5]
  assert.deepEqual(pebblesFor(play(THREE, across), across, 0), ["across", "quick"])
  const saved = [0, 4, 1, 2, 6, 8, 3]
  const b = play(THREE, saved)
  assert.equal(b.winner, 1)
  const got = pebblesFor(b, saved, 1)
  assert.ok(got.includes("down") && got.includes("saved") && got.includes("comeback") && got.includes("middle"), got.join())
  const stopped = [0, 4, 8, 2, 6, 3, 7]
  assert.ok(pebblesFor(play(THREE, stopped), stopped, 0).includes("saved"))
  assert.ok(pebblesFor(play(THREE, stopped), stopped, 0).includes("fork"))
  // On a sinking pond the middle may have been the child's, and gone.
  const sinking = play({ ...THREE, sinks: true }, [4, 3, 1, 8, 2, 6, 0])
  assert.equal(sinking.winner, 1)
  assert.equal(pebblesFor(sinking, [4, 3, 1, 8, 2, 6, 0], 0).includes("middle"), false)
  const lost = [0, 3, 1, 4, 8, 5]
  assert.deepEqual(pebblesFor(play(THREE, lost), lost, 0), [])
})
