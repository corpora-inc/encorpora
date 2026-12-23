import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import type { Side } from "../../../../parts/turns/index.ts"
import { begin, boardOf, deal, emptyLeft, GARDENS, movesFor, outcome, place, seat, type State, turning } from "./board.ts"
import { canHint, hintFor, hintsIn } from "./rivals.ts"

/** A position from a picture: "x" side 0, "o" side 1, "." nobody; nests and gaps from `rows`. */
const drawn = (rows: readonly string[], birds: readonly string[]): State =>
  begin(boardOf(rows), birds.flatMap((r, y) => [...r].flatMap((c, x): [number, Side][] => (c === "x" ? [[y * r.length + x, 0]] : c === "o" ? [[y * r.length + x, 1]] : []))))
const plain = (w: number, h: number) => Array.from({ length: h }, () => ".".repeat(w))
const seen = (s: State) => Array.from({ length: s.board.h }, (_, y) => Array.from(s.cells.slice(y * s.board.w, (y + 1) * s.board.w), (v) => ".xo#"[v]).join(""))

test("a line caught between two turns, every way at once, and only that line", () => {
  const s = drawn(plain(5, 3), ["x.x..", ".oo..", "xo..o"])
  // The cell to the right of the two: a line of two ends on nobody, so only what is closed turns.
  assert.deepEqual(seen(place(drawn(plain(4, 1), ["xoo."]), 3)), ["xxxx"])
  assert.deepEqual(turning(drawn(plain(4, 1), [".oo."]), 3).turned, [])
  const { turned, ways } = turning(s, 12)
  assert.deepEqual([[...turned].sort((a, b) => a - b), ways], [[6, 7, 11], 3])
})

test("a bird in a nest never turns, and a line still runs through it", () => {
  const s = drawn([".o.."], ["xoo."])
  assert.deepEqual(seen(place(s, 3)), ["xoxx"])
  // A line of nests alone turns nobody, so it is no move.
  assert.deepEqual(movesFor(boardOf([".o."]), drawn([".o."], ["xo."]).cells, 0), [])
})

test("a gap ends a line", () => {
  assert.deepEqual(drawn(["..#.."], ["xo.o."]).moves, [])
})

test("a side with nowhere to go is passed over, and said to be; and when neither can go it is over", () => {
  const s = place(drawn(plain(5, 2), ["xo.o.", "....."]), 2)
  assert.deepEqual([s.turn, s.passed, outcome(s)], [0, true, null])
  const end = place(s, 4)
  assert.deepEqual([end.moves.length, outcome(end), end.passed], [0, 0, false])
})

test("whatever is played in every garden, the counts are the birds, a safe bird never turns, and it ends", () => {
  for (const { id } of GARDENS)
    for (let seed = 1; seed <= 25; seed++) {
      let s = deal(id, seed)
      const rng = new Rng(seed)
      assert.ok(s.moves.length > 0, `${id} ${seed} cannot begin`)
      let n = 0
      while (outcome(s) === null) {
        const before = s
        s = place(s, rng.pick(s.moves))
        n += 1
        const birds = [1, 2].map((v) => s.cells.filter((c) => c === v).length)
        assert.deepEqual(birds, [...s.counts])
        for (const c of s.board.perches) if (before.board.safe[c] && before.cells[c] !== 0) assert.equal(s.cells[c], before.cells[c], `${id}: a safe bird turned`)
      }
      assert.ok(n <= s.board.perches.length - 4 && emptyLeft(s) >= 0)
    }
})

test("a seed deals the same garden for ever, and wild ones differ, the same from both ends", () => {
  assert.equal(deal("wild", 9).board, deal("wild", 9).board)
  const texts = new Set<string>()
  for (let seed = 0; seed < 60; seed++) {
    const { text } = deal("wild", seed).board
    texts.add(text)
    assert.equal([...text].reverse().join(""), text)
  }
  assert.ok(texts.size > 45, String(texts.size))
  // Pinned: they are in children's saves.
  assert.deepEqual([1, 2, 3].map((n) => deal("wild", n).board.text), PINNED)
})
const PINNED: readonly string[] = [
  "...#..../...o..../......../.......o/o......./......../....o.../....#...",
  "......#./......../#.....o./.o....../......o./.o.....#/......../.#......",
  "...#..../....o.../.o....../......../......../......o./...o..../....#...",
]

/** What a position comes to for `me` with nobody erring: 1, 0 or -1. The slow way, sure. */
function truth() {
  const known = new Map<string, number>()
  const of = (s: State, me: Side): number => {
    const over = outcome(s)
    if (over !== null) return over === "draw" ? 0 : over === me ? 1 : -1
    const key = `${me}${s.turn}${s.cells.join("")}`
    const had = known.get(key)
    if (had !== undefined) return had
    let v = s.turn === me ? -1 : 1
    for (const m of s.moves) {
      v = s.turn === me ? Math.max(v, of(place(s, m), me)) : Math.min(v, of(place(s, m), me))
      if (v === (s.turn === me ? 1 : -1)) break
    }
    known.set(key, v)
    return v
  }
  return of
}

test("every start of the smallest tower is lost for whoever begins, so there the other side always does", () => {
  const starts = new Map<string, State>()
  for (let seed = 1; seed <= 60; seed++) {
    const s = deal("sill", seed)
    starts.set(s.cells.join(""), s)
    assert.equal(seat("sill", seed), 1, "the child goes second")
  }
  assert.equal(starts.size, 3)
  const of = truth()
  for (const s of starts.values()) assert.equal(of(s, 0), -1)
  assert.equal(new Set(Array.from({ length: 20 }, (_, i) => seat("court", i))).size, 2, "elsewhere both begin")
})

test("a hint is sound and not the best there is; a few in a match, and none for the last birds", () => {
  let other = 0
  let asked = 0
  for (let seed = 1; seed <= 30; seed++) {
    let s = deal("court", seed)
    const rng = new Rng(seed)
    for (let n = 0; n < 14 && outcome(s) === null; n++) s = place(s, rng.pick(s.moves))
    if (!canHint(s, 0)) continue
    const hint = hintFor("court", s)
    hint.think(60_000)
    const cell = hint.decide()
    assert.ok(s.moves.includes(cell))
    asked += 1
    const most = Math.max(...s.moves.map((m) => turning(s, m).turned.length))
    if (turning(s, cell).turned.length < most) other += 1
    assert.equal(canHint(s, hintsIn(s)), false)
  }
  assert.ok(asked > 20 && other > asked / 3)
  let s = deal("court", 2)
  while (outcome(s) === null) {
    if (emptyLeft(s) <= 12) assert.equal(canHint(s, 0), false)
    s = place(s, s.moves[0] as number)
  }
})
