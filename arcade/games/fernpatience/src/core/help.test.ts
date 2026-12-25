// What a hint gives: a look round, a few whole moves, and a word when the way
// is lost. Whether that plays the game is tools/children.test.ts.

import assert from "node:assert/strict"
import { test } from "node:test"

import pools from "./deals.json" with { type: "json" }
import { Game, KEEP_MOVES } from "./game.ts"
import { Help, LEAF, leavesOf, movable, NEW, Rounds, STRETCH, TRIED } from "./help.ts"
import { Mind } from "./mind.ts"
import { simpleStep } from "./players.ts"
import { Rng } from "./rng.ts"
import { canMove, DRAW, legalMoves, reach } from "./rules.ts"
import { VARIANTS } from "./variants.ts"
import { LOST } from "./lost.ts"

const think = (mind: Mind) => {
  while (mind.thinking) mind.step(100)
}
const begin = (v: (typeof VARIANTS)[number]["id"], mood: "gentle" | "kind", i: number) => {
  const game = new Game({ variant: v, mood, seed: pools[v][mood][i] as number })
  const mind = new Mind()
  mind.start(game)
  think(mind)
  const help = new Help()
  help.start(game)
  return { game, mind, help }
}

test("the first press lights the cards that can be moved and says nothing of which; the second leads until something new comes, and takes a leaf", () => {
  for (const v of VARIANTS) {
    const { game, mind, help } = begin(v.id, "gentle", 0)
    const leaves = leavesOf(game.deal)
    for (let i = 0; i < leaves && !game.won; i++) {
      const lit = help.ask(game, mind)
      assert.ok(lit.kind === "lit" && lit.cards.length > 0, v.name)
      const shown = help.ask(game, mind)
      assert.ok(shown.kind === "show" && canMove(game.state, shown.move), v.name)
      assert.equal(game.shown, i + 1)
      let steps = 0
      for (let m: number | null = shown.move; m !== null; m = help.leads(game, mind)) {
        const far = reach(game.state)
        game.play(m)
        mind.follow(game, m)
        help.moved(game)
        assert.ok(++steps <= STRETCH)
        assert.equal(game.led === 0, reach(game.state) > far || steps === STRETCH, "it ends with something new")
      }
    }
    assert.equal(game.shown, leaves, "no leaf grows from what the paw did")
    for (let i = 0; i < 4; i++) assert.equal(help.ask(game, mind).kind, "lit", "then the cards, as often as asked")
    // Left, kept and taken up again: no more of them.
    const again = Game.from(JSON.parse(JSON.stringify(game.toData()))) as Game
    assert.equal(again.shown, leaves)
    assert.equal(again.again().shown, leaves)
  }
})

test("a leaf grows back for new things a child brings about alone, not for what is done with the cards lit", () => {
  for (const alone of [true, false]) {
    const { game, mind, help } = begin("classic", "gentle", 0)
    game.shown = 2
    let fresh = 0
    for (const m of [...(mind.line ?? [])]) {
      const far = game.far
      if (!alone) help.ask(game, mind)
      game.led = 0
      if (!game.play(m)) break
      mind.follow(game, m)
      help.moved(game)
      if (game.far > far) fresh++
      if (fresh === LEAF / NEW) break
    }
    assert.equal(game.shown, alone ? 1 : 2)
  }
})

test("the paw's own move, taken back and made again and again, grows nothing", () => {
  const { game, mind, help } = begin("classic", "gentle", 0)
  help.ask(game, mind)
  const a = help.ask(game, mind)
  assert.equal(a.kind, "show")
  if (a.kind !== "show") return
  game.play(a.move)
  help.moved(game)
  const { shown } = game
  for (let i = 0; i < 40; i++) {
    game.undo()
    game.play(a.move)
    help.moved(game)
  }
  assert.equal(game.shown, shown)
})

test("a leaf grows back for trying, too, when nothing new comes of it; but not for turning the pile, nor for the same table again", () => {
  const pile = begin("classic", "gentle", 0)
  pile.game.shown = 2
  for (let i = 0; i < 40; i++) {
    pile.game.play(DRAW)
    pile.help.moved(pile.game)
  }
  assert.deepEqual([pile.game.shown, pile.game.grown], [2, 0])
  const { game, help } = begin("burrows", "gentle", 0)
  game.shown = 2
  const lay = (m: number) => {
    game.far = 1e9
    assert.ok(game.play(m))
    help.moved(game)
  }
  const moves = () => legalMoves(game.state).filter((m) => game.can(m))
  const first = moves()[0] as number
  for (let i = 0; i < 30; i++) {
    lay(first)
    game.undo()
  }
  assert.deepEqual([game.shown, game.grown], [2, TRIED])
  // Left, and taken up again with a card laid: neither the opening table nor the one it was left at is new.
  lay(first)
  help.start(game)
  const { grown } = game
  game.undo()
  lay(first)
  assert.equal(game.grown, grown)
  const rng = new Rng(3)
  let tries = 0
  while (game.shown === 2 && tries < 100) {
    lay(rng.pick(moves()))
    tries++
  }
  assert.equal(game.shown, 1)
  assert.ok(tries >= LEAF / TRIED - 1, `${tries} tries`)
  // And half a leaf from a save of before is half a leaf still.
  const old = { ...game.toData(), g: 1 }
  assert.equal(Game.from(JSON.parse(JSON.stringify(old)))?.grown, NEW)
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

test("the deal the layout walk loses by play is truly lost: a way from its start, and none from there", () => {
  const { seed, moves } = LOST
  const game = new Game({ variant: "classic", mood: "kind", seed })
  for (const m of moves) assert.ok(game.play(m))
  const mind = new Mind()
  mind.start(game)
  think(mind)
  assert.deepEqual([mind.line, mind.lost, mind.stuck], [null, true, false])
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
