// A wish is something a child sets out to do: whoever aims for it gets it at
// least twice as often as a child who only presses Enter, for every wish of
// every owl, at its own table as it is when it asks.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { granted, runOf, type Wish, WISHES } from "./deeds.ts"
import { type Habit, isOwn, viewOf, worth, worthTaking } from "./mind.ts"
import { OWLS, PLACES, sittingAt } from "./places.ts"
import { childMove, newRound, type Round } from "./round.ts"
import { DECK, isOwl, lay, matesOf, type Move, moves, playable, type State, topOf } from "./rules.ts"

const on = (s: State) => ({ table: s.table, top: topOf(s), suit: s.suit })
/** A child with a plan: it plays well, and keeps or lays what the wish is about. */
function aims(wish: Wish, round: Round): Move {
  const s = round.state
  const hand = s.hands[0] as readonly number[]
  const v = viewOf(s, moves(s).includes("take"))
  const kind: Habit = wish.is === "eight" ? { is: "plain" } : wish.kind
  const likes = (c: number) => (wish.is === "eight" ? isOwl(c) : !isOwl(c) && isOwn(kind, on(s), c, null))
  const best = <T>(list: readonly T[], by: (x: T) => number): T => list.reduce((a, b) => (by(b) > by(a) ? b : a))
  const can = playable(s, 0)
  if (can.length === 0) {
    return best(moves(s), (m) => {
      const c = m.length > 4 ? s.open[Number(m[4])] : undefined
      return c === undefined ? 5 : worthTaking(v, c) + (likes(c) ? 8 : 0)
    })
  }
  const along = wish.is === "run" ? runOf(wish.kind, round.history) : 0
  const bySuit = kind.is === "suit" || kind.is === "steady" || kind.is === "restless"
  /** The suit an eight would name for the plan. */
  const plan = kind.is === "suit" ? kind.suit : kind.is === "steady" ? s.suit : -1
  const rest = (card: number) => hand.filter((c) => c !== card && !isOwl(c))
  const names = (card: number) => best([0, 1, 2, 3], (n) => rest(card).filter((c) => DECK.suitOf(c) === n).length + (n === plan ? 3 : 0) - (kind.is === "restless" && n === s.suit ? 9 : 0))
  const card = best(can, (c) => {
    const w = worth(v, c)
    const mates = matesOf(s.table, hand, c)
    if (wish.is === "run") {
      if (isOwl(c)) return bySuit && (along > 0 || hand.filter(likes).length >= 2) ? w + 25 : w
      return w + (likes(c) ? (along > 0 || hand.filter(likes).length >= 3 ? 40 : -15) : 0)
    }
    if (hand.length === 1 + mates.length) return w + (likes(c) ? 200 : -200)
    // The last of its kind is kept back.
    return w + (likes(c) && hand.filter(likes).length <= 1 + mates.filter(likes).length ? -60 : 0)
  })
  return isOwl(card) ? lay(card, names(card)) : lay(card)
}

test("every wish needs a plan: Enter alone is granted it less than half as often as a child who aims", () => {
  for (const [owl, wishes] of WISHES.entries())
    for (const wish of wishes) {
      const count = (aimed: boolean) => {
        let n = 0
        for (let seed = 1; seed <= 200; seed++) {
          const sitting = sittingAt(owl, 20, PLACES.length, seed)
          const round = newRound(sitting, seed * 7919, 0)
          const rng = new Rng(seed)
          while (round.over === null) {
            if (round.mine) round.play(aimed ? aims(wish, round) : childMove(round, "enter", rng))
            else round.tick(9, 1)
          }
          if (granted(wish, round.history)) n += 1
        }
        return n / 200
      }
      const [enter, aimed] = [count(false), count(true)]
      assert.ok(aimed >= 0.12 && enter * 2 < aimed, `${OWLS[owl]?.name}, ${JSON.stringify(wish)}: ${enter} by Enter, ${aimed} by aiming`)
    }
})
test("three wishes for each owl, no two owls with the same three, and no eight to the last where the bell forbids it", () => {
  assert.equal(WISHES.length, OWLS.length)
  assert.equal(new Set(WISHES.map((w) => JSON.stringify([...w].map((x) => JSON.stringify(x)).sort()))).size, OWLS.length)
  for (const [owl, list] of WISHES.entries()) {
    assert.equal(new Set(list.map((w) => JSON.stringify(w))).size, 3)
    if (list.some((w) => w.is === "eight")) assert.ok(!PLACES[owl]?.ways.includes("bell"))
  }
})
