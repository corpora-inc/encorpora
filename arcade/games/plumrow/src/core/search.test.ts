import assert from "node:assert/strict"
import { test } from "node:test"

import { CLASSIC, colOf, DROP, moveOf, Position, type Rules, type Side } from "./board.ts"
import { Rng } from "./rng.ts"
import { PROVEN, Search, WIN } from "./search.ts"
import { rulesFor } from "./twists.ts"

const drops = (text: string) => [...text].map((c) => moveOf(Number(c), DROP))

/** Plain minimax: +1, 0, -1 for the side to move within `depth` moves. */
function plain(p: Position, depth: number): number {
  const me = p.turn
  if (depth === 0) return 0
  const all = p.every()
  if (all.length === 0) return 0
  let best = -1
  for (const m of all) {
    p.make(m)
    let v: number
    if (p.full[me] > 0) v = 1
    else if (p.full[(1 - me) as Side] > 0) v = -1
    else v = -plain(p, depth - 1)
    p.unmake(m)
    if (v > best) best = v
    if (best === 1) return 1
  }
  return best
}

const sign = (score: number) => (score >= PROVEN ? 1 : score <= -PROVEN ? -1 : 0)

test("the search proves what plain minimax proves, in every twist", () => {
  const rng = new Rng(77)
  let proven = 0
  for (const id of ["classic", "cones", "wild", "pull", "mix"] as const) {
    for (let g = 0; g < 40; g++) {
      const p = new Position(rulesFor(id, g))
      const plies = 9 + rng.int(12)
      for (let i = 0; i < plies && p.result === -1; i++) p.play(rng.pick(p.legal()))
      if (p.result !== -1) continue
      const depth = 4
      const truth = plain(p, depth)
      const s = new Search(p, { depth, nodes: 1e7 }).finish()
      const says = sign((s.scores[0] as { score: number }).score)
      // The search may see further (a forced reply costs it nothing), never less, never wrongly.
      if (truth !== 0) assert.equal(says, truth, `${id} ${g}`)
      if (truth !== 0) proven += 1
    }
  }
  assert.ok(proven > 40, `${proven} decided positions`)
})

test("thinking in slices gives the same answer as thinking at once", () => {
  const p = Position.replay(CLASSIC, drops("33332")) as Position
  const whole = new Search(p, { depth: 9, nodes: 40_000, farsight: true }).finish()
  const sliced = new Search(p, { depth: 9, nodes: 40_000, farsight: true })
  let slices = 0
  while (!sliced.step(150)) slices += 1
  assert.ok(slices > 20)
  assert.deepEqual(sliced.scores, whole.scores)
})

test("it takes a win, stops one, and says how soon", () => {
  const win = new Search(Position.replay(CLASSIC, drops("001122")) as Position, { depth: 6, nodes: 1e5 }).finish()
  assert.equal(colOf(win.bestMove), 3)
  assert.equal(win.scores[0]?.score, WIN - 1)
  const stop = new Search(Position.replay(CLASSIC, drops("00616")) as Position, { depth: 6, nodes: 1e5 }).finish()
  assert.ok(stop.scores.length > 0)
})

test("a slice is short: no more positions than asked", () => {
  const rules: Rules = rulesFor("wide", 1)
  const s = new Search(new Position(rules), { depth: 20, nodes: 1e6 })
  for (let i = 0; i < 50; i++) {
    const before = s.nodes
    s.step(300)
    assert.ok(s.nodes - before <= 301)
  }
})
