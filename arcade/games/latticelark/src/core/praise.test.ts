// Praise is true: a flower, a tune, a tick and a kind word come only for
// squares that are right. A child who guesses is never told a guess was good.

import assert from "node:assert/strict"
import { test } from "node:test"

import { KINDS, kindKey } from "./bank.ts"
import { Play } from "./play.ts"
import { Rng } from "./rng.ts"
import { deal } from "./scramble.ts"

const wrongIn = (p: Play, cells: readonly number[]) => cells.filter((c) => p.val[c] !== p.solution[c])

test("a child who guesses: nothing wrong ever blooms, ticks or counts as all in, on every kind of board", () => {
  let guesses = 0
  for (const kind of KINDS) {
    const rng = new Rng(9)
    for (let i = 0; i < 40; i++) {
      const d = deal(kind, i, 77)
      const p = new Play(d.shape, d.givens, d.solution)
      for (let step = 0; step < 200 && p.left > 0; step++) {
        const cell = rng.pick(p.val.flatMap((v, c) => (v ? [] : [c])))
        const legal = Array.from({ length: kind.size }, (_, k) => k + 1).filter((n) => !(p.shape.peers[cell] as readonly number[]).some((q) => p.val[q] === n))
        const guess = rng.next() < 0.25 && legal.length > 0
        const digit = guess ? rng.pick(legal) : (p.solution[cell] as number)
        if (digit !== p.solution[cell]) guesses++
        const out = p.put(cell, digit)
        for (const u of out.bloomed) assert.deepEqual(wrongIn(p, (p.shape.units[u] as { cells: readonly number[] }).cells), [], `${kindKey(kind)}: a group with a wrong number bloomed`)
        for (let n = 1; n <= kind.size; n++) {
          if (!p.isHome(n)) continue
          assert.ok(p.val.every((v, c) => (v === n) === (p.solution[c] === n)), `${kindKey(kind)}: ${n} was ticked with one in a wrong square`)
        }
        if (out.digitDone) assert.ok(p.isHome(out.digitDone))
      }
      // Put right again, every group has its flower in the end.
      for (const c of p.slips()) p.put(c, p.solution[c] as number)
      assert.ok(p.won)
      assert.equal(p.bloomed.size, p.shape.units.length, `${kindKey(kind)}: a group put right blooms`)
    }
  }
  assert.ok(guesses > 1000, `${guesses} wrong numbers were tried`)
})

test("a group finished wrong stays quiet, and blooms when it is put right", () => {
  const d = deal({ size: 4, pattern: "plain", tier: 1 }, 0, 8)
  const p = new Play(d.shape, d.givens.map(() => 0), d.solution)
  // The first row, two of its numbers changed about: complete, and wrong.
  const s = p.solution
  const row = [s[1], s[0], s[2], s[3]] as number[]
  let bloomed = 0
  row.forEach((v, c) => {
    bloomed += p.put(c, v).bloomed.length
  })
  assert.equal(p.isDone(0), true)
  assert.equal(bloomed, 0)
  p.put(0, s[0] as number)
  assert.deepEqual(p.put(1, s[1] as number).bloomed, [0])
})

test("a board kept by the first version, with a flower on a wrong row, comes back without that flower", () => {
  const d = deal({ size: 4, pattern: "plain", tier: 1 }, 0, 8)
  const p = new Play(d.shape, d.givens.map(() => 0), d.solution)
  const s = p.solution
  const v = [s[1], s[0], s[2], s[3], ...new Array(12).fill(0)].join("")
  assert.ok(p.restore({ v, n: "", r: "", b: [0], h: 0, s: 4 }))
  assert.deepEqual([...p.bloomed], [])
})

test("a group one square short is known round a square; a square of a larger board, played before, is no square here", () => {
  const d = deal({ size: 4, pattern: "plain", tier: 1 }, 0, 8)
  const p = new Play(d.shape, d.givens.map(() => 0), d.solution)
  for (const c of [0, 1]) p.put(c, p.solution[c] as number)
  assert.equal(p.nearly(3), false)
  p.put(2, p.solution[2] as number)
  assert.equal(p.nearly(3), true)
  assert.equal(p.fullness(3), 0.75)
  // Cell 70 is on a 9x9: asked for after one, it once stopped the game.
  for (const none of [-1, 16, 70]) {
    assert.equal(p.nearly(none), false)
    assert.equal(p.fullness(none), 0)
  }
})

test("rubbing out and filling the same square again adds nothing to the squares filled", () => {
  const d = deal({ size: 6, pattern: "plain", tier: 1 }, 0, 8)
  const p = new Play(d.shape, d.givens, d.solution)
  const cell = p.val.indexOf(0)
  for (let i = 0; i < 10; i++) {
    p.put(cell, p.solution[cell] as number)
    p.erase(cell)
  }
  p.put(cell, p.solution[cell] as number)
  assert.equal(p.filled, 1)
  const h = p.hint()
  if (h) p.follow(h)
  assert.equal(p.filled, 1, "what the bird puts in is not the child's")
})

test("numbers built on a wrong number are all lifted together, so a child is not led back round the same slip", () => {
  const d = deal({ size: 4, pattern: "plain", tier: 1 }, 11, 1011)
  const p = new Play(d.shape, d.givens, d.solution)
  // Two of a number change places across the board, and the rest is worked out from there.
  const wrong: number[] = []
  for (const c of p.val.flatMap((v, i) => (v ? [] : [i]))) {
    const legal = [1, 2, 3, 4].filter((n) => n !== p.solution[c] && !(p.shape.peers[c] as readonly number[]).some((q) => p.val[q] === n))
    if (legal[0] === undefined) continue
    p.put(c, legal[0])
    wrong.push(c)
  }
  assert.ok(wrong.length > 1)
  const h = p.hint()
  assert.equal(h?.tech, "slip")
  if (!h) return
  assert.deepEqual([...h.why.targets].sort((a, b) => a - b), wrong)
  p.follow(h)
  assert.deepEqual(p.slips(), [])
  p.undo()
  assert.deepEqual(p.slips(), wrong, "and all of it can be undone")
})
