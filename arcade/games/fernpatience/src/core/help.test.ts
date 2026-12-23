// What a hint gives: a look round, a few whole moves, and a word when the way
// is lost. Whether that plays the game is tools/children.test.ts.

import assert from "node:assert/strict"
import { test } from "node:test"

import pools from "./deals.json" with { type: "json" }
import { Game, KEEP_MOVES } from "./game.ts"
import { Help, movable, Rounds, shows } from "./help.ts"
import { Mind } from "./mind.ts"
import { simpleStep } from "./players.ts"
import { Rng } from "./rng.ts"
import { canMove, DRAW, legalMoves } from "./rules.ts"
import { VARIANTS } from "./variants.ts"

const think = (mind: Mind) => {
  while (mind.thinking) mind.step(100)
}
const begin = (v: (typeof VARIANTS)[number]["id"], mood: "gentle" | "kind", i: number) => {
  const game = new Game({ variant: v, mood, seed: pools[v][mood][i] as number })
  const mind = new Mind()
  mind.start(game)
  think(mind)
  return { game, mind, help: new Help() }
}

test("the first press lights the cards that can be moved and says nothing of which; the second shows one move, so many in a deal", () => {
  for (const v of VARIANTS) {
    const { game, mind, help } = begin(v.id, "gentle", 0)
    const leaves = shows("gentle")
    for (let i = 0; i < leaves; i++) {
      const lit = help.ask(game, mind)
      assert.ok(lit.kind === "lit" && lit.cards.length > 0, v.name)
      const shown = help.ask(game, mind)
      assert.ok(shown.kind === "show" && canMove(game.state, shown.move), v.name)
      game.play(shown.move)
      mind.follow(game, shown.move)
    }
    for (let i = 0; i < 4; i++) assert.equal(help.ask(game, mind).kind, "lit", "then the cards, as often as asked")
    // Left, kept and taken up again: no more of them.
    const again = Game.from(JSON.parse(JSON.stringify(game.toData()))) as Game
    assert.equal(again.shown, leaves)
    assert.equal(again.again().shown, leaves)
  }
})

test("a card that is lit can be moved, and is not the only one it could be: poor moves are lit as well as good", () => {
  let many = 0
  for (const v of VARIANTS) for (let i = 0; i < 20; i++) {
    const { game } = begin(v.id, "gentle", i)
    const lit = movable(game.state)
    const from = lit.filter((l) => l.from !== DRAW).length + (lit.some((l) => l.from === DRAW) ? 1 : 0)
    if (from > 1) many++
    for (const l of lit) assert.ok(legalMoves(game.state).some((m) => (l.from === DRAW ? m === DRAW : m >= 0 && (m & 31) === l.from && m >> 10 === l.n)))
  }
  assert.ok(many >= 100, `${many} of 120 leave a choice`)
})

test("whoever turns the pile round and round with nothing changed is spoken to within two rounds", () => {
  for (const v of ["classic", "three"] as const) {
    const { game } = begin(v, "kind", 4)
    const rounds = new Rounds()
    rounds.start(game.state)
    let turned = 0
    while (!rounds.still) {
      const step = game.play(DRAW)
      assert.ok(step)
      if (step.recycled) turned++
      rounds.note(game.state, step.recycled)
      assert.ok(turned <= 2)
    }
    assert.equal(turned, 2)
  }
})

test("a simple child whose way is lost while moves are left is always spoken to", () => {
  for (const v of VARIANTS) for (let i = 0; i < 10; i++) {
    const { game } = begin(v.id, "kind", i * 3)
    const rounds = new Rounds()
    const rng = new Rng(50 + i)
    rounds.start(game.state)
    for (let k = 0; k < KEEP_MOVES && !game.won && !rounds.still; k++) {
      const m = simpleStep(game.state, rng)
      if (m === null) break
      rounds.note(game.state, game.play(m)?.recycled ?? false)
      if (k > 900) assert.fail(`${v.name} ${i}: still going after ${k} moves`)
    }
  }
})

test("a deal that can hold no more moves says so, and one can be taken back", () => {
  const game = new Game({ variant: "classic", mood: "kind", seed: pools.classic.kind[0] as number })
  while (game.play(DRAW));
  assert.equal(game.moves.length, KEEP_MOVES)
  assert.equal(game.full, true)
  assert.ok(game.undo())
  assert.equal(game.full, false)
})
