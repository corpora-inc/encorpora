// The dealer's promise, checked: over many seeded runs, every tray it deals
// can be placed in full, or no three pieces of the pool could have been. The
// "could not" is checked by a separate search here, on the full board, with
// none of the dealer's code.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Board } from "./board.ts"
import { canPlaceAll, deal } from "./dealer.ts"
import { Game } from "./game.ts"
import { carelessMove } from "./players.ts"
import { parsePool } from "./pool.ts"
import { Rng } from "./rng.ts"
import { type Pool, POOLS, poolShapes, SHAPES } from "./shapes.ts"

/** Independent of the dealer: can these pieces all go down, in some order, on this board? */
function naivePlaceAll(board: Board, pieces: number[]): boolean {
  if (pieces.length === 0) return true
  for (let i = 0; i < pieces.length; i++) {
    const shape = SHAPES[pieces[i] as number] as (typeof SHAPES)[number]
    const rest = pieces.filter((_, j) => j !== i)
    for (let y = 0; y < board.h; y++) {
      for (let x = 0; x < board.w; x++) {
        if (!board.fits(shape, x, y)) continue
        const next = board.clone()
        next.place(shape, x, y)
        if (naivePlaceAll(next, rest)) return true
      }
    }
  }
  return false
}

function anyTriple(board: Board, pool: Pool): boolean {
  const ids = poolShapes(pool).map((p) => p.shape)
  for (let i = 0; i < ids.length; i++) {
    for (let j = i; j < ids.length; j++) {
      for (let k = j; k < ids.length; k++) {
        if (naivePlaceAll(board, [ids[i] as number, ids[j] as number, ids[k] as number])) return true
      }
    }
  }
  return false
}

const empty8 = () => parsePool(Array.from({ length: 8 }, () => "........"))

test("the dealer's own search agrees with a separate one on crowded boards", () => {
  const rng = new Rng(7)
  for (let n = 0; n < 60; n++) {
    const b = empty8()
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (rng.next() < 0.62) b.setTile(x, y, 1)
    const pieces = [rng.int(SHAPES.length - 1), rng.int(SHAPES.length - 1), rng.int(SHAPES.length - 1)]
    assert.equal(canPlaceAll(b.grid, pieces), naivePlaceAll(b, pieces), `board ${n}`)
  }
})

test("over 80 careless endless runs, every unplaceable tray had no placeable alternative", () => {
  let deals = 0
  let unplaceable = 0
  let searched = 0
  let stuck = 0
  for (let seed = 1; seed <= 80; seed++) {
    const rng = new Rng(seed * 977)
    const g = new Game({ mode: "endless", board: empty8(), goals: [], budget: null, pool: POOLS.easy, seed })
    const check = () => {
      deals++
      const pieces = g.tray.filter((t): t is number => t !== null)
      if (naivePlaceAll(g.board, pieces)) return
      unplaceable++
      assert.equal(anyTriple(g.board, g.pool()), false, `seed ${seed}, deal ${g.turn}: a placeable tray existed`)
    }
    check()
    for (let i = 0; i < 160 && !g.over; i++) {
      const m = carelessMove(g, rng)
      if (!m) break
      const r = g.play(m[0], m[1], m[2])
      if (r.dealKind === "searched") searched++
      if (r.dealt) check()
    }
    if (g.over === "stuck") stuck++
  }
  console.log(`deals ${deals}, unplaceable ${unplaceable}, searched ${searched}, runs ended with no room ${stuck}`)
  assert.ok(deals > 600, `${deals} deals checked`)
  // The runs must reach full boards, or the test proves nothing (crowded boards below reach the search itself).
  assert.ok(stuck > 40, `${stuck} runs ended with no room`)
})

test("a deal is three pieces from the pool, and a seed deals the same every time", () => {
  const b = empty8()
  const a = deal(b.grid, new Rng(5), { pool: POOLS.full })
  const c = deal(b.grid, new Rng(5), { pool: POOLS.full })
  assert.deepEqual(a, c)
  const allowed = new Set(poolShapes(POOLS.full).map((p) => p.shape))
  for (const p of a.pieces) assert.ok(allowed.has(p))
})

test("the gentle dealer offers a clear when one can be offered", () => {
  const b = parsePool(["........", "........", "........", "1111.111", "........", "........", "........", "........"])
  for (let seed = 1; seed <= 30; seed++) {
    const { pieces } = deal(b.grid, new Rng(seed), { pool: POOLS.tiny, gentle: true })
    const g = b.clone()
    const clears = pieces.some((id) => {
      const shape = SHAPES[id] as (typeof SHAPES)[number]
      return g.grid.placements(shape).some((p) => {
        const t = g.clone()
        return t.place(shape, p & 15, p >> 4).rows.length > 0
      })
    })
    assert.ok(clears, `seed ${seed}`)
  }
})

test("a full board deals nothing that fits, and says so", () => {
  const b = parsePool(Array.from({ length: 8 }, () => "11111111"))
  const r = deal(b.grid, new Rng(1), { pool: POOLS.full })
  assert.equal(r.kind, "none")
})

test("on 400 crowded boards, the dealer deals a placeable tray exactly when one exists", () => {
  const rng = new Rng(31)
  const kinds: Record<string, number> = {}
  for (let n = 0; n < 400; n++) {
    const b = empty8()
    const density = 0.72 + rng.next() * 0.2
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (rng.next() < density) b.setTile(x, y, 1)
    const pool = n % 2 ? POOLS.full : POOLS.easy
    const r = deal(b.grid, new Rng(n), { pool })
    kinds[r.kind] = (kinds[r.kind] ?? 0) + 1
    const placeable = naivePlaceAll(b, r.pieces)
    if (r.kind === "random" || r.kind === "searched") assert.ok(placeable, `board ${n}: dealt ${r.kind} but cannot place`)
    else assert.equal(anyTriple(b, pool), false, `board ${n}: dealt ${r.kind} while a placeable tray existed`)
  }
  console.log(`crowded deals: ${JSON.stringify(kinds)}`)
  assert.ok((kinds["searched"] ?? 0) > 0 && (kinds["partial"] ?? 0) + (kinds["none"] ?? 0) > 0, JSON.stringify(kinds))
})
