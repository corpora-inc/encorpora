import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { deal, defineDeck, draw } from "../deck/index.ts"
import { advice, bestSuit, choose, viewOf } from "./mind.ts"
import { homeSitting, OWLS, PLACES, sittingAt, tableOf } from "./places.ts"
import { CHILDREN, type Child, newRound, playOut, roundFrom, wonBy } from "./round.ts"
import { DECK, fits, HAND, HAND_MOST, isOwl, lay, moves, play, playable, POWER_LIST, readMove, start, type State, type Table, winner } from "./rules.ts"

const c = (suit: number, rank: number) => DECK.card(suit, rank)
/** A state with these hands, this card up, and the rest of the deck in the stock. */
function given(hands: number[][], top: number, powers: Table["powers"] = [], more: Partial<State> = {}): State {
  const used = new Set([...hands.flat(), top])
  return { ...start({ owls: hands.length - 1, powers }, 1), hands, pile: [top], suit: DECK.suitOf(top), stock: DECK.all.filter((x) => !used.has(x)), ...more }
}
const all = (s: State) => [...s.hands.flat(), ...s.stock, ...s.pile].sort((a, b) => a - b)

test("a deck: every card once, dealt round and round, and what was played is turned over when the stock runs out", () => {
  const d = defineDeck(3, 5)
  assert.equal(d.all.length, 15)
  for (const x of d.all) assert.equal(d.card(d.suitOf(x), d.rankOf(x)), x)
  const dealt = deal(d.all, 3, 4)
  assert.deepEqual([...dealt.hands.flat(), ...dealt.stock].sort((a, b) => a - b), d.all)
  const again = draw({ stock: [], pile: [1, 2, 3, 4] }, () => new Rng(1))
  assert.equal(again.turned, true)
  assert.deepEqual(again.pile, [4])
  assert.equal(again.stock.length, 2)
  assert.equal(draw({ stock: [], pile: [4] }, () => new Rng(1)).card, null)
  assert.throws(() => deal(d.all, 4, 4))
})

test("a card fits by its suit or by its number; an owl fits anything, and only its named suit fits an owl", () => {
  assert.ok(fits(c(0, 3), c(0, 6), 0))
  assert.ok(fits(c(1, 6), c(0, 6), 0))
  assert.ok(!fits(c(1, 3), c(0, 6), 0))
  assert.ok(fits(c(2, 8), c(0, 6), 0))
  assert.ok(fits(c(3, 2), c(1, 8), 3))
  assert.ok(!fits(c(1, 2), c(1, 8), 3))
})

test("every card is somewhere, once, after every move of a thousand rounds, and every round ends", () => {
  for (let seed = 1; seed <= 1000; seed++) {
    const rng = new Rng(seed)
    const table: Table = { owls: 1 + (seed % 3), powers: POWER_LIST.filter(() => rng.chance(0.5)) }
    let s = start(table, seed)
    assert.ok(!isOwl(s.pile[0] as number) && s.hands.every((h) => h.length === HAND))
    let n = 0
    while (winner(s) === null) {
      s = play(s, rng.pick(moves(s)))
      assert.ok(++n < 3000, `seed ${seed} goes on`)
      if (n % 7 === 0) assert.deepEqual(all(s), DECK.all)
      assert.ok(s.hands.every((h) => h.length <= HAND_MOST))
      if (winner(s) === null) assert.ok(moves(s).length > 0)
    }
  }
})

test("every deal at every place turns up a card there is, and no eight; the one that did not, too", () => {
  for (const place of PLACES.keys())
    for (let seed = place === PLACES.length - 1 ? 24_849_822 : 1, i = 0; i < 3000; i++, seed++) {
      const s = start(tableOf(homeSitting(place)), seed)
      const up = s.pile[0] as number
      assert.ok(DECK.all.includes(up) && !isOwl(up), `${place} ${seed}`)
      assert.equal(s.suit, DECK.suitOf(up))
      assert.deepEqual(all(s), DECK.all)
    }
})

test("one card is taken: if it fits it may be laid, if not the turn goes on", () => {
  const dull = given([[c(1, 3), c(2, 4)], [c(1, 4)]], c(0, 6))
  assert.deepEqual(playable(dull), [])
  const fit = play({ ...dull, stock: [c(3, 9), c(0, 1)] }, "take")
  assert.equal(fit.seat, 0)
  assert.deepEqual(moves(fit), [lay(c(0, 1))])
  assert.equal(play({ ...dull, stock: [c(3, 9)] }, "take").seat, 1)
})

test("each card does what its picture says", () => {
  const rest = [c(1, 3), c(2, 3)]
  const nap = play(given([[c(0, 5), ...rest], [c(1, 4)], [c(1, 6)]], c(0, 6), ["nap"]), lay(c(0, 5)))
  assert.equal(nap.seat, 2)
  const gift = play(given([[c(0, 2), ...rest], [c(1, 4)]], c(0, 6), ["gift"]), lay(c(0, 2)))
  assert.equal(gift.hands[1]?.length, 3)
  assert.equal(gift.seat, 1)
  const wind = play(given([[c(0, 7), ...rest], [c(1, 4)], [c(1, 6)]], c(0, 6), ["wind"]), lay(c(0, 7)))
  assert.equal(wind.seat, 2)
  assert.equal(wind.way, -1)
  const echo = play(given([[c(0, 1), ...rest], [c(1, 4)]], c(0, 6), ["echo"]), lay(c(0, 1)))
  assert.equal(echo.seat, 0)
  const flock = play(given([[c(0, 9), c(0, 3), c(0, 8), c(1, 3)], [c(1, 4)]], c(0, 6), ["flock"]), lay(c(0, 9)))
  assert.deepEqual(flock.hands[0], [c(0, 8), c(1, 3)])
  assert.equal(flock.pile.at(-1), c(0, 9))
  // At a table that does not play so, they are plain numbers.
  assert.equal(play(given([[c(0, 5), ...rest], [c(1, 4)]], c(0, 6)), lay(c(0, 5))).seat, 1)
})

test("nobody is left in a round that cannot end: with nothing to do all round, the fewest cards win, or share it", () => {
  const stuck = given([[c(1, 3)], [c(2, 4), c(1, 1)]], c(0, 6), [], { stock: [] })
  assert.deepEqual(moves(stuck), ["rest"])
  assert.equal(winner(play(play(stuck, "rest"), "rest")), 0)
  const even = given([[c(1, 3)], [c(2, 4)]], c(0, 6), [], { stock: [] })
  assert.equal(winner(play(play(even, "rest"), "rest")), "draw")
})

test("an owl never looks at another's cards: change them, and it does the same", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const s = { ...start({ owls: 2, powers: POWER_LIST }, seed), seat: 1 }
    const other = { ...s, hands: [s.stock.slice(0, 5), s.hands[1] as number[], s.stock.slice(5, 10)], stock: [...(s.hands[0] as number[]), ...(s.hands[2] as number[]), ...s.stock.slice(10)] }
    const by = (x: State) => choose(viewOf(x, true), { notice: 0.8, care: 0.8 }, new Rng(seed))
    assert.equal(by(s), by(other))
  }
})

test("the hint can always be laid, wins when a card can win, and names the suit there is most of", () => {
  for (let seed = 1; seed <= 500; seed++) {
    const s = start({ owls: 1, powers: POWER_LIST }, seed)
    const a = advice(s)
    if (a === null) assert.deepEqual(playable(s), [])
    else assert.ok(moves(s).includes(lay(a.card, a.named)))
  }
  assert.equal(advice(given([[c(0, 3)], [c(1, 1)]], c(0, 6)))?.card, c(0, 3))
  assert.equal(advice(given([[c(0, 9), c(0, 2), c(1, 6)], [c(1, 1)]], c(0, 6), ["flock"]))?.card, c(0, 9))
  assert.equal(bestSuit([c(0, 8), c(2, 1), c(2, 3), c(1, 1)], c(0, 8)), 2)
})

test("a round put down in the middle is picked up the same, with the same reply to come", () => {
  const sitting = homeSitting(3)
  const round = newRound(sitting, 77, 1)
  const rng = new Rng(3)
  for (let i = 0; i < 6 && round.over === null; i++) {
    if (round.mine) round.play(rng.pick(round.state.hands[0]?.length ? moves(round.state) : []))
    else round.tick(9, 4)
  }
  const again = roundFrom(sitting, JSON.parse(JSON.stringify(round.data())))
  assert.ok(again)
  assert.deepEqual(again.state, round.state)
  const one = playOut(round, "careful", new Rng(9))
  const two = playOut(again, "careful", new Rng(9))
  assert.deepEqual(two.moves, one.moves)
})

test("places: every owl keeps one, the new cards come one at a time, and guests are ones the child has met", () => {
  assert.deepEqual(PLACES.map((p) => p.owls[0]), OWLS.map((_, i) => i))
  assert.deepEqual(PLACES.flatMap((p) => p.fresh ?? []).sort(), [...POWER_LIST].sort())
  const known = new Set<string>()
  for (const p of PLACES) {
    for (const x of p.powers) if (x !== p.fresh) assert.ok(known.has(x), `${p.name}: ${x} was never shown`)
    if (p.fresh) known.add(p.fresh)
  }
  for (let seed = 0; seed < 300; seed++) {
    const s = sittingAt(1, 9, 4, seed)
    assert.ok(s.owls.length >= 1 && s.owls.length <= 3 && new Set(s.owls).size === s.owls.length)
    assert.ok(s.owls.every((o) => o < 4) && s.powers.every((x) => x !== "echo" && x !== "flock"))
    if (s.owls.length === 1) assert.ok(!s.powers.includes("wind"))
  }
})

/** The share of rounds this child wins at a place. */
function rate(place: number, child: Child, ease = 0, n = 600): number {
  let won = 0
  for (let seed = 1; seed <= n; seed++) if (wonBy(playOut(newRound(homeSitting(place), seed * 7919, ease), child, new Rng(seed))) === 0) won += 1
  return won / n
}
test("the first owl loses to anyone; the last is hard for the careful; care does better than none; an owl who eases is beaten more", () => {
  assert.ok(rate(0, "careless") > 0.75)
  const tower = PLACES.length - 1
  const best = rate(tower, "careful")
  // Four sit there: a fair share would be a quarter.
  assert.ok(best > 0.25 && best < 0.5, String(best))
  let careful = 0
  let mindless = 0
  for (const place of [2, 4, 6, 8, 10]) {
    careful += rate(place, "careful")
    mindless += rate(place, "mindless")
  }
  assert.ok(careful > mindless + 0.25, `${careful} ${mindless}`)
  assert.ok(rate(8, "careless", 4) > rate(8, "careless") + 0.1)
  assert.ok(Object.keys(CHILDREN).length === 4 && readMove("take") === null)
})
