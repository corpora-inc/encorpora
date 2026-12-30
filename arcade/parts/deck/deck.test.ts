import assert from "node:assert/strict"
import { test } from "node:test"

import { stream } from "../rng/index.ts"
import { Match, type Opponent, readMatch, type TurnRules } from "../turns/index.ts"
import { type Card, cardsOn, carry, deal, defineDeck, draw, guess, HIDDEN, pileOf, readMove, seenBy, sorted, type Table, topOf, turnOver, turnUp, writeMove } from "./index.ts"

const DECK = defineDeck({ suits: ["moon", "acorn", "fern"], ranks: ["1", "2", "3", "4", "5", "6", "7"], extras: ["storm"] })

test("a deck is named by the game: any suits, any ranks, more than one of each, and extras of no suit", () => {
  const two = defineDeck({ suits: ["sun", "rain"], ranks: ["low", "mid", "high"], copies: 2, extras: ["fox", "crow"] })
  assert.equal(two.all.length, 14)
  assert.deepEqual(two.all, Array.from({ length: 14 }, (_, i) => i))
  const names = two.all.map((c) => two.extraName(c) ?? `${two.suitName(c)} ${two.rankName(c)}`)
  assert.deepEqual(names, ["sun low", "sun mid", "sun high", "rain low", "rain mid", "rain high", "sun low", "sun mid", "sun high", "rain low", "rain mid", "rain high", "fox", "crow"])
  for (const c of two.all.slice(0, 12)) assert.equal(two.card(two.suitOf(c), two.rankOf(c), c < 6 ? 0 : 1), c)
  for (const c of [12, 13, HIDDEN, 99]) assert.deepEqual([two.suitOf(c), two.rankOf(c), two.suitName(c), two.rankName(c)], [-1, 0, null, null])
  assert.equal(two.extraName(3), null)
})

test("a deck that is none, and a card that is none, are refused", () => {
  assert.throws(() => defineDeck({ suits: ["a", "a"], ranks: ["1"] }), /two suits/)
  assert.throws(() => defineDeck({ suits: ["a"], ranks: ["1", "1"] }), /two ranks/)
  assert.throws(() => defineDeck({ suits: ["a"], ranks: ["1"], extras: ["x", "x"] }), /two extras/)
  assert.throws(() => defineDeck({ suits: [], ranks: ["1"] }), /needs a suit/)
  assert.throws(() => defineDeck({ suits: ["a"], ranks: ["1"], copies: 0 }), /needs a suit/)
  for (const [s, r, c] of [[3, 1, 0], [-1, 1, 0], [0, 0, 0], [0, 8, 0], [0, 1, 1]] as const) assert.throws(() => DECK.card(s, r, c), /no card/)
})

test("the same seed is the same deal for ever: it is in children's saves", () => {
  const { hands, stock } = deal(stream(7, "deal").shuffle([...DECK.all]), 3, 4)
  assert.deepEqual([hands, stock], [[[18, 10, 9, 5], [4, 20, 0, 15], [7, 16, 13, 11]], [1, 8, 19, 21, 3, 14, 6, 12, 17, 2]])
  assert.deepEqual(sorted([...hands.flat(), ...stock]), DECK.all)
  assert.throws(() => deal(DECK.all, 4, 6), /4 hands of 6 from 22/)
})

test("cards are dealt one each, round and round, from the top", () => {
  assert.deepEqual(deal([1, 2, 3, 4, 5, 6, 7], 2, 3), { hands: [[7, 5, 3], [6, 4, 2]], stock: [1] })
})

test("an empty stock is made again from what was played, but for the top card; with nothing left there is no card", () => {
  const rng = () => stream(3, "again")
  assert.deepEqual(draw({ stock: [4, 5], pile: [1] }, rng), { stock: [4], pile: [1], card: 5, turned: false })
  const again = draw({ stock: [], pile: [1, 2, 3, 9] }, rng)
  assert.deepEqual([again.pile, again.turned, sorted([...again.stock, again.card as Card])], [[9], true, [1, 2, 3]])
  assert.deepEqual(draw({ stock: [], pile: [9] }, rng), { stock: [], pile: [9], card: null, turned: false })
})

test("a hand is held by suit, then by rank, and the one given is not touched", () => {
  const hand = [12, 3, 8, 0]
  assert.deepEqual(sorted(hand), [0, 3, 8, 12])
  assert.deepEqual(hand, [12, 3, 8, 0])
})

// ─── The table ───────────────────────────────────────────────────────────────

type P = "col0" | "col1" | "stock" | "waste"
const table = (): Table<P> => ({ col0: pileOf([1, 2, 3, 4], 2), col1: pileOf([5]), stock: pileOf([6, 7, 8], 3), waste: pileOf() })

test("cards go together from the top, or one from anywhere, and the table before is as it was", () => {
  const t = table()
  const before = structuredClone(t)
  const a = carry(t, { from: "col0", to: "col1", count: 2 })
  assert.deepEqual([a.col0, a.col1], [{ cards: [1, 2], down: 2 }, { cards: [5, 3, 4], down: 0 }])
  assert.deepEqual(carry(t, { from: "col0", to: "waste", card: 3 }).col0, { cards: [1, 2, 4], down: 2 })
  assert.deepEqual(carry(t, { from: "col0", to: "waste", card: 1 }).col0, { cards: [2, 3, 4], down: 1 })
  assert.deepEqual(carry(t, { from: "col0", to: "waste", count: 3 }).col0, { cards: [1], down: 1 })
  assert.deepEqual(carry(t, { from: "col1", to: "stock" }, true).stock, { cards: [6, 7, 8, 5], down: 4 })
  assert.deepEqual(t, before)
  for (const x of [a, carry(t, { from: "stock", to: "waste" })]) assert.deepEqual(cardsOn(x), [1, 2, 3, 4, 5, 6, 7, 8])
  assert.deepEqual([topOf(a.col1), topOf(t.waste)], [4, null])
})

test("a move that cannot be is refused at once", () => {
  const t = table()
  assert.throws(() => carry(t, { from: "col1", to: "col1" }), /to itself/)
  assert.throws(() => carry(t, { from: "col1", to: "col0", count: 2 }), /which has 1/)
  assert.throws(() => carry(t, { from: "waste", to: "col0" }), /which has 0/)
  assert.throws(() => carry(t, { from: "col1", to: "col0", count: 0 }), /0 from/)
  assert.throws(() => carry(t, { from: "col1", to: "col0", card: 1 }), /not in "col1"/)
  assert.throws(() => carry(t, { from: "col1", to: "col0" }, true), /face down/)
})

test("a face-down card is turned when it is on top, and a pile is turned over in its order or shuffled", () => {
  const t = carry(table(), { from: "col0", to: "col1", count: 2 })
  assert.equal(turnUp(t, "col0").col0.down, 1)
  assert.equal(turnUp(table(), "col0").col0.down, 2)
  assert.equal(turnUp(t, "waste"), t)
  let w = table()
  for (let i = 0; i < 3; i++) w = turnUp(carry(w, { from: "stock", to: "waste" }), "stock")
  assert.deepEqual(w.waste.cards, [8, 7, 6])
  const back = turnOver(w, "waste", "stock", 0, null)
  assert.deepEqual([back.stock, back.waste], [{ cards: [6, 7, 8], down: 3 }, { cards: [], down: 0 }])
  const kept = turnOver(w, "waste", "stock", 1, stream(1, "x"))
  assert.deepEqual([kept.waste.cards, sorted(kept.stock.cards), kept.stock.down], [[6], [7, 8], 2])
  const many = { a: pileOf(DECK.all), b: pileOf() }
  assert.notDeepEqual(turnOver(many, "a", "b", 0, stream(1, "x")).b.cards, turnOver(many, "a", "b", 0, null).b.cards)
  assert.throws(() => turnOver(w, "waste", "col1", 0, null), /not empty/)
})

test("a move is a short text and comes back the same; one that is none does not", () => {
  const t = table()
  for (const [m, said, text] of [
    [{ from: "stock", to: "waste" }, "", "stock>waste"],
    [{ from: "col0", to: "col1", count: 2 }, "", "col0>col1*2"],
    [{ from: "col0", to: "waste", card: 17 }, "moon", "col0>waste#17!moon"],
  ] as const) {
    assert.equal(writeMove(m, said), text)
    assert.deepEqual(readMove(text, t), { ...m, said })
  }
  for (const bad of ["", "stock", "stock>nowhere", "toString>waste", "stock>waste*", "stock>waste#-1", "stock>waste#1*2", "stock>waste#1 "]) assert.equal(readMove(bad, t), null, bad)
  assert.throws(() => writeMove({ from: "col0", to: "waste" }, "two words"), /cannot be kept/)
  assert.throws(() => writeMove({ from: "col0", to: "waste" }, "a-very-long-thing-said"), /cannot be kept/)
})

test("another's hand and a face-down card are a number of cards and no more", () => {
  const t = { mine: pileOf([1, 2]), theirs: pileOf([3, 4, 5]), pile: pileOf([6]), nest: pileOf([7, 8], 1) }
  const seen = seenBy(t, ["mine", "theirs"], "mine")
  assert.deepEqual(seen, { mine: pileOf([1, 2]), theirs: pileOf([HIDDEN, HIDDEN, HIDDEN]), pile: pileOf([6]), nest: pileOf([HIDDEN, 8], 1) })
  assert.deepEqual(seenBy(t, ["mine", "theirs"], null).mine.cards, [HIDDEN, HIDDEN])
  // Face down is face down to its owner too.
  assert.deepEqual(seenBy(t, ["nest"], "nest").nest.cards, [HIDDEN, 8])
  assert.deepEqual(t.theirs.cards, [3, 4, 5])
})

test("a guess puts the unseen cards in the hidden places, moves nothing that is seen, and is a different one each time", () => {
  const { hands, stock } = deal(stream(5, "deal").shuffle([...DECK.all]), 2, 5)
  const t = { a: pileOf(hands[0]), b: pileOf(hands[1]), stock: pileOf(stock, stock.length) }
  const seen = seenBy(t, ["a", "b"], "a")
  const rng = stream(1, "guess")
  const [one, two] = [guess(seen, DECK, rng), guess(seen, DECK, rng)]
  for (const g of [one, two]) {
    assert.deepEqual(cardsOn(g), DECK.all)
    assert.deepEqual(g.a, t.a)
    assert.deepEqual([g.b.cards.length, g.stock.down], [5, stock.length])
  }
  assert.notDeepEqual(one.b, two.b)
  assert.throws(() => guess({ a: pileOf([HIDDEN, HIDDEN]), b: pileOf([0]) }, { all: [0, 1] }, rng), /more cards are hidden/)
})

// ─── A whole game over it, with `Match` ──────────────────────────────────────

/** Lay a card of the top one's suit or rank, or take one. First with none wins. */
type Q = "hand0" | "hand1" | "stock" | "pile"
type S = { readonly table: Table<Q>; readonly side: 0 | 1; readonly passed: number }
const RULES: TurnRules<S, string> = {
  start: (seed) => {
    const { hands, stock } = deal(stream(seed, "deal").shuffle([...DECK.all]), 2, 5)
    return { table: { hand0: pileOf(hands[0]), hand1: pileOf(hands[1]), stock: pileOf(stock.slice(0, -1), stock.length - 1), pile: pileOf(stock.slice(-1)) }, side: 0, passed: 0 }
  },
  turn: (s) => s.side,
  moves: (s) => {
    const from = `hand${s.side}` as const
    const top = topOf(s.table.pile) as Card
    const lay = s.table[from].cards.filter((c) => DECK.suitOf(c) === DECK.suitOf(top) || DECK.rankOf(c) === DECK.rankOf(top)).map((card) => writeMove({ from, to: "pile", card }))
    return lay.length > 0 ? lay : s.table.stock.cards.length > 0 ? [writeMove({ from: "stock", to: from })] : ["pass"]
  },
  play: (s, text) => {
    const m = readMove(text, s.table)
    const next = m ? carry(s.table, m) : s.table
    return { table: next, side: s.side === 0 ? 1 : 0, passed: m ? 0 : s.passed + 1 }
  },
  over: (s) => (s.table.hand0.cards.length === 0 ? 0 : s.table.hand1.cards.length === 0 ? 1 : s.passed > 1 ? "draw" : null),
}
const OWL: Opponent<S, string> = { pace: [0.5, 0.5], patience: 3, mind: (s, { rng }) => ({ think: () => true, decide: () => rng.pick(RULES.moves(s)) }) }

test("a game put down after every move and picked up from its text goes on exactly as it would have", () => {
  for (let seed = 1; seed <= 12; seed++) {
    let put = new Match(RULES, OWL, { seed, side: 0 })
    const whole = new Match(RULES, OWL, { seed, side: 0 })
    while (whole.over === null) {
      for (const m of [whole, put]) if (m.mine) m.play(RULES.moves(m.state)[0] as string)
      else while (!m.mine && m.over === null) m.tick(0.1, 1)
      put = Match.from(RULES, OWL, readMatch<string>(JSON.parse(JSON.stringify(put.data()))) as never) as typeof put
      assert.ok(put, "every move of ours can be read back")
      assert.deepEqual(put.state, whole.state)
      assert.deepEqual(cardsOn(whole.state.table), DECK.all)
    }
  }
})

test("a take-back puts every card where it was, all the way to the deal", () => {
  const match = new Match(RULES, null, { seed: 4, side: 0 })
  const states = [match.state]
  while (match.over === null) {
    match.play(RULES.moves(match.state).at(-1) as string)
    states.push(match.state)
  }
  assert.ok(states.length > 6)
  while (match.canUndo) {
    states.pop()
    match.undo()
    assert.deepEqual(match.state, states.at(-1))
  }
  assert.deepEqual(match.state, RULES.start(4))
})
