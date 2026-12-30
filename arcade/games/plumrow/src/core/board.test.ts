import assert from "node:assert/strict"
import { test } from "node:test"

import { CLASSIC, colOf, CONE, DROP, DROP_WILD, EMPTY, kindOf, moveOf, POP, Position, type Result, type Rules, type Side, WILD } from "./board.ts"
import { Rng } from "./rng.ts"
import { rulesFor, TWISTS } from "./twists.ts"

const drops = (text: string) => [...text].map((c) => moveOf(Number(c), DROP))
const at = (rules: Rules, moves: readonly number[]) => {
  const p = Position.replay(rules, moves)
  assert.ok(p, "every move is legal")
  return p
}

/** The slow, plain way to say who has a finished row. */
function naive(p: Position): [boolean, boolean] {
  const { w, h, n } = p.rules
  const cell = (c: number, r: number) => (c < 0 || c >= w || r < 0 || r >= h ? EMPTY : (p.cells[c * h + r] as number))
  const has = (side: Side) => {
    for (let c = 0; c < w; c++)
      for (let r = 0; r < h; r++)
        for (const [dc, dr] of [[0, 1], [1, 0], [1, 1], [1, -1]] as const) {
          let own = 0
          let all = true
          for (let i = 0; i < n; i++) {
            const v = cell(c + dc * i, r + dr * i)
            if (v === side + 1) own += 1
            else if (v !== WILD) all = false
          }
          if (all && own > 0) return true
        }
    return false
  }
  return [has(0), has(1)]
}

test("a column, a row and both slants win", () => {
  assert.equal(at(CLASSIC, drops("0101010")).result, 0)
  assert.equal(at(CLASSIC, drops("0011223")).result, 0)
  const up = at(CLASSIC, drops("01122323353"))
  assert.equal(up.result, 0)
  assert.equal(up.linesOf(0)[0]?.dir, 2)
  assert.equal(at(CLASSIC, drops("65544343313")).result, 0)
})

test("a full column takes no more, and nothing is played after the end", () => {
  const p = at(CLASSIC, drops("333333"))
  assert.equal(p.play(moveOf(3, DROP)), false)
  assert.equal(p.play(moveOf(7, DROP)), false)
  const won = at(CLASSIC, drops("0101010"))
  assert.equal(won.play(moveOf(2, DROP)), false)
  assert.deepEqual(won.legal(), [])
})

test("the quick bookkeeping agrees with the plain way in ten thousand positions of every twist", () => {
  const rng = new Rng(5)
  let looked = 0
  for (let g = 0; looked < 10_000; g++) {
    const twist = TWISTS[g % TWISTS.length] as (typeof TWISTS)[number]
    const p = new Position(rulesFor(twist.id, g))
    while (p.result === -1) {
      const before = [p.value, p.hashA, p.hashB, ...p.cells, ...p.height, ...p.threats[0], ...p.threats[1], ...p.full, ...p.wilds]
      for (const m of p.legal()) {
        p.make(m)
        p.unmake(m)
      }
      assert.deepEqual([p.value, p.hashA, p.hashB, ...p.cells, ...p.height, ...p.threats[0], ...p.threats[1], ...p.full, ...p.wilds], before, "make and unmake leave no trace")
      // A threat is a cell that would finish a row.
      const mover = p.turn
      for (let c = 0; c < p.w; c++) {
        const cell = p.landing(c)
        if (cell < 0) continue
        const says = (p.threats[mover][cell] as number) > 0
        p.make(moveOf(c, DROP))
        assert.equal(naive(p)[mover], says)
        p.unmake(moveOf(c, DROP))
      }
      p.play(rng.pick(p.legal()))
      const [a, b] = naive(p)
      const result = p.result as Result
      if (result === 0) assert.ok(a)
      else if (result === 1) assert.ok(b)
      else assert.ok(!a && !b)
      if (a && b) assert.equal(result, mover, "a row for both goes to whoever moved")
      looked += 1
    }
  }
})

test("a replayed position is the same position", () => {
  const rng = new Rng(9)
  for (const twist of TWISTS) {
    const p = new Position(rulesFor(twist.id, 3))
    for (let i = 0; i < 12 && p.result === -1; i++) p.play(rng.pick(p.legal()))
    const q = p.clone()
    assert.deepEqual([...q.cells], [...p.cells])
    assert.equal(q.hashA, p.hashA)
    assert.equal(q.value, p.value)
    assert.equal(p.before(2).moves.length, p.moves.length - 2)
  }
})

test("only your own is pulled, from the bottom, and the column comes down", () => {
  const rules: Rules = { ...CLASSIC, pop: true }
  const p = at(rules, drops("0010"))
  // Column 0: first, second, second. First to move.
  assert.equal(p.isLegal(moveOf(0, POP)), true)
  assert.equal(p.isLegal(moveOf(1, POP)), true)
  assert.equal(at(CLASSIC, drops("0010")).isLegal(moveOf(0, POP)), false)
  assert.ok(p.play(moveOf(0, POP)))
  assert.deepEqual([...p.cells.slice(0, 3)], [2, 2, EMPTY])
  assert.equal(p.isLegal(moveOf(1, POP)), false, "that one is the other side's")
})

test("the dewdrop counts for both, once each", () => {
  const rules: Rules = { ...CLASSIC, wild: true }
  // First: 0, 1, 2 along the bottom, then the dewdrop at 3.
  const p = at(rules, [...drops("001122"), moveOf(3, DROP_WILD)])
  assert.equal(p.result, 0)
  const q = at(rules, [moveOf(3, DROP_WILD)])
  assert.equal(q.cells[3 * 6], WILD)
  assert.equal(q.isLegal(moveOf(0, DROP_WILD)), true)
  assert.ok(q.play(moveOf(0, DROP)))
  assert.equal(q.isLegal(moveOf(0, DROP_WILD)), false)
})

test("cones hold their places and belong to no row", () => {
  const rules: Rules = { ...CLASSIC, cones: [0, 0, 0, 1, 0, 0, 0] }
  const p = new Position(rules)
  assert.equal(p.cells[18], CONE)
  for (const m of drops("001122")) assert.ok(p.play(m))
  assert.deepEqual(p.winsNow(0), [])
})

test("a trellis that fills with no row is shared", () => {
  const rng = new Rng(1)
  let shared = 0
  for (let g = 0; g < 4000 && shared === 0; g++) {
    const p = new Position(CLASSIC)
    while (p.result === -1) p.play(rng.pick(p.legal()))
    if (p.result === 2) {
      assert.equal(p.moves.length, 42)
      shared += 1
    }
  }
  assert.equal(shared, 1)
})

test("pulling cannot go on for ever", () => {
  const p = new Position({ ...CLASSIC, pop: true })
  const rng = new Rng(4)
  let pulls = 0
  while (p.result === -1) {
    const all = p.legal()
    const pull = all.filter((m) => kindOf(m) === POP)
    pulls += pull.length > 0 ? 1 : 0
    p.play(pull.length > 0 ? rng.pick(pull) : (all.find((m) => colOf(m) % 2 === 0) ?? (all[0] as number)))
  }
  assert.ok(pulls > 0)
  assert.ok(p.moves.length <= 120)
})
