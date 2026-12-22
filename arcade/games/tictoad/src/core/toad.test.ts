import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { Board } from "./board.ts"
import { childMove, FLIES, levelFor, playGame, PondGame, PONDS, toadPlays } from "./ponds.ts"
import { adviser, CHILDREN, type ChildName, lostAlready, mindOf, MOST_WITS, witsOf } from "./toad.ts"

/** The share of games a child wins, and loses, half of them begun by each side. */
function share(pond: number, flies: number, child: ChildName, games = 80, ease = 0) {
  let won = 0
  let lost = 0
  for (let seed = 1; seed <= games; seed++) {
    const { over } = playGame(PondGame.open(pond, seed % 2 ? 1 : 2, flies, { seed: seed * 7919, ease }), CHILDREN[child]).match
    if (over === 0) won += 1
    if (over === 1) lost += 1
  }
  return { won: won / games, lost: lost / games }
}

test("a careless child beats the first toad more often than not; a full lantern is hard for a careful one", () => {
  assert.ok(share(0, 0, "careless").won > 0.6)
  assert.ok(share(0, FLIES, "careful").won < 0.6)
  assert.ok(share(5, FLIES, "careful").won < 0.6)
})

test("more care wins more, and more fireflies make it harder, at every pond", () => {
  for (const [i, p] of PONDS.entries()) {
    const fresh = (["careless", "middling", "careful"] as const).map((c) => share(i, 0, c, 60).won)
    assert.ok((fresh[0] as number) < (fresh[1] as number) + 0.05 && (fresh[1] as number) < (fresh[2] as number) + 0.05, `${p.id}: ${fresh.join()}`)
    assert.ok(share(i, FLIES, "middling", 60).won < (fresh[1] as number), p.id)
    assert.ok(share(i, FLIES, "careful", 60).won > 0.1, `${p.id} can be beaten`)
  }
})

test("a toad who has won and won grows sleepy", () => {
  const hard = share(4, FLIES, "careless", 60)
  const eased = share(4, FLIES, "careless", 60, 5)
  assert.ok(eased.won > hard.won + 0.3, `${hard.won} to ${eased.won}`)
  assert.equal(levelFor(4, FLIES, 6), 0)
})

test("in the first games the toad never leaves a child with no way out while it has another move", () => {
  let turns = 0
  let stuck = 0
  for (const child of ["careless", "middling", "careful"] as const)
    for (let seed = 1; seed <= 120; seed++) {
      const m = PondGame.open(0, seed % 2 ? 1 : 2, 0, { seed, ease: 0 })
      while (m.match.over === null) {
        if (m.match.mine) {
          turns += 1
          if (lostAlready(m.board)) {
            stuck += 1
            const b = m.match.moves.slice(0, -1).reduce((x, c) => x.after(c), new Board({ size: 3, need: 3 }, seed, m.first))
            assert.ok(b.legal().every((c) => b.after(c).winner !== 0 || lostAlready(b.after(c))), `${child} ${seed}: ${m.match.moves.join()}`)
          }
          m.match.play(childMove(m, CHILDREN[child]))
        } else toadPlays(m)
      }
    }
  assert.ok(turns > 900)
  // Then it was the child's own last move that did it, and it is rare.
  assert.ok(stuck / turns < 0.02, `${stuck} of ${turns}`)
})

test("not thinking does not win: pads pressed at random lose to a toad half awake", () => {
  let won = 0
  for (let seed = 1; seed <= 150; seed++) {
    const rng = new Rng(seed)
    const m = PondGame.open(0, seed % 2 ? 1 : 2, 2, { seed, ease: 0 })
    while (m.match.over === null) {
      if (m.match.mine) m.match.play(rng.pick(m.board.legal()))
      else toadPlays(m)
    }
    if (m.match.over === 0) won += 1
  }
  assert.ok(won / 150 < 0.35, String(won / 150))
})

test("what the hand shows never loses where it need not", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const rng = new Rng(seed)
    let b = new Board({ size: 3, need: 3 }, seed)
    while (b.winner === 0) {
      if (b.turn === 1) {
        const mind = adviser(b)
        mind.think(Number.POSITIVE_INFINITY)
        const fine = !lostAlready(b)
        b = b.after(mind.decide())
        assert.ok(!fine || b.winner !== 0 || !b.legal().some((c) => b.after(c).winner === 2 && b.threats(2).length > 1), `${seed}`)
      } else b = b.after(rng.pick(b.legal()))
    }
    assert.notEqual(b.winner, 2)
  }
})

test("the same game is answered the same way, and the brightest still overlooks something", () => {
  const moves = () => playGame(PondGame.open(4, 2, 3, { seed: 99, ease: 0 }), CHILDREN.middling).match.moves
  assert.deepEqual(moves(), moves())
  const wits = witsOf(MOST_WITS)
  assert.ok(wits.see < 1 && wits.guard < 1 && wits.plan < 1)
  let missed = 0
  const b = [0, 4, 1].reduce((x, m) => x.after(m), new Board({ size: 3, need: 3 }, 1))
  for (let seed = 0; seed < 400; seed++) {
    const mind = mindOf(b, { ...wits, plan: 0 }, new Rng(seed))
    if (mind.decide() !== 2) missed += 1
  }
  assert.ok(missed > 5 && missed < 60, String(missed))
})
