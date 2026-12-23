// A wish is something a child sets out to do, in the plainest way there is: it
// comes to that child more often than not, and seldom to one who only presses
// Enter, for every wish of every owl, at its own table as it is when it asks.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { along, granted, type Wish, WISHES } from "./deeds.ts"
import { bestSuit, isOwn } from "./mind.ts"
import { OWLS, PLACES, sittingAt } from "./places.ts"
import { childMove, newRound, type Round } from "./round.ts"
import { DECK, isOwl, lay, type Move, moves, playable, topOf } from "./rules.ts"

/** The plainest plan: one of that kind whenever one goes, an eight for it when none does, one of that kind to take. The rest is what comes to hand: no counting, no looking ahead. */
function plainly(wish: Wish, round: Round, rng: Rng): Move {
  const s = round.state
  const hand = s.hands[0] as readonly number[]
  const on = { table: s.table, top: topOf(s), suit: s.suit }
  const likes = (c: number) => !isOwl(c) && (wish.is === "lay" ? DECK.suitOf(c) === wish.suit : isOwn(wish.kind, on, c, null))
  const can = playable(s, 0)
  if (can.length === 0) {
    const all = moves(s)
    const liked = all.filter((m) => m.length > 4 && likes(s.open[Number(m[4])] as number))
    return rng.pick(liked.length > 0 ? liked : all)
  }
  const liked = can.filter(likes)
  const eights = can.filter(isOwl)
  const plain = can.filter((c) => !isOwl(c))
  const card = rng.pick(liked.length > 0 ? liked : eights.length > 0 ? eights : plain)
  if (!isOwl(card)) return lay(card)
  if (wish.is === "lay") return lay(card, wish.suit)
  if (wish.kind.is === "suit") return lay(card, wish.kind.suit)
  if (wish.kind.is === "steady") return lay(card, s.suit)
  const to = bestSuit(hand, card)
  return lay(card, to === s.suit ? (to + 1) % 4 : to)
}

test("every wish comes to a child with the plainest plan more often than not, and to Enter alone in under a third of rounds and less than half as often", () => {
  const poor: string[] = []
  for (const [owl, wishes] of WISHES.entries())
    for (const wish of wishes) {
      const share = (aimed: boolean) => {
        let n = 0
        for (let seed = 1; seed <= 300; seed++) {
          const sitting = sittingAt(owl, 20, PLACES.length, seed)
          const round = newRound(sitting, seed * 7919, 0)
          const rng = new Rng(seed)
          while (round.over === null) {
            if (round.mine) round.play(aimed ? plainly(wish, round, rng) : childMove(round, "enter", rng))
            else round.tick(9, 1)
          }
          if (granted(wish, round.history)) n += 1
        }
        return n / 300
      }
      const [enter, aimed] = [share(false), share(true)]
      if (aimed <= 0.5 || enter >= 0.33 || enter * 2 >= aimed) poor.push(`${OWLS[owl]?.name}, ${JSON.stringify(wish)}: ${enter.toFixed(2)} by Enter, ${aimed.toFixed(2)} by a plain plan`)
    }
  assert.deepEqual(poor, [])
})
test("three wishes for each owl, no two owls with the same three; how far along one is only ever its own count", () => {
  assert.equal(WISHES.length, OWLS.length)
  assert.equal(new Set(WISHES.map((w) => JSON.stringify([...w].map((x) => JSON.stringify(x)).sort()))).size, OWLS.length)
  for (const list of WISHES) assert.equal(new Set(list.map((w) => JSON.stringify(w))).size, 3)
  const round = newRound(sittingAt(0, 20, PLACES.length, 5), 5, 0)
  const rng = new Rng(5)
  const wish: Wish = { is: "lay", suit: 1, n: 3 }
  let before = 0
  while (round.over === null) {
    if (round.mine) round.play(plainly(wish, round, rng))
    else round.tick(9, 1)
    const now = along(wish, round.history)
    assert.ok(now >= before && now <= wish.n)
    before = now
  }
})
