// Every hand-made level is proven: the solver's line of play replays to a
// win (its par), the careful player who always takes the hint wins too, and
// the budget leaves honest room for both.

import assert from "node:assert/strict"
import { test } from "node:test"

import { SPECIES } from "./creatures.ts"
import { Game } from "./game.ts"
import { atStake, budgetFor, HAND_WORLDS, LEVELS, LEVELS_PER_WORLD, levelSetup, type Proof, seaBudget, shellsByLines, shellsFor, twoLine, WORLDS } from "./levels.ts"
import { carefulMove, carelessMove, middleMove } from "./players.ts"
import { Rng } from "./rng.ts"
import PROOFS from "./proofs.json" with { type: "json" }
import { moves, solve } from "./solver.ts"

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
    assert.equal(level.budget, level.data.fixed ? seaBudget(proof.moves.length) : budgetFor(proof.moves.length, proof.hint, level.data.room))
    assert.ok(proof.moves.length + 2 <= (level.budget as number), "a planner has room to spare")
    assert.equal(shellsFor(level, proof.moves.length, game.tides), 3)
  })

  test(`level ${level.number}, ${level.data.name}: following the hints wins ${level.data.fixed ? "it" : "three shells"}, with no tide`, () => {
    const game = new Game(levelSetup(level))
    for (let i = 0; i < 300 && !game.over; i++) {
      const m = carefulMove(game)
      assert.ok(m, "the hint always has a move until the end")
      game.play(m[0], m[1], m[2])
    }
    assert.equal(game.over, "won")
    assert.equal(game.tides, 0, "the hints never need the tide")
    assert.equal(game.moves, proofs[String(level.number)]?.hint)
    if (level.data.fixed) return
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

test("every friend sleeps in its own world's hand-drawn levels, all six of each", () => {
  for (let w = 0; w < HAND_WORLDS; w++) {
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

test("the curve: the careless always finish, the middling earn about half the shells, and the open sea keeps shells from the careful", () => {
  const mean = (from: number, to: number, pick: (g: Game, rng: Rng) => ReturnType<typeof carefulMove>, runs: number) => {
    let shells = 0
    let n = 0
    for (const level of LEVELS.slice(from, to)) {
      for (let r = 0; r < runs; r++) {
        const rng = new Rng(3000 + r * 6151)
        const game = new Game(levelSetup(level))
        for (let i = 0; i < 400 && !game.over; i++) {
          const m = pick(game, rng)
          if (!m) break
          game.playAhead(m[0], m[1], m[2])
        }
        assert.equal(game.over, "won", level.data.name)
        shells += shellsFor(level, game.moves, game.tides)
        n += 1
      }
    }
    return shells / n
  }
  const hand = HAND_WORLDS * LEVELS_PER_WORLD
  const careless = [mean(0, hand, carelessMove, 4), mean(hand, LEVELS.length, carelessMove, 4)] as const
  const middle = [mean(0, hand, middleMove, 4), mean(hand, LEVELS.length, middleMove, 4)] as const
  const careful = [mean(0, hand, carefulMove, 1), mean(hand, LEVELS.length, carefulMove, 1)] as const
  console.log(`mean shells, hand-drawn then open sea: careless ${careless.map((x) => x.toFixed(2))}, middle ${middle.map((x) => x.toFixed(2))}, careful ${careful.map((x) => x.toFixed(2))}`)
  assert.ok(careless[0] >= 1.2 && middle[0] >= 2 && middle[0] > careless[0])
  assert.equal(careful[0], 3)
  assert.ok(careful[1] <= 2.4, "looking one move ahead is not enough out here")
  assert.ok(careful[1] > middle[1] && middle[1] > careless[1] - 0.05)
})

test("a pool that goes on and on gets a hand from the sea, and only when it can cost nothing", () => {
  for (const level of LEVELS) {
    const setup = levelSetup(level)
    assert.ok((setup.relief ?? 0) > twoLine(level.budget as number) && (setup.relief ?? 0) > (level.hint as number), `level ${level.number}`)
  }
  const moves = (relief: boolean) => {
    let n = 0
    for (const level of LEVELS.slice(8)) for (let r = 0; r < 3; r++) {
      const { relief: from, finishers, ...rest } = levelSetup(level)
      const game = new Game(relief && from !== undefined && finishers !== undefined ? { ...rest, relief: from, finishers } : rest)
      const rng = new Rng(900 + r * 77)
      while (!game.over) {
        const m = carelessMove(game, rng)
        assert.ok(m)
        const result = game.playAhead(m[0], m[1], m[2])
        if (result.tide.length > 0 && game.moves === from) assert.equal(shellsFor(level, game.moves, game.tides), 1)
      }
      n += game.moves
    }
    return n
  }
  const [on, off] = [moves(true), moves(false)]
  assert.ok(on < off * 0.92, `${on} moves with it, ${off} without`)
})

test("the hint still thinks after a tide has come", () => {
  const level = LEVELS[24]
  assert.ok(level)
  const game = new Game(levelSetup(level))
  game.tides = 1
  const again = new Game(levelSetup(level))
  assert.deepEqual(carefulMove(game), carefulMove(again))
})

test("the last splash is the child's more often: late in a pool the sea brings a piece that can finish, and its tide waits a move for one", () => {
  let [sea, wins, waited] = [0, 0, 0]
  for (const level of LEVELS.slice(8)) for (let play = 0; play < 6; play++) {
    const setup = levelSetup(level)
    const game = new Game(setup)
    const rng = new Rng(play * 977 + level.number)
    let due = setup.relief as number
    while (!game.over) {
      const m = middleMove(game, rng)
      assert.ok(m)
      const r = game.playAhead(m[0], m[1], m[2])
      // Kept half way and come back to, the tide is due when it was.
      if (play === 0 && !game.over && game.moves >= due) {
        const back = new Game(levelSetup(level))
        assert.ok(back.restore(JSON.parse(JSON.stringify(game.toData()))))
        assert.deepEqual(back.toData(), game.toData())
      }
      if (r.tide.length > 0 && game.moves === due + 1) waited += 1
      while (due < game.moves) due += 5
      if (game.over) {
        wins += 1
        if (r.tide.length > 0) sea += 1
      }
    }
  }
  console.log(`the sea made ${sea} of ${wins} last splashes; it waited ${waited} times`)
  // It was 158 of these before the pieces came and the tide waited.
  assert.ok(sea <= 135, `${sea} of ${wins}`)
  assert.ok(waited > 0)
})

test("a pool kept by an older page, with no word of the next tide, gets it in turn", () => {
  const level = LEVELS[20] as (typeof LEVELS)[number]
  const game = new Game(levelSetup(level))
  const rng = new Rng(5)
  while (!game.over && game.moves < 4) {
    const m = carelessMove(game, rng)
    assert.ok(m)
    game.playAhead(m[0], m[1], m[2])
  }
  const { hand, ...old } = game.toData()
  const back = new Game(levelSetup(level))
  assert.ok(back.restore(old))
  assert.equal(back.toData().hand, hand)
})

/** Two children who need the sea's hand most: the game's own careless one, and one who thinks a little over half the time. */
const SLOW: Record<string, (game: Game, rng: Rng) => ReturnType<typeof carelessMove>> = {
  young: carelessMove,
  careless: (game, rng) => (rng.next() < 0.55 ? middleMove(game, rng) : rng.pick(moves(game))),
}
for (const [child, pick] of Object.entries(SLOW)) {
  test(`the sea's hand makes no pool longer for a ${child} child, pool by pool`, () => {
    // Without the hand a level is just as it was before there was one. The same luck in both: they part only where the hand comes.
    const PLAYS = 40
    for (const level of LEVELS) {
      const { relief: _, finishers, ...rest } = levelSetup(level)
      const from = finishers as number
      const more: number[] = []
      let [longest, was] = [0, 0]
      for (let play = 0; play < PLAYS; play++) {
        const run = (hand: boolean) => {
          const setup = levelSetup(level)
          const game = new Game(hand ? setup : { ...rest, board: setup.board })
          const rng = new Rng(play * 977 + level.number)
          while (!game.over) {
            const m = pick(game, rng)
            assert.ok(m)
            game.playAhead(m[0], m[1], m[2])
          }
          return game.moves
        }
        const off = run(false)
        // The pieces that can finish come a little before the tide.
        const on = off < from ? off : run(true)
        more.push(on - off)
        longest = Math.max(longest, on)
        was = Math.max(was, off)
      }
      const mean = more.reduce((a, b) => a + b, 0) / PLAYS
      const chance = Math.sqrt(more.reduce((n, x) => n + (x - mean) ** 2, 0) / PLAYS / (PLAYS - 1))
      assert.ok(mean <= 3 * chance, `pool ${level.number}: ${mean} pieces more on average, by chance ${chance}`)
      assert.ok(longest <= was * 1.25, `pool ${level.number}: ${longest} pieces at the longest, ${was} without the hand`)
      if (level.data.goals.some((g) => g.kind === "lines" || g.kind === "score") && level.data.goals.length === 1) assert.ok(more.every((n) => n === 0), `pool ${level.number} is as it was`)
    }
  })
}

test("the number under a shell counts down to that shell's going and to nothing else, tides and all", () => {
  for (const three of [3, 6, 10, 15, 34]) for (const tides of [0, 1, 2]) {
    for (let moves = 0; moves < 70; moves++) {
      const { shells, left } = atStake(three, moves, tides)
      const won = (more: number) => shellsByLines(three, moves + more, tides)
      assert.equal(shells, won(1), "what a win with the next piece brings")
      if (left === null) assert.equal(won(200), won(1), "the last shell stays, however long it takes")
      else assert.ok(won(left) === shells && won(left + 1) === shells - 1, `${three}, ${tides} tides, move ${moves}: ${left}`)
    }
  }
})
