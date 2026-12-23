import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { PROVEN, Search } from "../../../../parts/search/index.ts"
import { deal, outcome, place, RIDDLES, rulesOf, type State, turning } from "./board.ts"
import { RIDDLE_STOP, riddleAt, riddleRound, riddlesMet, stopAt } from "./tour.ts"

const RULES = rulesOf("riddle")
const ends = (s: State) => new Search(RULES, s, { depth: 20, nodes: 400_000, margin: Number.POSITIVE_INFINITY }).finish().scores

test("every riddle has one answer: it wins against anybody, nothing else does, and most are not where the most birds turn", () => {
  let hidden = 0
  for (let n = 0; n < RIDDLES.length; n++) {
    const s = deal("riddle", n)
    const answers = ends(s).filter((x) => x.score >= PROVEN)
    assert.ok(s.moves.length >= 3, `${n}`)
    assert.equal(answers.length, 1, `riddle ${n}`)
    const answer = answers[0]?.move as number
    if (turning(s, answer).turned.length < Math.max(...s.moves.map((m) => turning(s, m).turned.length))) hidden += 1
    // Once it is found it is won: a child who saw it is not caught out after.
    const rng = new Rng(n + 1)
    let won = 0
    for (let k = 0; k < 20; k++) {
      let t = place(s, answer)
      while (t.moves.length > 0) t = place(t, t.turn === s.turn ? rng.pick(t.moves) : (ends(t)[0]?.move as number))
      if (outcome(t) === s.turn) won += 1
    }
    assert.ok(won >= 14, `riddle ${n}: ${won} of 20`)
  }
  assert.ok(hidden >= RIDDLES.length - 2)
})
test("one comes every ninth match, the next one each time, whatever was won; and each can be gone back to", () => {
  const set = Array.from({ length: 200 }, (_, games) => riddleAt(games)).filter((n) => n !== null)
  assert.deepEqual(set, set.map((_, i) => i))
  assert.equal(riddlesMet(riddleRound(0)), 0)
  for (let n = 0; n < RIDDLES.length; n++) {
    assert.equal(riddleAt(riddleRound(n)), n)
    assert.equal(riddlesMet(riddleRound(n) + 1), n + 1)
    assert.equal(stopAt(RIDDLE_STOP, 0, riddleRound(n)).garden, "riddle")
  }
})
