import assert from "node:assert/strict"
import { test } from "node:test"

import { PROVEN, Search } from "../../../../parts/search/index.ts"
import { birdOf, deal, outcome, place, riddleAgain, RIDDLES, riddleShut, rulesOf, seat, type State, turning } from "./board.ts"
import { type ChildId, childMove, playOut, replay, RIVALS, wonBy } from "./rivals.ts"
import { tellings } from "./told.ts"
import { birdsMet, RIDDLE_STOP, riddleAt, riddleRound, riddlesMet, stopAt, TOUR } from "./tour.ts"

const RULES = rulesOf("riddle")
const ends = (s: State) => new Search(RULES, s, { depth: 20, nodes: 400_000, margin: Number.POSITIVE_INFINITY }).finish().scores
/** Wins in twenty tries at a riddle, by the game's own bird. */
const solves = (child: ChildId, seed: number, tries = 20) => {
  let won = 0
  for (let k = 0; k < tries; k++) {
    let t = deal("riddle", seed)
    const me = t.turn
    for (let i = 0; t.moves.length > 0; i++) t = place(t, t.turn === me ? childMove(child, "riddle", t, k * 101 + 7, i) : (ends(t)[0]?.move as number))
    if (outcome(t) === me) won += 1
  }
  return won / tries
}
const all = RIDDLES.map((_, n) => n)
const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length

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
test("a riddle is solved by looking: a careful child solves each, a middle one most, a careless one far more than a hand that only taps", () => {
  const by = Object.fromEntries((["mindless", "careless", "middle", "careful"] as const).map((c) => [c, all.map((n) => solves(c, n))])) as Record<ChildId, number[]>
  for (const n of all) {
    assert.ok((by.careful[n] ?? 0) >= 0.75, `careful, riddle ${n}: ${by.careful[n]}`)
    assert.ok((by.middle[n] ?? 0) >= 0.5, `middle, riddle ${n}: ${by.middle[n]}`)
  }
  assert.ok(mean(by.careless.slice(0, 8)) >= 0.5, `careless, the first eight: ${mean(by.careless.slice(0, 8))}`)
  assert.ok(mean(by.careless.slice(0, 8)) >= mean(by.mindless.slice(0, 8)) + 0.3)
  assert.ok(mean(by.careless) >= mean(by.mindless) + 0.2, `${mean(by.careless)} against ${mean(by.mindless)}`)
  assert.ok(mean(by.mindless) <= 0.25, `mindless ${mean(by.mindless)}`)
})
test("a place that was tried and did not win is shut the next time, never the answer, and two are always left", () => {
  for (const n of all) {
    const answer = RIDDLES[n]?.[3] as number
    let seed = n
    assert.equal(riddleAgain(seed, answer), seed)
    for (let tries = 0; tries < 9; tries++) {
      const { moves } = deal("riddle", seed)
      assert.ok(moves.includes(answer) && moves.length >= 2)
      const tried = moves.find((m) => m !== answer) as number
      const next = riddleAgain(seed, tried)
      if (moves.length > 2) assert.ok(riddleShut(next).includes(tried) && deal("riddle", next).moves.length === moves.length - 1)
      else assert.equal(next, seed)
      seed = next
      assert.equal(seed % RIDDLES.length, n)
    }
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
test("what the card says of a riddle the child did in it, and not whoever was there before", () => {
  for (const n of all) for (const child of ["mindless", "careful"] as const) {
    const side = seat("riddle", n)
    const match = playOut({ rival: "crumb", garden: "riddle", seed: n, side, ease: 0, child })
    const states = replay(match, "riddle")
    const landed = new Set(states.flatMap((s) => (s.last?.side === side ? [s.last.at, ...s.last.turned] : [])))
    const start = states[0] as State
    const safe = (s: State, nest: boolean) => s.board.perches.filter((c) => s.board.safe[c] && s.board.nest[c] === nest && s.cells[c] === birdOf(side))
    for (const t of tellings(states, side)) {
      const count = Number(/\d+/.exec(t.say)?.[0] ?? 1)
      if (t.kind === "nest" || t.kind === "corner") assert.equal(safe(t.at, t.kind === "nest").filter((c) => landed.has(c)).length, count, `riddle ${n}: ${t.say}`)
      if (t.kind === "ahead") assert.ok(count > start.counts[side] - start.counts[side === 0 ? 1 : 0], `riddle ${n}: ${t.say}`)
    }
    assert.notEqual(wonBy(match.over, side), undefined)
  }
})
