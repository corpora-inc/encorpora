// Every hand-made level is proven: the solver's line of play replays to a
// win (its par), the careful player who always takes the hint wins too, and
// the budget leaves honest room for both.

import assert from "node:assert/strict"
import { test } from "node:test"

import { SPECIES } from "./creatures.ts"
import { Game } from "./game.ts"
import { budgetFor, LEVELS, LEVELS_PER_WORLD, levelSetup, type Proof, shellsFor, WORLDS } from "./levels.ts"
import { carefulMove, carelessMove } from "./players.ts"
import { Rng } from "./rng.ts"
import PROOFS from "./proofs.json" with { type: "json" }
import { solve } from "./solver.ts"

const proofs = PROOFS as Record<string, Proof>

test(`${WORLDS.length} worlds of ${LEVELS_PER_WORLD}`, () => {
  assert.equal(LEVELS.length, WORLDS.length * LEVELS_PER_WORLD)
  assert.equal(new Set(LEVELS.map((l) => l.data.name)).size, LEVELS.length, "names are unique")
})

for (const level of LEVELS) {
  test(`level ${level.number}, ${level.data.name}: the solver's line wins within the budget`, () => {
    const proof = proofs[String(level.number)]
    assert.ok(proof, "a proof is recorded (node tools/solve.ts)")
    assert.equal(level.par, proof.moves.length)
    const game = new Game(levelSetup(level))
    for (const [slot, x, y] of proof.moves as [number, number, number][]) {
      assert.equal(game.over, null, "the game is not over before the line ends")
      assert.ok(game.fits(slot, x, y), `move ${slot},${x},${y} fits`)
      game.play(slot, x, y)
    }
    assert.equal(game.over, "won")
    assert.equal(game.score, proof.score)
    assert.equal(level.budget, budgetFor(level.world, proof.moves.length, proof.hint))
    if (level.budget !== null) assert.ok(proof.moves.length + 3 <= level.budget, "a planner has room to spare")
    assert.equal(shellsFor(level, proof.moves.length), 3)
  })

  test(`level ${level.number}, ${level.data.name}: following the hints wins within the budget`, () => {
    const game = new Game(levelSetup(level))
    for (let i = 0; i < 300 && !game.over; i++) {
      const m = carefulMove(game)
      assert.ok(m, "the hint always has a move until the end")
      game.play(m[0], m[1], m[2])
    }
    assert.equal(game.over, "won")
    assert.equal(game.moves, proofs[String(level.number)]?.hint)
    if (level.budget !== null) assert.ok(game.moves + 2 <= level.budget, `${game.moves} of ${level.budget}`)
  })
}

test("the first world cannot be lost: no budget, and when nothing fits the tide comes in", () => {
  for (const level of LEVELS.filter((l) => l.world > 0)) assert.ok(level.budget !== null)
  for (const level of LEVELS.filter((l) => l.world === 0)) {
    assert.equal(level.budget, null)
    // A careless young player, who drops pieces anywhere, finishes every time.
    for (let r = 0; r < 12; r++) {
      const rng = new Rng(500 + r * 7919)
      const game = new Game(levelSetup(level))
      for (let i = 0; i < 400 && !game.over; i++) {
        const m = carelessMove(game, rng)
        if (!m) break
        game.playAhead(m[0], m[1], m[2])
      }
      assert.equal(game.over, "won", `level ${level.number}, careless run ${r}`)
    }
  }
})

test("every world's friends sleep in its own levels, and each world's levels free all six", () => {
  for (let w = 0; w < WORLDS.length; w++) {
    const named = new Set(LEVELS.filter((l) => l.world === w).flatMap((l) => l.data.who ?? []))
    const own = SPECIES.filter((s) => s.world === w).map((s) => s.key)
    for (const key of named) assert.ok(own.includes(key), `${key} belongs to world ${w}`)
    for (const key of own) assert.ok(named.has(key), `${key} sleeps somewhere in world ${w}`)
  }
})

test("the teaching levels have no budget and the first three need only a few moves", () => {
  for (const level of LEVELS.slice(0, 3)) {
    assert.equal(level.budget, null)
    assert.ok((level.par ?? 99) <= 3)
  }
})

test("the solver itself finds a line through a level from scratch", () => {
  const level = LEVELS[4]
  assert.ok(level)
  const found = solve(new Game(levelSetup(level, null)), { beam: 60, maxMoves: 30 })
  assert.ok(found)
  assert.ok(found.moves.length <= (level.budget ?? 99))
})

test("shells: three near the solver's pace, two within half the room, one for any win", () => {
  const level = LEVELS.find((l) => l.world > 0 && (l.budget ?? 0) - (l.par ?? 0) >= 8)
  assert.ok(level?.par && level.budget)
  const par = level.par
  const half = Math.ceil((level.budget - par) / 2)
  assert.equal(shellsFor(level, par + 1), 3)
  assert.equal(shellsFor(level, par + 2), 2)
  assert.equal(shellsFor(level, par + half), 2)
  assert.equal(shellsFor(level, par + half + 1), 1)
  assert.equal(shellsFor(level, level.budget), 1)
})
