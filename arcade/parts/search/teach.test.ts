import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng, stream } from "../rng/index.ts"
import type { Side } from "../turns/index.ts"
import { type Board, THREE } from "./games.ts"
import { advise, choose, eased, guide, Hints, rival, Search, type Skill, seenAs, skillAt, teach, WIN } from "./index.ts"

const s = (...scores: number[]) => scores.map((score, move) => ({ move, score }))
const shown = (scores: ReturnType<typeof s>, loses?: number) => {
  const seen = Array.from({ length: 60 }, (_, i) => teach(scores, new Rng(i), loses))
  assert.equal(new Set(seen.map((h) => h.kind)).size, 1)
  return [seen[0]?.kind, [...new Set(seen.map((h) => h.move))].sort()]
}

test("a hint shows the next best: never the best, never a loss", () => {
  assert.deepEqual(shown(s(5, 90, 40, 40, -WIN)), ["good", [2, 3]])
  assert.deepEqual(shown(s(WIN, 3, 2)), ["good", [1]])
  // As good as each other: any of them, for there is no better one to keep back.
  assert.deepEqual(shown(s(0, 0, 0, -WIN)), ["good", [0, 1, 2]])
  // One move and no more: there is nothing to give away.
  assert.deepEqual(shown(s(7)), ["good", [0]])
})
test("where all but one lose it says so, and where all lose it says that", () => {
  assert.deepEqual(shown(s(-WIN, 4, -WIN)), ["only", [1]])
  assert.deepEqual(shown(s(-WIN, -WIN)), ["lost", [0, 1]])
  // Any game with values of its own: a puzzle's sure squares, and its slips.
  assert.deepEqual(shown(s(0, 3, 2), 0), ["good", [2]])
  assert.deepEqual(shown(s(0, 3, 0), 0), ["only", [1]])
  assert.throws(() => teach([], new Rng(1)), /no move to teach/)
})

const after = (...moves: number[]) => moves.reduce((b, m) => THREE.play(b, m), THREE.start(0))
const best = { depth: 9, nodes: 50_000 }
const finish = <T extends { think: (ms: number) => boolean }>(t: T): T => {
  while (!t.think(9)) {
    // Thinking.
  }
  return t
}
test("in a real game: never the move that wins while another holds, and never one that loses, from anywhere", () => {
  const rng = new Rng(5)
  let good = 0
  for (let seed = 1; seed <= 60; seed++) {
    let b = THREE.start(0)
    for (let n = rng.int(6); n > 0 && THREE.over(b) === null; n--) b = THREE.play(b, rng.pick(THREE.moves(b)))
    if (THREE.over(b) !== null) continue
    const { scores } = new Search(THREE, b, { ...best, margin: Number.POSITIVE_INFINITY }).finish()
    const g = finish(guide(THREE, b, best, stream(seed, "h")))
    const { kind, move } = g.hint()
    assert.equal(g.decide(), move)
    const worth = scores.find((x) => x.move === move)?.score ?? Number.NaN
    if (kind === "good") {
      good += 1
      assert.ok(worth > -900_000)
      if (scores.some((x) => x.score < (scores[0]?.score ?? 0) && x.score > -900_000)) assert.ok(worth < (scores[0]?.score ?? 0))
    }
  }
  assert.ok(good > 25, String(good))
  // Mine to win at 2; the hint is some other place.
  assert.notEqual(finish(guide(THREE, after(0, 3, 1, 6), best, rng)).decide(), 2)
  assert.equal(finish(advise(THREE, after(0, 3, 1, 6), best)).decide(), 2)
})

// ─── How many, and when ──────────────────────────────────────────────────────

test("hints run out, and one is never on the heels of another", () => {
  const h = new Hints({ most: 2, rest: 2, wait: 9 })
  assert.deepEqual([h.ask(), h.ask()], [true, false])
  h.moved()
  assert.equal(h.ready, false)
  h.moved()
  assert.deepEqual([h.ready, h.ask()], [true, true])
  for (let i = 0; i < 9; i++) h.moved()
  assert.deepEqual([h.ready, h.used], [false, 2])
})
test("waiting brings nothing to a child who is not losing; to one who is, one, after the wait, out of the same few", () => {
  const h = new Hints({ most: 2, rest: 1, wait: 9 })
  for (let i = 0; i < 100; i++) assert.equal(h.waited(1, false), false)
  h.moved()
  const wait = (n: number) => Array.from({ length: n }, () => h.waited(1, true)).filter(Boolean).length
  assert.equal(wait(8), 0)
  h.touched()
  assert.equal(wait(8), 0)
  assert.equal(wait(1), 1)
  assert.equal(wait(500), 0, "one, and then a move of its own")
  h.moved()
  assert.equal(wait(8), 0)
  assert.equal(wait(100), 1)
  h.moved()
  assert.equal(wait(100), 0, "they have run out")
})
test("a game put down has as many left when it is picked up", () => {
  const spec = { most: 1, rest: 3, wait: 9 }
  const h = new Hints(spec)
  h.ask()
  assert.deepEqual(h.data(), { used: 1, since: 0 })
  assert.equal(new Hints(spec, JSON.parse(JSON.stringify(h.data()))).ready, false)
  assert.equal(new Hints(spec, { used: 1, since: 3 }).ready, false, "rested, and none left")
  const more = new Hints({ ...spec, most: 5 }, h.data())
  assert.equal(more.ready, false)
  for (let i = 0; i < 3; i++) more.moved()
  assert.equal(more.ready, true)
})
test("a hint every move, or hints without end, are refused", () => {
  assert.throws(() => new Hints({ most: 3, rest: 0, wait: 9 }), /every move/)
  assert.throws(() => new Hints({ most: Number.POSITIVE_INFINITY, rest: 1, wait: 9 }), /without end/)
})

// ─── Characters ──────────────────────────────────────────────────────────────

test("nothing in a character is better for being eased, however weak it was", () => {
  const all: Skill[] = [...[0, 0.3, 0.7, 1].map((d) => skillAt(d, { depth: 7, nodes: 2500 }, 6)), { depth: 1, nodes: 10, blur: 9, slip: 0.9 }, { depth: 3, nodes: 40, blur: 0, slip: 0.65, sees: { own: 0.8, theirs: 0.4 }, gentle: true }]
  for (const k of all)
    for (let e = 1; e <= 6; e++) {
      const x = eased(k, e, 6)
      assert.ok(x.depth <= k.depth && x.nodes <= k.nodes && x.blur > k.blur && x.slip >= k.slip, JSON.stringify([k, x]))
      if (k.sees) assert.ok(x.sees && x.sees.own < k.sees.own && x.sees.own > 0 && x.sees.theirs < k.sees.theirs)
      assert.equal(x.gentle, k.gentle)
    }
  const upside: Skill = { depth: 3, nodes: 90, blur: 0, slip: 0, poor: true }
  assert.equal(eased(upside, 6, 6), upside)
})

const plays = (b: Board, skill: Skill, n = 200) => {
  const r = rival(THREE, { skill, unit: 2, pace: [0, 0] })
  return Array.from({ length: n }, (_, i) => finish(r.mind(b, { rng: new Rng(i), ease: 0 })).decide())
}
const sharp: Skill = { depth: 9, nodes: 50_000, blur: 0, slip: 0 }
const part = (moves: number[], m: number) => moves.filter((x) => x === m).length / moves.length

test("what is not seen is only another move: its own row of two, and the child's", () => {
  // 0 and 1 are its own: 2 finishes. 3 and 4 are the child's: 5 would.
  const own = after(0, 3, 1, 4)
  assert.equal(part(plays(own, sharp), 2), 1)
  assert.equal(part(plays(own, { ...sharp, sees: { own: 1, theirs: 1 } }), 2), 1)
  const half = part(plays(own, { ...sharp, sees: { own: 0.5, theirs: 1 } }), 2)
  assert.ok(half > 0.4 && half < 0.95, String(half))
  // The child has 0 and 1: only 2 holds.
  const theirs = after(0, 4, 1)
  assert.equal(part(plays(theirs, sharp), 2), 1)
  const blind = part(plays(theirs, { ...sharp, sees: { own: 1, theirs: 0 } }), 2)
  assert.ok(blind > 0.02 && blind < 0.6, String(blind))
  assert.equal(part(plays(theirs, { ...sharp, sees: { own: 0, theirs: 1 } }), 2), 1, "one is not the other")
})
test("what is not seen is put among the rest in its order, best first", () => {
  const theirs = after(0, 4, 1)
  const { scores } = new Search(THREE, theirs, { ...best, margin: Number.POSITIVE_INFINITY }).finish()
  // The one that holds is worth the least of three here, so that a hidden one can come before it.
  const mixed = [...scores.filter((x) => x.move !== 3 && x.move !== 5), { move: 3, score: -5 }, { move: 5, score: 7 }].sort((a, b) => b.score - a.score)
  for (let i = 0; i < 20; i++) {
    const out = seenAs(THREE, theirs, mixed, { sees: { own: 1, theirs: 0 } }, new Rng(i))
    assert.equal(out.length, mixed.length)
    assert.ok(out.every((x, k) => k === 0 || (out[k - 1]?.score ?? 0) >= x.score))
  }
})
test("a gentle one never leaves the child lost while there is another move", () => {
  const own = after(0, 3, 1, 4)
  const gentle = plays(own, { ...sharp, gentle: true })
  const { scores } = new Search(THREE, own, { ...best, margin: Number.POSITIVE_INFINITY }).finish()
  const wins = scores.filter((x) => x.score > 900_000).map((x) => x.move)
  assert.ok(wins.includes(2) && wins.length < scores.length)
  assert.ok(gentle.every((m) => !wins.includes(m)))
  // Nothing else to do: it wins.
  const all = [{ move: 1, score: WIN }, { move: 2, score: WIN }]
  assert.deepEqual(seenAs(THREE, own, all, { gentle: true }, new Rng(1)), all)
  assert.equal(choose(seenAs(THREE, own, scores, {}, new Rng(1)), sharp, new Rng(1)), 2)
})
test("a child who only taps loses far less to a gentle one", () => {
  const lost = (gentle: boolean) => {
    let lost = 0
    for (let seed = 1; seed <= 40; seed++) {
    let b = THREE.start(0)
    const rng = stream(seed, "tap")
    const child = (seed % 2) as Side
    const r = rival(THREE, { skill: { ...sharp, gentle }, unit: 2, pace: [0, 0] })
    while (THREE.over(b) === null) b = THREE.play(b, b.turn === child ? rng.pick(THREE.moves(b)) : finish(r.mind(b, { rng, ease: 0 })).decide())
    if (THREE.over(b) === (child === 0 ? 1 : 0)) lost += 1
  }
    return lost
  }
  assert.ok(lost(true) * 3 < lost(false), `${lost(true)} and ${lost(false)}`)
})
