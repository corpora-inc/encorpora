// The rules: pieces, clears around rocks, kelp, crusts, the puffer, the
// swell and the score, undo, and a game saved and resumed.

import assert from "node:assert/strict"
import { test } from "node:test"

import { BUD, PEARL, SLEEPER } from "./board.ts"
import { Game, SWELL_MAX, TIDE, LINE_ENDLESS } from "./game.ts"
import { parsePool } from "./pool.ts"
import { CRUST, POOLS, PUFFER, SHAPES, shapeByName } from "./shapes.ts"

const S = (name: string) => shapeByName(name)

const game = (art: string[], who: string[] = [], seed = 1) => {
  const board = parsePool(art, who)
  return new Game({ mode: "endless", board, goals: [], budget: null, pool: POOLS.full, seed })
}

test("every piece is connected or a bubble pair, and never larger than 3 by 5", () => {
  assert.equal(SHAPES.length, 45)
  for (const s of SHAPES) {
    assert.ok(s.cells.length >= 1 && s.cells.length <= 9, s.name)
    assert.ok(s.w <= 5 && s.h <= 5, s.name)
    assert.equal(
      s.rows.reduce((n, r) => n + r.toString(2).replace(/0/g, "").length, 0),
      s.cells.length,
      s.name,
    )
  }
  assert.equal(SHAPES[PUFFER]?.special, "puffer")
})

test("a full row clears and frees the friend asleep in it", () => {
  const b = parsePool(["......", "11@.11", "......"], ["crab"])
  const out = b.place(S("twin-h"), 2, 1)
  assert.deepEqual(out.rows, [1])
  assert.deepEqual(out.cols, [])
  assert.equal(out.removed.length, 6)
  assert.equal(out.freed.length, 1)
  assert.equal(b.grid.solid[1], 0)
  assert.equal(b.count(SLEEPER), 0)
})

test("a column clears; a row and a column at once clear their cross once", () => {
  const b = parsePool(["1.....", "1.....", "1.....", ".11111", "1.....", "1....."])
  const out = b.place(S("pebble"), 0, 3)
  assert.deepEqual(out.rows, [3])
  assert.deepEqual(out.cols, [0])
  assert.equal(out.removed.length, 11)
  assert.equal(b.grid.openCells(), 36)
})

test("a line runs around rocks", () => {
  const b = parsePool(["#.....#", "..#....", "......."])
  // Row 0 has five real cells.
  b.place(S("long-h"), 1, 0)
  assert.equal(b.grid.isSolid(3, 0), false, "row 0 cleared")
  // Row 1: rock at x=2.
  b.place(S("twin-h"), 0, 1)
  const out = b.place(S("bar-h"), 3, 1)
  assert.deepEqual(out.rows, [1])
})

test("kelp blocks a cell and stops its line, until a clear beside it cuts it", () => {
  const b = parsePool(["......", "..~...", "11.111", "......"])
  assert.equal(b.fits(S("pebble"), 2, 1), false)
  // Row 1 cannot clear with the kelp in it.
  b.place(S("twin-h"), 0, 1)
  b.place(S("stick-h"), 3, 1)
  assert.equal(b.grid.isSolid(0, 1), true)
  // Row 2 clears; the kelp above its gap is cut.
  const out = b.place(S("pebble"), 2, 2)
  assert.deepEqual(out.rows, [2])
  assert.deepEqual(out.kelpCut, [{ x: 2, y: 1 }])
  assert.equal(b.fits(S("pebble"), 2, 1), true)
})

test("a hard crust cracks on its first clear and goes on its second; a friend under it waits", () => {
  const b = parsePool(["C11.11", "......", "......"], ["octopus"])
  const first = b.place(S("pebble"), 3, 0)
  assert.equal(first.cracked.length, 1)
  assert.equal(first.freed.length, 0)
  assert.equal(b.mat[0], CRUST)
  assert.equal(b.isHard(0, 0), false)
  b.place(S("long-h"), 1, 0)
  assert.equal(b.mat[0], 0)
  assert.equal(b.count(SLEEPER), 0)
})

test("a puffer sweeps the 3×3 around it: tiles, kelp, friends, buds and pearls", () => {
  const b = parsePool(["1@~.", "*.1.", "o3x.", "...."], ["crab"])
  const out = b.place(S("puffer"), 1, 1)
  assert.ok(out.puff)
  assert.equal(out.freed.length, 1)
  assert.equal(out.bloomed.length, 1)
  assert.equal(out.pearls.length, 1)
  assert.equal(out.kelpCut.length, 1)
  assert.equal(b.count(BUD) + b.count(PEARL) + b.count(SLEEPER), 0)
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) assert.equal(b.grid.isSolid(x, y), false, `${x},${y}`)
})

/** A line's points: in a level, and in endless, where the sea star has its share. */
const LINES = [["level", 10], ["endless", LINE_ENDLESS]] as const
/** An empty goal far off, so that a level goes on. */
const open = (mode: "level" | "endless", art: string[]) => new Game({ mode, board: parsePool(art), goals: mode === "level" ? [{ kind: "score", need: 1e6 }] : [], budget: null, pool: POOLS.full, seed: 7 })

for (const [mode, line] of LINES) test(`the swell rises with each clear and falls after a tray without one: ${mode}`, () => {
  const g = open(mode, ["........", "........", "........", "........", "........", "........", "........", "........"])
  // Fill row 0 bit by bit, using whatever the tray holds, through the public play API.
  const rowClear = (y: number) => {
    for (let x = 0; x < 8; x++) g.board.setTile(x, y, 1)
  }
  // A crafted clear: a row one cell short, then a pebble in the tray.
  const clearOnce = () => {
    rowClear(5)
    g.board.grid.solid[5] = 0b01111111
    g.board.mat[g.board.index(7, 5)] = 0
    g.tray = [shapeByName("pebble").id, null, null]
    return g.play(0, 7, 5)
  }
  const a = clearOnce()
  assert.equal(a.swell, 1)
  assert.equal(a.clearPoints, line)
  const b = clearOnce()
  assert.equal(b.swell, 2)
  assert.equal(b.clearPoints, line * 2)
  for (let i = 0; i < TIDE; i++) {
    g.tray = [shapeByName("pebble").id, null, null]
    g.play(0, i, 0)
  }
  assert.equal(g.swell, 0)
  for (let i = 0; i < SWELL_MAX + 2; i++) clearOnce()
  assert.equal(g.swell, SWELL_MAX)
})

for (const [mode, line] of LINES) test(`two lines at once are worth four times one: ${mode}`, () => {
  const g = open(mode, ["........", "........", "1111111.", "1111111.", "........", "........", "........", "........"])
  g.tray = [shapeByName("twin-v").id, null, null]
  const r = g.play(0, 7, 2)
  assert.equal(r.outcome.rows.length, 2)
  assert.equal(r.clearPoints, line * 4)
})

test("undo takes a placement back, friends and all", () => {
  const g = game(["......", "11@.11", "......", "......", "......", "......"], ["crab"])
  g.tray = [shapeByName("twin-h").id, shapeByName("pebble").id, null]
  const before = JSON.stringify(g.toData())
  g.play(0, 2, 1)
  assert.equal(g.freed, 1)
  assert.equal(g.undo(), true)
  assert.equal(JSON.stringify(g.toData()), before)
  assert.equal(g.undo(), false)
})

test("a game saved and restored plays on the same", () => {
  const a = game(["........", "..@.....", "........", "........", "........", "........", ".....@..", "........"], ["crab", "star"], 99)
  const mid = new Game({ mode: "endless", board: parsePool(["........", "..@.....", "........", "........", "........", "........", ".....@..", "........"], ["crab", "star"]), goals: [], budget: null, pool: POOLS.full, seed: 99 })
  // Play a few moves on both with the same choices, then save one and restore into a fresh game.
  const playFirst = (g: Game) => {
    for (let slot = 0; slot < 3; slot++) {
      const id = g.tray[slot]
      if (id === null || id === undefined) continue
      const p = g.board.grid.placements(SHAPES[id] as (typeof SHAPES)[number])[0]
      if (p === undefined) continue
      g.play(slot, p & 15, p >> 4)
      return true
    }
    return false
  }
  for (let i = 0; i < 7; i++) {
    playFirst(a)
    playFirst(mid)
  }
  const data = JSON.parse(JSON.stringify(mid.toData()))
  const fresh = game(["........", "..@.....", "........", "........", "........", "........", ".....@..", "........"], ["crab", "star"], 99)
  assert.equal(fresh.restore(data), true)
  for (let i = 0; i < 9; i++) {
    playFirst(a)
    playFirst(fresh)
  }
  assert.deepEqual(fresh.toData(), a.toData())
  assert.equal(fresh.restore({ board: { w: 2 } }), false)
})

test("a wave washes three lines clean and leaves a tray that fits", () => {
  const art = Array.from({ length: 8 }, (_, y) => (y === 3 ? "1111.111" : "11111111".slice(0, 7) + (y % 2 ? "." : "1")))
  const g = game(art)
  const washed = g.wave()
  assert.ok(washed.removed.length >= 18)
  assert.equal(g.revived, true)
  assert.equal(g.stuck(), false)
})

test("in a level the tide comes in when nothing fits: it wakes what sleeps under it, and is counted", () => {
  // A full pool with holes no big piece fits, and a crab asleep in one hole.
  const art = ["1111.111", "11111111", ".1111111", "1111111.", "@1111111", "11111.11", "11111111", "111.1111"]
  const setup = () => {
    const board = parsePool(art, ["crab"])
    return new Game({ mode: "level", board, goals: [{ kind: "free", need: 1 }], budget: 20, pool: POOLS.full, seed: 3 })
  }
  const g = setup()
  const big = shapeByName("big").id
  g.tray = [big, big, big]
  const fresh = setup()
  fresh.restore(g.toData())
  assert.equal(fresh.tides, 1, "the tide came in once")
  assert.equal(fresh.freed, 1, "the crab woke")
  assert.equal(fresh.over, "won", "a level is never lost: here the tide even finished it")
  // Endless is different: nothing fits, the run ends.
  const e = game(art, ["crab"])
  e.tray = [big, big, big]
  const ef = game(art, ["crab"])
  ef.restore(e.toData())
  assert.equal(ef.over, "stuck")
  assert.equal(ef.tides, 0)
})
