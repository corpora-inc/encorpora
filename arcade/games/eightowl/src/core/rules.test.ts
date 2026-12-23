import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { advice, bestSuit, choose, type Habit, inManner, isOwn, owlsAt, viewOf } from "./mind.ts"
import { homeSitting, OWLS, PLACES, sittingAt, tableOf } from "./places.ts"
import { CHILDREN, type Child, newRound, playOut, roundFrom, wonBy } from "./round.ts"
import { DECK, fits, HAND_MOST, handOf, isHouse, isOwl, lay, moves, play, playable, POWER_LIST, readMove, start, type State, type Table, topOf, WAYS, winner } from "./rules.ts"

const c = (suit: number, rank: number) => DECK.card(suit, rank)
/** A state with these hands, this card up, and the rest of the deck in the stock. */
function given(hands: number[][], top: number, powers: Table["powers"] = [], more: Partial<State> = {}, ways: Table["ways"] = []): State {
  const used = new Set([...hands.flat(), top])
  return { ...start({ owls: hands.length - 1, powers, ways }, 1), hands, pile: [top], suit: DECK.suitOf(top), stock: DECK.all.filter((x) => !used.has(x)), open: [], ...more }
}
const all = (s: State) => [...s.hands.flat(), ...s.open, ...s.stock, ...s.pile].sort((a, b) => a - b)

test("the numbers of the cards do not move: rounds put down are kept by them", () => {
  assert.equal(DECK.all.length, 36)
  assert.deepEqual([c(0, 1), c(1, 8), c(3, 9)], [0, 16, 35])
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
    const table: Table = { owls: 1 + (seed % 3), powers: POWER_LIST.filter(() => rng.chance(0.5)), ways: WAYS.filter(() => rng.chance(0.5)) }
    let s = start(table, seed)
    assert.ok(!isOwl(s.pile[0] as number) && s.hands.every((h, seat) => h.length === handOf(table, seat)))
    let n = 0
    while (winner(s) === null) {
      // It lays when it can, most of the time, as anyone does: two who only take go on for as long as they like.
      const can = moves(s)
      const lays = can.filter((m) => readMove(m))
      s = play(s, rng.pick(lays.length > 0 && rng.chance(0.8) ? lays : can))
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

test("an owl never looks at another's cards: change them, and at every seat it does the same", () => {
  const crew = owlsAt(OWLS.slice(0, 3).map((o) => o.mind), () => true)
  for (let seed = 1; seed <= 300; seed++)
    for (const seat of [1, 2, 3]) {
      const s: State = { ...start({ owls: 3, powers: POWER_LIST, ways: WAYS }, seed), seat }
      const hidden = [...s.hands.flatMap((h, i) => (i === seat ? [] : h)), ...s.stock]
      const swapped = new Rng(seed).shuffle([...hidden])
      const other: State = { ...s, hands: s.hands.map((h, i) => (i === seat ? h : swapped.splice(0, h.length))), stock: swapped }
      const by = (x: State) => crew.mind(x, { rng: new Rng(seed), ease: seed % 4 }).decide()
      assert.equal(by(s), by(other))
    }
})

test("two cards lie open: either may be taken, another comes in its place, and it is laid at once if it fits", () => {
  const s = given([[c(1, 3), c(2, 4)], [c(1, 4)]], c(0, 6), [], { open: [c(3, 9), c(0, 1)], stock: [c(2, 2), c(2, 7)] }, ["open"])
  assert.deepEqual([...moves(s)].sort(), ["take", "take0", "take1"])
  const fit = play(s, "take1")
  assert.deepEqual(fit.open, [c(3, 9), c(2, 7)])
  assert.deepEqual([fit.seat, moves(fit)], [0, [lay(c(0, 1))]])
  const not = play(s, "take0")
  assert.equal(not.seat, 1)
  assert.ok(not.hands[0]?.includes(c(3, 9)))
  // With nothing left to turn up, its place stays empty.
  assert.deepEqual(play({ ...s, stock: [], pile: [c(0, 6)] }, "take0").open, [c(0, 1)])
})

test("cards of one number go together: one of them has to fit, the one chosen lies on top, and owls go alone", () => {
  const s = given([[c(0, 4), c(1, 4), c(2, 4), c(3, 8), c(2, 8), c(1, 3)], [c(1, 5)]], c(0, 6), [], {}, ["pairs"])
  assert.deepEqual(playable(s).sort((a, b) => a - b), [c(0, 4), c(1, 4), c(2, 4), c(2, 8), c(3, 8)].sort((a, b) => a - b))
  const next = play(s, lay(c(2, 4)))
  assert.deepEqual(next.hands[0], [c(3, 8), c(2, 8), c(1, 3)])
  assert.equal(next.pile.at(-1), c(2, 4))
  assert.equal(next.suit, 2)
  assert.equal(play(s, lay(c(3, 8), 1)).hands[0]?.length, 5)
  assert.deepEqual(playable(given([[c(1, 4), c(2, 4)], [c(1, 5)]], c(0, 6), [], {}, ["pairs"])), [])
})

test("each owl has a manner that shows: it does its own thing much more often than one with no manner, and no two have the same", () => {
  const seen = new Set<string>()
  for (const owl of OWLS) {
    const habit: Habit = owl.mind.habit
    seen.add(JSON.stringify(habit))
    if (habit.is === "plain") continue
    const share = (like: Habit) => {
      let [did, could] = [0, 0]
      for (let seed = 1; seed <= 4000; seed++) {
        const s = start({ owls: 1, powers: ["gift", "flock", "echo"], ways: ["open", "pairs"] }, seed)
        const can = playable(s)
        const does = (x: number) => !isOwl(x) && isOwn(habit, { table: s.table, top: topOf(s), suit: s.suit }, x, null)
        const n = can.filter(does).length
        if (n === 0 || n === can.length) continue
        could += 1
        const m = readMove(choose(viewOf(s, true), { ...owl.mind, notice: 1, habit: like }, new Rng(seed)))
        if (m && does(m.card)) did += 1
      }
      return did / could
    }
    const [own, none] = [share(habit), share({ is: "plain" })]
    assert.ok(own > 0.72, `${owl.name}: ${own}`)
    assert.ok(own > none + 0.15, `${owl.name}: ${own}, ${none} without`)
  }
  assert.equal(seen.size, OWLS.length)
})

/** Over whole rounds at its own table: the share of what this owl lays that is its own thing; and every word it may say is true. */
function ownShare(at: number, like: Habit): number {
  const owl = OWLS[at] as (typeof OWLS)[number]
  const sitting = homeSitting(at)
  let [own, lays] = [0, 0]
  for (let seed = 1; seed <= 600; seed++) {
    let s = start(tableOf(sitting), seed)
    const rng = new Rng(seed)
    for (let i = 0; i < 300 && winner(s) === null; i++) {
      const mind = s.seat === 0 ? CHILDREN.middling : s.seat === 1 ? { ...owl.mind, habit: like } : (OWLS[sitting.owls[s.seat - 1] as number] as (typeof OWLS)[number]).mind
      const m = choose(viewOf(s, moves(s).includes("take")), mind, rng)
      const it = readMove(m)
      if (s.seat === 1 && it) {
        const is = isOwn(owl.mind.habit, { table: s.table, top: topOf(s), suit: s.suit }, it.card, it.named)
        lays += 1
        if (is) own += 1
        if (owl.mind.habit.is !== "plain") assert.equal(inManner(owl.mind.habit, s, m), is)
      }
      assert.ok(moves(s).includes(m), m)
      s = play(s, m)
    }
  }
  return own / lays
}
test("an owl's habit shows over whole rounds: its own thing at least 15 in 100 more than without it", () => {
  for (const [i, { name, mind }] of OWLS.entries()) {
    if (mind.habit.is === "plain") continue
    const [own, none] = [ownShare(i, mind.habit), ownShare(i, { is: "plain" })]
    assert.ok(own - none >= 0.15, `${name}: ${own.toFixed(2)}, and ${none.toFixed(2)} without`)
  }
})
test("an owl says it likes small ones over a small one, and never over an eight", () => {
  const s = given([[c(0, 3)], [c(0, 2), c(1, 8), c(0, 9)]], c(0, 6), [], { seat: 1 })
  const says = (habit: Habit, m: string) => inManner(habit, s, m)
  assert.ok(says({ is: "small" }, lay(c(0, 2))))
  assert.ok(!says({ is: "small" }, lay(c(1, 8), 0)))
  assert.ok(!says({ is: "suit", suit: 3 }, lay(c(0, 2))))
  assert.ok(says({ is: "suit", suit: 3 }, lay(c(1, 8), 3)))
  assert.ok(!says({ is: "suit", suit: 3 }, "take"))
})

test("a house's own rule does what its picture says", () => {
  const steps = given([[c(1, 5), c(1, 7), c(1, 4), c(2, 8)], [c(3, 1)]], c(0, 6), [], {}, ["steps"])
  assert.deepEqual(playable(steps).sort((a, b) => a - b), [c(1, 5), c(1, 7), c(2, 8)].sort((a, b) => a - b))
  // A card on its own number: the next has one more. On its suit: nobody has.
  const ball = given([[c(1, 6), c(0, 2), c(2, 1)], [c(3, 1)]], c(0, 6), [], {}, ["ball"])
  assert.equal(play(ball, lay(c(1, 6))).hands[1]?.length, 2)
  assert.ok(play(ball, lay(c(1, 6))).happened.some((e) => e.what === "ball" && e.seat === 1))
  assert.equal(play(ball, lay(c(0, 2))).hands[1]?.length, 1)
  // The lit suit goes on anything; the lantern moves on with each card laid.
  const light = given([[c(3, 2), c(1, 1)], [c(2, 4), c(2, 5)]], c(0, 6), [], { lit: 3 }, ["light"])
  assert.deepEqual(playable(light), [c(3, 2)])
  assert.equal(play(light, lay(c(3, 2))).lit, 0)
  assert.equal(play(light, "take").lit, 3)
  // An eight does not go last, and one of two does.
  const bell = given([[c(3, 8)], [c(2, 4), c(2, 5)]], c(0, 6), [], {}, ["bell"])
  assert.deepEqual(playable(bell), [])
  assert.deepEqual(playable({ ...bell, hands: [[c(3, 8), c(2, 8)], [c(2, 4)]] }).length, 2)
})
test("only an owl may take a card and lay none, once in a round, and with a small wing", () => {
  const s = given([[c(1, 3)], [c(1, 4), c(3, 3)]], c(0, 6), [], { stock: [c(0, 1)], seat: 1 })
  assert.ok(moves(play(s, "take")).includes("keep"))
  assert.equal(play(play(s, "take"), "keep").seat, 0)
  assert.ok(!moves(play({ ...s, seat: 0 }, "take")).includes("keep"))
  assert.ok(!moves(play({ ...s, kept: [1] }, "take")).includes("keep"))
  assert.ok(!moves(play({ ...s, hands: [[c(1, 3)], [c(1, 4), c(3, 3), c(3, 4), c(3, 5), c(3, 7), c(3, 9)]] }, "take")).includes("keep"))
})

test("the hint can always be laid, wins when a card can win, and names the suit there is most of", () => {
  for (let seed = 1; seed <= 500; seed++) {
    const s = start({ owls: 1, powers: POWER_LIST, ways: seed % 2 ? WAYS : [] }, seed)
    const a = advice(s, true)
    assert.ok(a)
    if ("take" in a) assert.deepEqual(playable(s), [])
    assert.ok(moves(s).includes("take" in a ? a.take : lay(a.card, a.named)))
  }
  const card = (s: State) => {
    const a = advice(s, true)
    return a && "card" in a ? a.card : null
  }
  assert.equal(card(given([[c(0, 3)], [c(1, 1)]], c(0, 6))), c(0, 3))
  assert.equal(card(given([[c(0, 9), c(0, 2), c(1, 6)], [c(1, 1)]], c(0, 6), ["flock"])), c(0, 9))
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
  assert.deepEqual(PLACES.flatMap((p) => p.fresh ?? []).sort(), [...POWER_LIST, ...WAYS].sort())
  const known = new Set<string>()
  for (const p of PLACES) {
    for (const x of [...p.powers, ...p.ways]) if (x !== p.fresh) assert.ok(known.has(x), `${p.name}: ${x} was never shown`)
    if (p.fresh) known.add(p.fresh)
  }
  for (let seed = 0; seed < 300; seed++) {
    const s = sittingAt(1, 9, 4, seed)
    assert.ok(s.owls.length >= 1 && s.owls.length <= 3 && new Set(s.owls).size === s.owls.length)
    assert.ok(s.owls.every((o) => o < 4) && s.powers.every((x) => x === "gift" || x === "wind"))
    if (s.owls.length === 1) assert.ok(!s.powers.includes("wind"))
    assert.deepEqual(s.ways, ["open", "pairs"])
    // A house keeps its own rule, and no table has two.
    const late = sittingAt(seed % PLACES.length, 9, PLACES.length, seed).ways.filter(isHouse)
    assert.ok(late.length <= 1)
    const own = PLACES[seed % PLACES.length]?.ways.find(isHouse)
    if (own) assert.deepEqual(late, [own])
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
  // Four sit there: an even share would be a quarter.
  assert.ok(best > 0.25 && best < 0.5, String(best))
  // Thinking beats a child who lays anything, and one who only presses Enter, at every place once the cards lie open.
  for (const place of PLACES.keys()) {
    if (place < 1) continue
    const careful = rate(place, "careful")
    for (const child of ["mindless", "enter"] as const) {
      const by = careful - rate(place, child)
      assert.ok(by > (place === tower || PLACES[place]?.id === "hives" || PLACES[place]?.id === "stage" ? 0.07 : 0.1), `${place} ${child}: ${by}`)
    }
  }
  assert.ok(rate(8, "careless", 4) > rate(8, "careless") + 0.1)
  assert.ok(Object.keys(CHILDREN).length === 4 && readMove("take") === null)
})
