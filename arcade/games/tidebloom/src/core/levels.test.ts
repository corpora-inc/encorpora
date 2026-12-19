// Every hand-made level is proven: the solver's line of play replays to a
// win, and the budget is that line plus honest slack.

import assert from "node:assert/strict"
import { test } from "node:test"

import { SPECIES } from "./creatures.ts"
import { Game } from "./game.ts"
import { LEVELS, LEVELS_PER_WORLD, levelSetup, shellsFor, slackFor, WORLDS } from "./levels.ts"
import PROOFS from "./proofs.json" with { type: "json" }
import { solve } from "./solver.ts"

const proofs = PROOFS as Record<string, { moves: number[][]; score: number }>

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
    if (level.data.teach) assert.equal(level.budget, null)
    else assert.equal(level.budget, proof.moves.length + slackFor(proof.moves.length, level.world))
    assert.equal(shellsFor(level, proof.moves.length), 3)
  })
}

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

test("shells: three near the solver's pace, two within half the slack, one for any win", () => {
  const level = LEVELS.find((l) => (l.par ?? 0) >= 8) ?? LEVELS[8]
  assert.ok(level?.par)
  const par = level.par
  const half = Math.ceil(slackFor(par, level.world) / 2)
  assert.equal(shellsFor(level, par + 1), 3)
  assert.equal(shellsFor(level, par + 2), half >= 2 ? 2 : 1)
  assert.equal(shellsFor(level, par + half), 2)
  assert.equal(shellsFor(level, par + half + 1), 1)
})
