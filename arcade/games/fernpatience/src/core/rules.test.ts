// The rules of all six patiences, on real deals and in random play.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Game } from "./game.ts"
import { simpleGame } from "./players.ts"
import { Rng } from "./rng.ts"
import { apply, canMove, CELL, clone, deal, DIG, DRAW, faceDown, HOME, homeCount, isWon, legalMoves, liftable, move, readMoves, room, type State, suitOf, warm, WASTE, writeMoves } from "./rules.ts"
import { finish, tapMove, targets } from "./tap.ts"
import { VARIANTS, variant } from "./variants.ts"

const all = (s: State): number[] => [...s.cols.flat(), ...s.stock, ...s.waste, ...s.cells.filter((c) => c >= 0), ...s.runs.flat(), ...(s.v.family === "spider" ? [] : s.home.flatMap((n, q) => Array.from({ length: n }, (_, r) => q * 13 + r)))].sort((a, b) => a - b)
const DECK = Array.from({ length: 52 }, (_, i) => i)

/** An empty table to set cards out on. Cards are written as [suit, rank]. */
function table(id: Parameters<typeof variant>[0], cols: (readonly [number, number])[][], more: Partial<State> = {}): State {
  const v = variant(id)
  const s = deal(v, 1)
  return { ...s, stock: [], waste: [], cols: Array.from({ length: v.cols }, (_, i) => (cols[i] ?? []).map(([q, r]) => q * 13 + r)), down: new Array<number>(v.cols).fill(0), ...more }
}

test("every patience deals all fifty-two cards in its own shape", () => {
  const shape = Object.fromEntries(VARIANTS.map((v) => [v.id, deal(v, 5)]))
  for (const v of VARIANTS) assert.deepEqual(all(shape[v.id] as State), DECK, v.id)
  assert.deepEqual(shape["classic"]?.cols.map((c) => c.length), [1, 2, 3, 4, 5, 6, 7])
  assert.equal(shape["classic"]?.stock.length, 24)
  assert.equal(faceDown(shape["classic"] as State), 21)
  assert.deepEqual(shape["windfall"]?.cols.map((c) => c.length), [1, 6, 7, 8, 9, 10, 11])
  assert.equal(shape["windfall"]?.stock.length, 0)
  assert.deepEqual(shape["burrows"]?.cols.map((c) => c.length), [7, 7, 7, 7, 6, 6, 6, 6])
  assert.equal(faceDown(shape["burrows"] as State), 0)
})

test("a seed always deals the same cards, and another seed others", () => {
  assert.deepEqual(deal(variant("classic"), 9), deal(variant("classic"), 9))
  assert.notDeepEqual(deal(variant("classic"), 9).stock, deal(variant("classic"), 10).stock)
})

test("columns take one lower of the other colour family; only kings fill a gap", () => {
  // The 7 of ferns (cool) on the 8 of berries (warm); not the 7 of maples (warm).
  const s = table("classic", [[[0, 7]], [[1, 6]], [[2, 6]], [[3, 12]], []])
  assert.equal(canMove(s, move(1, 0)), true)
  assert.equal(canMove(s, move(2, 0)), false)
  assert.equal(canMove(s, move(0, 1)), false)
  assert.equal(canMove(s, move(3, 4)), true)
  assert.equal(canMove(s, move(1, 4)), false)
  assert.equal(warm(0) && warm(2) && !warm(1) && !warm(3), true)
})

test("a run moves together, and the card under it turns up", () => {
  const s = table("classic", [[[1, 4], [0, 8], [1, 7], [0, 6]], [[3, 9]]], { down: [1, 0, 0, 0, 0, 0, 0] })
  assert.equal(liftable(s, 0), 3)
  const step = apply(s, move(0, 1, 3))
  assert.equal(step.flipped, 1)
  assert.deepEqual(s.cols[0], [13 + 4])
  assert.equal(s.down[0], 0)
  assert.equal((s.cols[1] as number[]).length, 4)
})

test("homes build from the ace up, in suit", () => {
  const s = table("classic", [[[2, 0]], [[2, 1]], [[1, 1]]])
  assert.equal(canMove(s, move(1, HOME + 2)), false)
  assert.equal(apply(s, move(0, HOME + 2)).home, 1)
  assert.equal(canMove(s, move(1, HOME + 2)), true)
  assert.equal(canMove(s, move(2, HOME + 2)), false)
  apply(s, move(1, HOME + 2))
  // And a card may come back.
  assert.equal(canMove(s, move(HOME + 2, 0)), false)
  assert.equal(s.home[2], 2)
})

test("the stock turns one or three, and goes round without end", () => {
  const one = deal(variant("classic"), 3)
  apply(one, DRAW)
  assert.equal(one.waste.length, 1)
  const order = [...one.stock].reverse()
  for (let i = 0; i < 23; i++) apply(one, DRAW)
  assert.equal(one.stock.length, 0)
  assert.equal(apply(one, DRAW).recycled, true)
  assert.equal(one.stock.length, 24)
  apply(one, DRAW)
  assert.deepEqual([...one.stock].reverse(), order, "the second time round comes in the same order")
  const three = deal(variant("three"), 3)
  const top = three.stock.at(-3)
  apply(three, DRAW)
  assert.equal(three.waste.at(-1), top)
})

test("Cobweb: runs of one suit lift together, a whole one goes home, the stock lays a row", () => {
  const king = Array.from({ length: 13 }, (_, i) => 12 - i)
  const s = table("cobweb", [king.slice(0, 12).map((r) => [0, r] as const), [[1, 0]], [[1, 5]]])
  assert.equal(liftable(s, 0), 12)
  assert.equal(canMove(s, move(2, 1)), false)
  const step = apply(s, move(1, 0))
  assert.equal(step.runs, 1)
  assert.equal(homeCount(s), 13)
  assert.equal((s.cols[0] as number[]).length, 0)
  const d = deal(variant("cobweb"), 4)
  const before = d.cols.map((c) => c.length)
  apply(d, DRAW)
  assert.deepEqual(d.cols.map((c) => c.length), before.map((n) => n + 1))
  // Two suits: a card may lie on the other suit, but does not lift with it.
  const t = table("tangle", [[[0, 7], [1, 6]]])
  assert.notEqual(suitOf(t.v, 7), suitOf(t.v, 13 + 6))
  assert.equal(liftable(t, 0), 1)
})

test("Windfall lifts any open card with everything on it", () => {
  const s = table("windfall", [[[0, 5], [3, 9], [0, 1]], [[1, 6]]])
  assert.equal(canMove(s, move(0, 1, 3)), true)
  apply(s, move(0, 1, 3))
  assert.equal((s.cols[1] as number[]).length, 4)
})

test("Burrows: a cell holds one card; free cells and empty columns set how many move at once", () => {
  const run = [[0, 9], [1, 8], [0, 7], [1, 6], [0, 5], [1, 4]] as const
  const s = table("burrows", [[...run], [[1, 10]], [[0, 1]], [[0, 2]], [[0, 3]], [[1, 1]], [[1, 2]], [[1, 3]]])
  assert.equal(room(s, 1), 5)
  assert.equal(canMove(s, move(0, 1, 6)), false)
  s.cols[7] = []
  assert.equal(room(s, 1), 10)
  assert.equal(canMove(s, move(0, 1, 6)), true)
  apply(s, move(2, CELL))
  assert.equal(canMove(s, move(3, CELL)), false)
  assert.equal(canMove(s, move(3, CELL + 1)), true)
  assert.equal(room(s, 1), 16, "one cell fewer, one empty column more")
})

test("in random play no card is ever lost, doubled or left face down at an end", () => {
  for (const v of VARIANTS) {
    for (let seed = 1; seed <= 12; seed++) {
      const rng = new Rng(seed * 77)
      const s = deal(v, seed)
      for (let i = 0; i < 150 && !isWon(s); i++) {
        const moves = legalMoves(s)
        if (moves.length === 0) break
        const m = i % 60 === 59 ? DIG : rng.pick(moves)
        assert.equal(canMove(s, m), true)
        apply(s, m)
        assert.deepEqual(all(s), DECK, `${v.id} ${seed} after ${writeMoves([m])}`)
        s.cols.forEach((c, k) => {
          assert.ok(c.length === 0 || (s.down[k] as number) < c.length, `${v.id}: an end lies face down`)
        })
      }
    }
  }
})

test("undo has no limit and goes back exactly; a replayed save is the same game", () => {
  for (const v of VARIANTS) {
    const rng = new Rng(5)
    const g = new Game({ variant: v.id, mood: "wild", seed: 21 })
    const seen: State[] = [clone(g.state)]
    for (let i = 0; i < 90; i++) {
      const m = rng.pick(legalMoves(g.state))
      if (g.play(m)) seen.push(clone(g.state))
    }
    const back = Game.from(JSON.parse(JSON.stringify(g.toData())))
    assert.deepEqual(back?.state, g.state)
    while (g.canUndo) {
      seen.pop()
      assert.equal(g.undo(), true)
      assert.deepEqual(g.state, seen.at(-1))
    }
    assert.equal(g.moves.length, 0)
  }
})

test("a move holds its own state: the one before it is not touched", () => {
  const g = new Game({ variant: "classic", mood: "kind", seed: 4 })
  const before = g.state
  const copy = clone(before)
  g.play(DRAW)
  assert.deepEqual(before, copy)
  assert.notEqual(g.state, before)
})

test("moves go to text and back; a save that is not a game is refused", () => {
  const moves = [DRAW, move(WASTE, 3), move(2, 5, 4), DIG, move(1, HOME + 3), move(6, CELL + 2), move(0, 1, 20)]
  assert.deepEqual(readMoves(writeMoves(moves)), moves)
  assert.equal(readMoves("zz"), null)
  for (const junk of [null, 4, "x", {}, { v: "classic" }, { v: "classic", m: "kind", s: 3, p: "00z" }, { v: "classic", m: "kind", s: -1, p: "" }, { v: "classic", m: "kind", s: 3, p: "0A1" }]) assert.equal(Game.from(junk), null)
})

test("Burr digs out up to three cards wanted next, once, and that is not undone", () => {
  for (const v of VARIANTS) {
    for (let seed = 1; seed <= 20; seed++) {
      const g = new Game({ variant: v.id, mood: "wild", seed })
      if (v.draw > 0) g.play(DRAW)
      const before = homeCount(g.state)
      const step = g.play(DIG)
      assert.ok(step)
      assert.deepEqual(all(g.state), DECK)
      if (v.family === "spider") assert.ok(step.dug.length > 0, `${v.id} ${seed}`)
      else assert.equal(homeCount(g.state), before + 3)
      assert.equal(g.canUndo, false)
      assert.equal(g.undo(), false)
      const back = Game.from(g.toData())
      assert.equal(back?.dug, true)
      assert.deepEqual(back?.state, g.state)
    }
  }
})

// ─── A tap ───────────────────────────────────────────────────────────────────

test("a tap sends a card home first, then where it turns a card up, and never nowhere", () => {
  const s = table("classic", [[[0, 0]], [[3, 1]], [[2, 2]]])
  assert.equal(tapMove(s, 0), move(0, HOME))
  // An ace home is better than an ace on a two.
  assert.deepEqual(targets(s, 0), [HOME, 1])
  assert.equal(tapMove(s, 1), move(1, 2))
  // A king that already lies at a column's foot stays.
  const k = table("classic", [[[0, 12]], [], [[1, 3]]])
  assert.equal(tapMove(k, 0), null)
  assert.equal(tapMove(k, 2), null)
})

test("a tap inside a run that cannot go alone takes the run along", () => {
  const s = table("classic", [[[0, 8], [1, 7], [0, 6]], [[3, 9]]])
  assert.equal(tapMove(s, 0, 1), move(0, 1, 3))
  assert.equal(tapMove(s, 0, 2), move(0, 1, 3))
})

test("every tap everywhere is a legal move or nothing", () => {
  for (const v of VARIANTS)
    for (let seed = 1; seed <= 10; seed++) {
      const rng = new Rng(seed)
      const s = deal(v, seed)
      for (let i = 0; i < 60; i++) {
        for (let c = 0; c < s.cols.length; c++)
          for (let n = 1; n <= (s.cols[c] as number[]).length - (s.down[c] as number); n++) {
            const m = tapMove(s, c, n)
            assert.ok(m === null || canMove(s, m))
          }
        const w = tapMove(s, WASTE)
        assert.ok(w === null || canMove(s, w))
        const moves = legalMoves(s)
        if (moves.length === 0) break
        apply(s, rng.pick(moves))
      }
    }
})

test("the finish brings every card home, and is offered only when nothing is hidden", () => {
  assert.equal(finish(deal(variant("classic"), 1)), null)
  let ended = 0
  for (let seed = 1; seed <= 60; seed++) {
    const s = deal(variant("classic"), seed)
    const rng = new Rng(seed)
    // Dig the hidden cards out, then finish.
    for (let i = 0; i < 40 && faceDown(s) > 0; i++) apply(s, i % 2 ? DIG : rng.pick(legalMoves(s)))
    const moves = finish(s)
    if (!moves) continue
    ended++
    for (const m of moves) {
      assert.equal(canMove(s, m), true)
      apply(s, m)
    }
    assert.equal(isWon(s), true)
  }
  assert.ok(ended > 20, `${ended} finishes tried`)
})

test("the simple child plays by the rules and always stops", () => {
  for (const v of VARIANTS) {
    const r = simpleGame(deal(v, 12), 3)
    assert.ok(r.home >= 0 && r.home <= 52 && r.moves <= 400)
  }
})

test("a move of any number of cards, up to the whole deck, is written and read back", () => {
  for (let n = 1; n <= 52; n++) assert.deepEqual(readMoves(writeMoves([DRAW, move(5, 4, n), DIG])), [DRAW, move(5, 4, n), DIG], `${n} cards`)
})
