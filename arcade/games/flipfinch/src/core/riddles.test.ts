import assert from "node:assert/strict"
import { test } from "node:test"

import { PROVEN, Search } from "../../../../parts/search/index.ts"
import { deal, place, riddleAgain, riddleAnswer, riddleEggs, RIDDLES, riddleShut, riddleTurns, rulesOf, type State, turning } from "./board.ts"
import { type ChildId, childMove, RIVALS } from "./rivals.ts"
import { birdsMet, RIDDLE_STOP, riddleAt, riddleRound, riddlesMet, stopAt, TOUR } from "./tour.ts"

const RULES = rulesOf("riddle")
const ends = (s: State) => new Search(RULES, s, { depth: 20, nodes: 400_000, margin: Number.POSITIVE_INFINITY }).finish().scores
/** How often the answer is the first place tried, how many it takes with each miss shut, and the eggs it brings, each on average. */
const tries = (child: ChildId, n: number, times = child === "mindless" || child === "careless" ? 300 : 40) => {
  let first = 0
  let took = 0
  let eggs = 0
  let six = 0
  for (let k = 0; k < times; k++) {
    let seed = n
    for (let t = 1; ; t++) {
      const m = childMove(child, "riddle", deal("riddle", seed), k * 101 + 7, t)
      if (m === riddleAnswer(seed)) {
        first += t === 1 ? 1 : 0
        took += t
        eggs += riddleEggs(seed)
        six += t <= 6 ? 1 : 0
        break
      }
      seed = riddleAgain(seed, m)
    }
  }
  return { first: first / times, took: took / times, eggs: eggs / times, six: six / times }
}
type Tried = ReturnType<typeof tries>
const all = RIDDLES.map((_, n) => n)

test("every riddle has one answer, the one written down, of four places or more: in the first ten it is where the most birds turn, and after them not", () => {
  for (const n of all) {
    const s = deal("riddle", n)
    const answers = ends(s).filter((x) => x.score >= PROVEN).map((x) => x.move)
    assert.deepEqual(answers, [RIDDLES[n]?.[3]], `riddle ${n}`)
    assert.ok(s.moves.length >= 4, `riddle ${n}`)
    const most = Math.max(...s.moves.map((m) => turning(s, m).turned.length))
    assert.equal(turning(s, answers[0] as number).turned.length === most, n < 10, `riddle ${n}`)
  }
})
test("looking pays at every riddle: a middle child and a careful one find it far sooner than a hand that taps, and in the first ten so does a careless one", () => {
  for (const n of all) {
    const [taps, careless, middle, careful] = (["mindless", "careless", "middle", "careful"] as const).map((c) => tries(c, n)) as [Tried, Tried, Tried, Tried]
    assert.ok(careful.first >= 0.9 && middle.first >= 0.7, `riddle ${n}: ${careful.first} ${middle.first}`)
    assert.ok(taps.first <= 0.35, `riddle ${n}: ${taps.first}`)
    assert.ok(middle.eggs >= taps.eggs + 0.8, `riddle ${n}: ${middle.eggs} eggs, and ${taps.eggs} for tapping`)
    if (n < 10) assert.ok(careless.eggs >= taps.eggs + 0.4 && careless.first >= taps.first + 0.2, `riddle ${n}: ${careless.eggs} and ${taps.eggs}`)
    // The last six lay a trap for whoever takes the most birds. It is no wall.
    assert.ok(careless.took <= 5 && careless.six >= 0.9, `riddle ${n}: ${careless.took} tries`)
  }
})
test("a place that was tried is shut the next time, never the answer; and an egg fewer for each, but never none", () => {
  for (const n of all) {
    const answer = riddleAnswer(n)
    assert.equal(riddleAgain(n, answer), n)
    let seed = n
    for (let misses = 0; ; misses++) {
      const { moves } = deal("riddle", seed)
      assert.ok(moves.includes(answer))
      assert.equal(riddleShut(seed).length, misses)
      assert.equal(riddleEggs(seed), Math.max(1, 3 - misses))
      assert.equal(seed % RIDDLES.length, n)
      const tried = moves.find((m) => m !== answer)
      if (tried === undefined) break
      seed = riddleAgain(seed, tried)
      assert.ok(riddleShut(seed).includes(tried))
    }
  }
})
test("the lamp points at no wrong answer: where it counts birds the most is the answer, and where that is a trap it counts the places left to the other side, and the fewest is", () => {
  for (const n of all) {
    const s = deal("riddle", n)
    const answer = riddleAnswer(n)
    const left = (m: number) => {
      const t = place(s, m)
      return t.turn === s.turn ? 0 : t.moves.length
    }
    if (riddleTurns(n)) assert.equal(turning(s, answer).turned.length, Math.max(...s.moves.map((m) => turning(s, m).turned.length)), `riddle ${n}`)
    else assert.equal(left(answer), Math.min(...s.moves.map(left)), `riddle ${n}`)
  }
})
test("one comes every ninth match, the next one each time, whatever was won; and each can be gone back to", () => {
  const set = Array.from({ length: 200 }, (_, games) => riddleAt(games)).filter((n) => n !== null)
  assert.deepEqual(set, set.map((_, i) => i))
  assert.equal(riddlesMet(riddleRound(0)), 0)
  for (const n of all) {
    assert.equal(riddleAt(riddleRound(n)), n)
    assert.equal(riddlesMet(riddleRound(n) + 1), n + 1)
    assert.equal(stopAt(RIDDLE_STOP, 0, riddleRound(n)).garden, "riddle")
  }
})
test("it is set by a bird the child has met, however few that is", () => {
  for (let won = 0; won <= TOUR.length; won++) {
    const marks = TOUR.map((_, i) => (i < won ? 1 : 0))
    for (const n of all) assert.ok(birdsMet(marks).includes(stopAt(RIDDLE_STOP, 0, riddleRound(n), marks).rival), `${won} won, riddle ${n}`)
  }
  assert.equal(new Set(all.map((n) => stopAt(RIDDLE_STOP, 0, riddleRound(n)).rival)).size, RIVALS.length)
})
