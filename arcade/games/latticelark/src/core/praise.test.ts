// Praise is true: a flower, a tune, a tick and a kind word come only for
// squares that are right. A child who guesses is never told a guess was good.

import assert from "node:assert/strict"
import { test } from "node:test"

import { KINDS, kindKey } from "./bank.ts"
import { LINES } from "../game/lines.ts"
import { saidOf } from "../game/said.ts"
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

test("whatever the bird says after a move is true of the board it is said about", () => {
  const heard = new Map<string, number>()
  for (const kind of KINDS) {
    const rng = new Rng(21)
    for (let i = 0; i < 24; i++) {
      const d = deal(kind, i, 31)
      const p = new Play(d.shape, d.givens, d.solution)
      // From a child who is never wrong to one who puts anything anywhere; and one who fills it right but for a few.
      const care = [1, 0.9, 0.5, 0][i % 4] as number
      const spoil = i % 8 === 4 ? 1 + (i % 3) : 0
      while (p.left > 0) {
        const cell = rng.pick(p.val.flatMap((v, c) => (v ? [] : [c])))
        const right = p.solution[cell] as number
        const digit = rng.next() < care && !(spoil > 0 && p.left <= spoil) ? right : 1 + rng.int(kind.size)
        const out = p.put(cell, digit)
        const says = saidOf(p, out)
        if (!says) continue
        heard.set(says.list, (heard.get(says.list) ?? 0) + 1)
        const wrong = p.slips().length
        const at = `${kindKey(kind)}, ${says.list}`
        switch (says.list) {
          case "oneOff":
            assert.ok(p.left === 0 && wrong === 1, at)
            break
          case "fewOff":
            assert.ok(p.left === 0 && wrong >= 2 && wrong <= 3 && wrong * 4 <= p.open, at)
            break
          case "manyOff":
            assert.ok(p.left === 0 && (wrong > 3 || wrong * 4 > p.open), at)
            break
          case "double":
            assert.equal(out.bloomed.length, 2, at)
            break
          case "many":
            assert.ok(out.bloomed.length >= 3, at)
            break
          case "last":
            assert.ok(p.left > 0 && p.left <= 3 && wrong === 0, at)
            break
          case "bloom":
            assert.equal(out.bloomed.length, 1, at)
            break
          case "number":
            assert.ok(p.isHome(out.digitDone), at)
            break
          case "clash":
            assert.equal((p.shape.peers[cell] as readonly number[]).filter((q) => p.val[q] === digit).length, 1, at)
            break
          case "crowd":
            assert.ok((p.shape.peers[cell] as readonly number[]).filter((q) => p.val[q] === digit).length >= 2, at)
            break
          default:
            assert.fail(`${at} is not for a move`)
        }
      }
    }
  }
  for (const list of ["oneOff", "fewOff", "manyOff", "double", "many", "last", "bloom", "number", "clash", "crowd"]) assert.ok((heard.get(list) ?? 0) > 0, `${list} was never heard`)
})

test("only the lists for a board with one or a few wrong say that it is close, or how many", () => {
  const CLOSE = /\b(so close|nearly|almost|just one|one of|one is|one note|one bud|a few|a couple|a bud or two|most of|all but)\b/i
  for (const say of LINES.manyOff) assert.doesNotMatch(say, CLOSE)
  for (const say of LINES.double) assert.doesNotMatch(say, /\b(three|everywhere|choir|crowd)\b/i)
  for (const say of [...LINES.clash, ...LINES.crowd]) assert.doesNotMatch(say, /\b(row|column|box|line)\b/i, "two that meet may share any one of them")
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
