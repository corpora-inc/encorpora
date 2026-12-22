import assert from "node:assert/strict"
import { test } from "node:test"

import { BOOK_SIZE } from "../save.ts"
import { BOOK } from "./book.ts"
import { CHAPTER_SIZE, CHAPTERS, dailyFinder, mainLine, proven, type Puzzle, PuzzlePlay, puzzleRules, readPuzzle } from "./puzzles.ts"
import { type Board, movesFor, readBoard } from "./rules.ts"

const book = BOOK.map((t) => readPuzzle(t) as Puzzle)

test("the book: 64 different puzzles, each proven to have one first move and no faster win", () => {
  assert.equal(BOOK.length, BOOK_SIZE)
  assert.equal(BOOK.length, CHAPTERS.length * CHAPTER_SIZE)
  assert.equal(new Set(BOOK).size, BOOK.length)
  for (const [i, p] of book.entries()) assert.ok(p && proven(p), `puzzle ${i + 1}`)
})

test("the hint solves every puzzle, in its number of moves", () => {
  for (const [i, p] of book.entries()) {
    const play = new PuzzlePlay(p)
    let moves = 0
    while (true) {
      const m = play.hint()
      assert.ok(m, `puzzle ${i + 1} has a hint`)
      moves += 1
      const a = play.play(m)
      assert.notEqual(a.kind, "away", `puzzle ${i + 1}`)
      if (a.kind === "won") break
    }
    assert.ok(moves <= p.n && moves > 0)
    assert.equal(play.misses, 0)
  }
})

test("a first move that is not the one is answered by the rival's way out, and the board is as it was", () => {
  let tried = 0
  for (const p of book) {
    const rules = puzzleRules(p)
    const right = mainLine(rules, readBoard(p.board, p.board.length) as Board, p.n)[0]
    for (const m of movesFor(rules, readBoard(p.board, p.board.length) as Board, 1)) {
      if (JSON.stringify(m) === JSON.stringify(right)) continue
      const play = new PuzzlePlay(p)
      const before = play.board
      const a = play.play(m)
      assert.equal(a.kind, "away", `${p.board} ${m.from}>${m.path}`)
      assert.equal(play.board, before)
      assert.equal(play.left, p.n)
      tried += 1
    }
  }
  assert.ok(tried > 150)
})

test("the daily puzzle: the same from the same date, proven, a new one every day", () => {
  const seen = new Set<string>()
  let most = 0
  for (let d = 1; d <= 28; d++) {
    const date = `2027-02-${String(d).padStart(2, "0")}`
    const a = dailyFinder(date)
    const b = dailyFinder(date)
    let one = null
    while (!one) one = a.step(100)
    let two = null
    while (!two) two = b.step(7)
    assert.deepEqual(one, two)
    assert.ok(proven(one.puzzle), date)
    seen.add(one.puzzle.board)
    most = Math.max(most, a.tries())
  }
  assert.equal(seen.size, 28)
  assert.ok(most < 100_000, `${most} tries`)
})
