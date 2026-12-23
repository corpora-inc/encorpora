// The thinking: it sees the same moves as the rules, answers the same however
// it is sliced, finds forced wins, and stops at its budget.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "./rng.ts"
import { AMERICAN, type Board, boardText, landing, movesFor, padAt, play, pondOf, readBoard, type Rules, type Side, startBoard } from "./rules.ts"
import { keyOf, Search, WIN } from "./search.ts"

const VARIANTS: Rules[] = [
  AMERICAN,
  { ...AMERICAN, must: false },
  { ...AMERICAN, size: 6, rows: 2 },
  { ...AMERICAN, back: true, fly: true, rocks: [13, 18] },
  { ...AMERICAN, goal: "lose" },
  { ...AMERICAN, goal: "crown", rows: 2 },
]

function scatter(rules: Rules, rng: Rng, full: number): Board {
  const b = new Int8Array(pondOf(rules).count)
  for (let i = 0; i < b.length; i++) if (!rules.rocks.includes(i) && rng.next() < full) b[i] = rng.pick([1, 1, 2, -1, -1, -2])
  return b
}

test("it sees exactly the moves the rules give, in every variant", () => {
  const rng = new Rng(11)
  for (const rules of VARIANTS) {
    for (let k = 0; k < 500; k++) {
      const b = scatter(rules, rng, 0.15 + rng.next() * 0.4)
      for (const side of [1, -1] as Side[]) {
        const want = new Set(movesFor(rules, b, side).map((m) => `${m.from} ${landing(m)} ${m.caps.reduce((s, c) => s | (1 << c), 0)}`))
        const got = new Search(rules, b, side, { depth: 1, nodes: 1, margin: 0 }).list().map((m) => m.join(" "))
        assert.deepEqual(got.sort(), [...want].sort(), boardText(b))
      }
    }
  }
})

test("sliced thinly or not at all, the answer is the same", () => {
  const rng = new Rng(3)
  for (const rules of VARIANTS) {
    let b = startBoard(rules)
    let side: Side = 1
    for (let k = 0; k < 6; k++) {
      const moves = movesFor(rules, b, side)
      if (moves.length === 0) break
      b = play(rules, b, rng.pick(moves))
      side = side === 1 ? -1 : 1
    }
    const limits = { depth: 9, nodes: 6000, margin: 20 }
    const whole = new Search(rules, b, side, limits).finish()
    const thin = new Search(rules, b, side, limits)
    let slices = 0
    while (!thin.step(37)) slices += 1
    assert.ok(slices > 20 || whole.nodes < 800, `${slices} slices`)
    assert.deepEqual(thin.roots, whole.roots)
    assert.equal(thin.nodes, whole.nodes)
    assert.ok(whole.nodes <= limits.nodes + 1 || whole.depth === 1, `${whole.nodes} positions`)
  }
})

/** Every line to a fixed depth, with nothing clever: what the search must agree with where a win is forced. */
function forced(rules: Rules, b: Board, side: Side, plies: number): number {
  const moves = movesFor(rules, b, side)
  if (moves.length === 0) return rules.goal === "lose" ? 1 : -1
  if (plies === 0) return 0
  let best = -1
  for (const m of moves) {
    const crowned = rules.goal === "crown" && Math.abs(b[m.from] as number) === 1 && Math.abs(play(rules, b, m)[landing(m)] as number) === 2
    best = Math.max(best, crowned ? 1 : -forced(rules, play(rules, b, m), side === 1 ? -1 : 1, plies - 1))
    if (best === 1) break
  }
  return best
}

test("where a side can force a win or cannot escape a loss, the search knows it", () => {
  const rng = new Rng(77)
  let decided = 0
  for (const rules of VARIANTS) {
    for (let k = 0; k < 160; k++) {
      const b = scatter(rules, rng, 0.2)
      if (movesFor(rules, b, 1).length === 0) continue
      const truth = forced(rules, b, 1, 4)
      if (truth === 0) continue
      decided += 1
      const s = new Search(rules, b, 1, { depth: 8, nodes: 200_000, margin: 0 }).finish()
      const score = s.choice?.score ?? 0
      assert.equal(Math.sign(score), truth, `${boardText(b)} ${JSON.stringify(rules)}`)
      // With one move to make it does not look far.
      if (s.roots.length > 1) assert.ok(Math.abs(score) > WIN - 100, `${score} for ${boardText(b)}`)
    }
  }
  assert.ok(decided > 80, `only ${decided} were decided`)
})

test("a repeat of the game so far reads as level", () => {
  // One crown each, far apart: stepping back into a position already seen is worth nothing.
  const b = readBoard(".".repeat(32), 32) as Board
  b[padAt(8, 1, 0)] = -2
  b[padAt(8, 6, 7)] = 2
  b[padAt(8, 0, 7)] = 2
  const moves = movesFor(AMERICAN, b, 1)
  const seen = moves.map((m) => keyOf(boardText(play(AMERICAN, b, m)), -1))
  const s = new Search(AMERICAN, b, 1, { depth: 6, nodes: 20_000, margin: 0 }, undefined, seen).finish()
  assert.equal(s.choice?.score, 0)
})
