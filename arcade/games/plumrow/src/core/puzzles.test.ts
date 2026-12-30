import assert from "node:assert/strict"
import { test } from "node:test"

import { DROP, moveOf, other, type Position } from "./board.ts"
import { canWin, dailyMaker, isRight, makerFor, PACK, type Puzzle, puzzlePosition, provenKey, stubborn } from "./puzzles.ts"

/** The slowest, plainest prover: no shortcuts at all. */
function naiveWin(p: Position, n: number): boolean {
  const me = p.turn
  for (const c of p.shape.order) {
    if (!p.canDrop(c)) continue
    p.make(moveOf(c, DROP))
    let ok = p.full[me] > 0
    if (!ok && n > 1) {
      ok = true
      let replies = 0
      for (const r of p.shape.order) {
        if (!p.canDrop(r)) continue
        replies += 1
        p.make(moveOf(r, DROP))
        if (p.full[other(me)] > 0 || !naiveWin(p, n - 1)) ok = false
        p.unmake(moveOf(r, DROP))
        if (!ok) break
      }
      if (replies === 0) ok = false
    }
    p.unmake(moveOf(c, DROP))
    if (ok) return true
  }
  return false
}

/** Play a puzzle through, always right, against the most stubborn replies. */
function solve(puzzle: Puzzle): void {
  const p = puzzlePosition(puzzle)
  const me = p.turn
  if (puzzle.kind === "save") {
    assert.ok(isRight(p, puzzle, puzzle.key, puzzle.n))
    return
  }
  for (let left = puzzle.n; left > 0; left--) {
    const right = p.shape.order.filter((c) => p.canDrop(c) && isRight(p, puzzle, c, left))
    assert.ok(right.length > 0, "there is always a right move")
    if (left === puzzle.n) assert.deepEqual(right, [puzzle.key])
    p.play(moveOf(right[0] as number, DROP))
    if (p.result === me) return
    p.play(moveOf(stubborn(p, left), DROP))
    assert.equal(p.result, -1)
  }
  assert.fail("the row was not finished in time")
}

test("the pack: 120 different puzzles, each with one right move, proven and played out", () => {
  assert.equal(PACK.length, 120)
  assert.equal(new Set(PACK.map((p) => p.moves)).size, 120)
  for (const puzzle of PACK) {
    const p = puzzlePosition(puzzle)
    assert.equal(p.result, -1)
    assert.equal(provenKey(p, puzzle.kind, puzzle.n), puzzle.key)
    solve(puzzle)
  }
})

test("the prover agrees with the plainest one", () => {
  let wins = 0
  for (const puzzle of PACK.slice(0, 90)) {
    const p = puzzlePosition(puzzle)
    for (const n of [1, 2, 3]) {
      const truth = naiveWin(p, n)
      assert.equal(canWin(p, n), truth, `${puzzle.moves} in ${n}`)
      if (truth) wins += 1
    }
  }
  assert.ok(wins > 60)
})

test("every day has its puzzle, the same each time, and so does every number past the pack", () => {
  for (let d = 1; d <= 28; d++) {
    const date = `2027-02-${String(d).padStart(2, "0")}`
    const a = dailyMaker(date).finish()
    assert.deepEqual(dailyMaker(date).finish(), a)
    solve(a)
  }
  const seen = new Set<string>()
  for (let i = 0; i < 60; i++) {
    const q = makerFor(i).finish()
    solve(q)
    seen.add(q.moves)
  }
  assert.ok(seen.size >= 59)
})
