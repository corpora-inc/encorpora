// Every hand-made level is proven: the solver's line of play replays to a
// win (its par), the careful player who always takes the hint wins too, and
// the budget leaves honest room for both.

import assert from "node:assert/strict"
import { test } from "node:test"

import { SPECIES } from "./creatures.ts"
import { Game } from "./game.ts"
import { budgetFor, LEVELS, LEVELS_PER_WORLD, levelSetup, type Proof, shellsFor, twoLine, WORLDS } from "./levels.ts"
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
  test(`level ${level.number}, ${level.data.name}: the solver's line wins three shells, with no tide`, () => {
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
    assert.equal(game.tides, 0)
    assert.equal(game.score, proof.score)
    assert.equal(level.budget, budgetFor(proof.moves.length, proof.hint, level.data.room))
    assert.ok(proof.moves.length + 3 <= (level.budget as number), "a planner has room to spare")
    assert.equal(shellsFor(level, proof.moves.length, game.tides), 3)
  })

  test(`level ${level.number}, ${level.data.name}: following the hints wins three shells, with no tide`, () => {
    const game = new Game(levelSetup(level))
    for (let i = 0; i < 300 && !game.over; i++) {
      const m = carefulMove(game)
      assert.ok(m, "the hint always has a move until the end")
      game.play(m[0], m[1], m[2])
    }
    assert.equal(game.over, "won")
    assert.equal(game.tides, 0, "the hints never need the tide")
    assert.equal(game.moves, proofs[String(level.number)]?.hint)
    assert.ok(game.moves + 2 <= (level.budget as number), `${game.moves} of ${level.budget}`)
    assert.equal(shellsFor(level, game.moves, game.tides), 3)
  })
}

test("no level can be lost: a careless young player finishes every one, the tide helping when nothing fits", () => {
  for (const level of LEVELS) {
    for (let r = 0; r < 3; r++) {
      const rng = new Rng(500 + r * 7919)
      const game = new Game(levelSetup(level))
      for (let i = 0; i < 400 && !game.over; i++) {
        const m = carelessMove(game, rng)
        assert.ok(m, `level ${level.number}: something always fits`)
        game.playAhead(m[0], m[1], m[2])
      }
      assert.equal(game.over, "won", `level ${level.number}, careless run ${r}`)
      assert.ok(shellsFor(level, game.moves, game.tides) >= 1)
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

test("the teaching levels need only a few moves", () => {
  for (const level of LEVELS.slice(0, 3)) {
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

test("shells: three within the line, two within half as much again, one for finishing at all; each tide costs one", () => {
  const level = LEVELS.find((l) => (l.budget ?? 0) >= 12)
  assert.ok(level?.budget)
  const three = level.budget
  const two = twoLine(three)
  assert.ok(two >= three + 4)
  assert.equal(shellsFor(level, three), 3)
  assert.equal(shellsFor(level, three + 1), 2)
  assert.equal(shellsFor(level, two), 2)
  assert.equal(shellsFor(level, two + 1), 1)
  assert.equal(shellsFor(level, 500), 1)
  assert.equal(shellsFor(level, 1, 1), 2)
  assert.equal(shellsFor(level, three + 1, 1), 1)
  assert.equal(shellsFor(level, 1, 5), 1, "never fewer than one")
})
