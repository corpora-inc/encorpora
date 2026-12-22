import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { ALONG, Board, CELLS, COLS, KITE, PAIRS, pairOf, SLEEPER, UPDOWN, WHIRL } from "./board.ts"
import { CHILDREN, type ChildName, choose, playLevel } from "./children.ts"
import { FINDS, grown, growing, growsAt } from "./finds.ts"
import { LEVELS, type Level, levelOf, ROUND } from "./levels.ts"

const ALL = Array.from({ length: LEVELS + ROUND + 20 }, (_, n) => n)

/** A board as drawn: digits are jellies, "K" a kite, "S" a sleeper, "." hedge. */
function drawn(rows: readonly string[], more: Partial<Level> = {}, seed = 3): Board {
  const shape = [...rows.join("")].map((c) => (c === "." ? "." : "o"))
  const board = new Board({ n: 0, place: 0, shape, cast: [0, 1, 2, 3, 4, 5], mist: shape.map(() => 0), kites: [], sleepers: [], basket: { kind: 0, count: 99 }, gust: 0, budget: 30, ...more }, seed)
  const powers: Record<string, [number, number]> = { a: [0, ALONG], u: [0, UPDOWN], w: [0, WHIRL], K: [KITE, 0], S: [SLEEPER, 1], D: [SLEEPER, 2] }
  ;[...rows.join("")].forEach((c, i) => {
    const [kind, power] = powers[c] ?? [Number(c), 0]
    board.at[i] = c === "." ? null : { id: 1000 + i, kind, power }
  })
  return board
}
const whole = (board: Board) => board.at.every((p, c) => (p === null) === !board.floor[c])

test("no board starts with a match made, and every board has a swap that makes one", () => {
  for (const n of ALL) for (let seed = 1; seed <= 12; seed++) {
    const board = new Board(levelOf(n), seed)
    assert.ok(whole(board), `level ${n + 1}`)
    assert.equal(board.matched, false, `level ${n + 1}, seed ${seed}`)
    assert.ok(board.moves().length > 0, `level ${n + 1}, seed ${seed}`)
    assert.equal(board.won, false, `level ${n + 1} asks for something`)
  }
})

test("after every swap of every game the board is whole, still, and never stuck", () => {
  let mixed = 0
  for (const n of ALL) for (let seed = 1; seed <= 3; seed++) {
    const board = new Board(levelOf(n), seed)
    // On and on, past the level's own end.
    board.given = 60
    const rng = new Rng(seed)
    while (!board.over) {
      const played = board.play(...rng.pick(board.moves()))
      assert.ok(played)
      if (played.shuffled) mixed += 1
      assert.ok(whole(board))
      assert.equal(board.matched, false)
      assert.equal(new Set(board.at.map((p) => p?.id)).size, CELLS - board.floor.filter((f) => !f).length + (board.floor.includes(false) ? 1 : 0), "each jelly is one")
      if (!board.won) assert.ok(board.moves().length > 0, `level ${n + 1}, seed ${seed} is stuck`)
    }
  }
  assert.ok(mixed > 0, "a board with no swap left was met, and mixed")
})

test("a board with no swap left is mixed: the same jellies in other places, and somebody can move", () => {
  // Stripes of six kinds: nothing is one swap from a match.
  const rows = ["012345", "345012", "012345", "345012", "012345", "345012"]
  const board = drawn(rows)
  assert.equal(board.moves().length, 0)
  // Two powers may always change places: that is the one swap here, and all but nothing is left after some seeds of it.
  const kinds = (b: Board) => b.at.map((p) => p?.kind).sort().join("")
  const before = kinds(board)
  ;(board as unknown as { shuffle: () => unknown }).shuffle()
  assert.equal(kinds(board), before)
  assert.equal(board.matched, false)
  assert.ok(board.moves().length > 0)
})

test("the same seed and swaps make the same board and the same chains", () => {
  for (const n of [0, 5, 20, 45, 79, 100]) {
    const a = new Board(levelOf(n), 77)
    const swaps: number[] = []
    const rng = new Rng(9)
    const seen: unknown[] = []
    while (!a.over) {
      const s = choose(a, CHILDREN.careless, rng)
      swaps.push(pairOf(...s))
      seen.push(a.play(...s))
    }
    const b = new Board(levelOf(n), 77)
    assert.deepEqual(swaps.map((s) => b.play(...(PAIRS[s] as [number, number]))), seen)
    assert.deepEqual(b.at, a.at)
    const c = Board.replay(levelOf(n), 77, 0, swaps)
    assert.deepEqual(c?.at, a.at)
  }
})
test("swaps that are not of this board are refused, not half played", () => {
  assert.equal(Board.replay(levelOf(0), 1, 0, [999]), null)
  const board = new Board(levelOf(0), 1)
  const none = PAIRS.findIndex(([a, b]) => !board.allows(a, b))
  assert.equal(Board.replay(levelOf(0), 1, 0, [none]), null)
})

test("a swap that makes nothing changes nothing and costs nothing", () => {
  const board = new Board(levelOf(3), 5)
  const before = [...board.at]
  for (const [a, b] of PAIRS) if (!board.allows(a, b)) assert.equal(board.play(a, b), null)
  assert.deepEqual(board.at, before)
  assert.equal(board.used, 0)
})

test("in still air they fall down; in a gust they go with it, and the new come from where it blows", () => {
  const rows = ["123412", "341234", "123412", "342134", "100210", "341034"]
  const still = drawn(rows)
  // The 0 of the last row up into the fourth place of the row above makes three.
  const swap = [27, 33] as const
  const down = still.play(...swap)?.steps[0]
  assert.deepEqual(down?.cleared.map((c) => c.cell), [25, 26, 27])
  assert.ok(down?.slides.every((s) => s.to === s.from + COLS))
  assert.ok(down?.fresh.every((f) => f.from < COLS))
  for (let seed = 1, met = new Set<number>(); met.size < 2; seed++) {
    const windy = drawn(rows, { gust: 1 }, seed)
    const { wind } = windy
    met.add(wind)
    const step = windy.play(...swap)?.steps[0]
    assert.equal(windy.untilGust, 0)
    assert.ok(step && step.slides.length > 0)
    assert.ok(step.slides.every((s) => Math.sign(s.to - s.from) === wind && Math.floor(s.to / COLS) === 4), "along the row, with the wind")
    assert.ok(step.fresh.every((f) => f.from % COLS === (wind > 0 ? 0 : COLS - 1)), "from the side it blows from")
  }
})
test("the gust comes with every so-many-th swap, is known before, and never three times from one side", () => {
  for (let seed = 1; seed < 30; seed++) {
    const board = new Board(levelOf(2), seed)
    board.given = 60
    const winds: number[] = []
    const rng = new Rng(seed)
    while (!board.over) {
      const { nextWind, untilGust } = board
      const played = board.play(...rng.pick(board.moves()))
      assert.equal(played?.wind, untilGust === 0 ? nextWind : 0)
      if (played?.wind) winds.push(played.wind)
    }
    assert.ok(winds.every((w, i) => i < 2 || w !== winds[i - 1] || w !== winds[i - 2]))
  }
})

test("five make a whirl, and each power clears what it says", () => {
  const five = drawn(["123412", "341234", "123412", "340234", "001002", "341134"])
  assert.deepEqual(five.play(20, 26)?.steps[0]?.made.map((m) => [m.cell, m.piece.power]), [[26, WHIRL]])
  // A breeze along: the whole row goes.
  const along = drawn(["123412", "341234", "123412", "340234", "0a1342", "341134"])
  const blown = along.play(20, 26)?.steps[0]
  assert.deepEqual(blown?.fired, [{ cell: 25, power: ALONG }])
  assert.deepEqual(blown?.cleared.map((c) => c.cell), [24, 25, 26, 27, 28, 29])
  const updown = drawn(["123412", "341234", "123412", "340234", "0u1342", "341134"])
  assert.deepEqual(updown.play(20, 26)?.steps[0]?.cleared.map((c) => c.cell), [1, 7, 13, 19, 24, 25, 26, 31])
  const about = drawn(["123412", "341234", "123412", "340234", "0w1342", "341134"])
  assert.deepEqual(about.play(20, 26)?.steps[0]?.cleared.map((c) => c.cell), [18, 19, 20, 24, 25, 26, 30, 31, 32])
  const both = drawn(["123412", "341234", "123412", "342134", "1au342", "341134"])
  assert.equal(both.play(25, 26)?.steps[0]?.fired.length, 2)
})
test("four in a line leave one with a breeze", () => {
  const board = drawn(["123412", "341234", "123412", "342034", "400102", "341534"], {})
  board.at[28] = { id: 1, kind: 0, power: 0 }
  const step = board.play(21, 27)?.steps[0]
  assert.deepEqual(step?.made.map((m) => [m.cell, m.piece.power]), [[27, ALONG]])
  assert.equal(step?.cleared.length, 3)
})

test("mist lifts a layer at a time; a sleeper wakes beside a match, a deep one after two; a kite lands on the grass", () => {
  const rows = ["12K412", "341234", "123412", "340234", "001342", "S4D134"]
  const mist = rows.join("").split("").map((_, i) => (i === 24 ? 2 : i === 25 ? 1 : 0))
  const board = drawn(rows, { mist })
  const step = board.play(20, 26)?.steps[0]
  assert.deepEqual(step?.mist, [{ cell: 24, left: 1 }, { cell: 25, left: 0 }])
  assert.deepEqual(step?.stirred.map((s) => [s.cell, s.left]), [[30, 0], [32, 1]])
  const low = drawn(["123412", "341234", "123412", "340234", "05K342", "001134"])
  const landing = low.play(26, 32)
  assert.equal(landing, null, "a kite is swapped only where that makes a match")
  const under = drawn(["123412", "341234", "123412", "342234", "05K042", "100134"])
  const all = under.play(27, 33)
  assert.ok(all?.steps.some((s) => s.landed.length === 1))
  assert.equal(under.left.kites, 0)
})

test("the hint makes a match, and is never the best there is while another is", () => {
  let lower = 0
  for (let seed = 1; seed <= 200; seed++) {
    const board = new Board(levelOf(seed % 80), seed)
    const h = board.hint()
    assert.ok(board.allows(...h))
    const size = (s: readonly [number, number]) => {
      const f = board.foresee(...s)
      return f.power * 100 + f.cleared
    }
    const sizes = board.moves().map(size)
    assert.equal(size(h), Math.min(...sizes))
    if (Math.max(...sizes) > size(h)) lower += 1
  }
  assert.ok(lower > 20)
})
test("the first hand lifts mist, on every deal of the first level, and after the first swap", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const board = new Board(levelOf(0), seed)
    const before = board.left.mist
    assert.ok(board.play(...board.lesson()))
    assert.ok(board.left.mist < before, `seed ${seed}`)
  }
})
test("a child who only follows hints does worse than a careless one", () => {
  let [hints, careless] = [0, 0]
  for (let n = 0; n < LEVELS; n += 3) for (let seed = 1; seed <= 12; seed++) {
    const board = new Board(levelOf(n), seed)
    while (!board.over) board.play(...board.hint())
    hints += Number(board.won)
    careless += Number(playLevel(n, seed, CHILDREN.careless).won)
  }
  assert.ok(hints < careless * 0.85, `${hints} and ${careless}`)
})

const rate = (who: ChildName, from: number, to: number, games = 12) => {
  let won = 0
  for (let n = from; n < to; n++) for (let s = 0; s < games; s++) won += Number(playLevel(n, 9000 + s, CHILDREN[who]).won)
  return won / ((to - from) * games)
}
test("a careless child finishes most levels, blind swaps far fewer, and care pays", () => {
  const [blind, careless, middling, careful] = [rate("blind", 0, LEVELS), rate("careless", 0, LEVELS), rate("middling", 0, LEVELS), rate("careful", 0, LEVELS)]
  assert.ok(careless > 0.66, `careless ${careless}`)
  assert.ok(blind < careless * 0.72, `blind ${blind}, careless ${careless}`)
  assert.ok(middling > careless + 0.05 && careful > careless + 0.05, `${careless} ${middling} ${careful}`)
  assert.ok(rate("careless", 0, 8, 30) > 0.88, "the first garden is for everyone")
  assert.ok(rate("careful", 72, 80, 30) < 0.9, "the last is not")
})
test("the swaps added after running out help", () => {
  const with8 = (extra: number) => {
    let won = 0
    for (let n = 40; n < 80; n++) for (let s = 0; s < 8; s++) won += Number(playLevel(n, s + 1, CHILDREN.careless, extra).won)
    return won
  }
  assert.ok(with8(8) > with8(0) * 1.15)
})

test("thirty things to find, each further on than the last, and all of them in the end", () => {
  assert.equal(new Set(FINDS).size, FINDS.length)
  for (const [i] of FINDS.entries()) {
    assert.equal(grown(growsAt(i) - 1), i)
    assert.equal(grown(growsAt(i)), i + 1)
  }
  assert.equal(grown(1e6), FINDS.length)
  assert.equal(growing(1e6), null)
  assert.ok((growing(0)?.share ?? 1) === 0)
})
