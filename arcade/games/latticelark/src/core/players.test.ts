// The curve, held: the youngest child finishes what the game first gives
// them, the oldest still meets something they cannot do alone, and a child
// who leans on the bird gets a start that needs it less.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Kind } from "./bank.ts"
import { Play } from "./play.ts"
import { toPlant } from "./planting.ts"
import { mindless, rate, SOLVERS, type Solver } from "./players.ts"
import { emptySave, recordWin, seedsFor } from "../save.ts"
import { deal } from "./scramble.ts"

const [five, eight, twelve] = SOLVERS as [Solver, Solver, Solver]
const kind = (size: Kind["size"], tier: Kind["tier"]): Kind => ({ size, pattern: "plain", tier })

test("the youngest wins the first puzzles, most of them alone, in a few minutes each", () => {
  const r = rate(five, kind(4, 1), 100)
  assert.equal(r.won, 1)
  assert.ok(r.alone > 0.75, `${r.alone}`)
  assert.ok(r.minutes < 4, `${r.minutes}`)
})

test("filling the board with one number at a time, or tapping Hint, never counts as alone and earns less than half of thinking", () => {
  for (const how of ["sweeper", "peeker", "tapper"] as const) {
    for (const k of [kind(4, 1), kind(6, 3), kind(9, 1), kind(9, 4)]) {
      let mine = 0
      let own = 0
      for (let i = 0; i < 30; i++) {
        const p = mindless(how, k, i, 700 + i)
        const at = `${how}, ${k.size}-${k.tier}, ${i}`
        assert.ok(p.won, at)
        assert.ok(p.helped > 0, `${at}: counted as alone`)
        mine += recordWin(emptySave(), k, p.helped === 0, "", p.own).seeds
        own += p.own
      }
      assert.ok(mine / 30 <= seedsFor(k, true, false) / 2, `${how}, ${k.size}-${k.tier}: ${mine / 30} seeds of ${seedsFor(k, true, false)}`)
      assert.ok(own / 30 < 0.35, `${how}, ${k.size}-${k.tier}: ${own / 30} called their own`)
    }
  }
})

test("a child with one slip among many good numbers keeps all the good ones", () => {
  const d = deal(kind(9, 1), 2, 5)
  const p = new Play(d.shape, d.givens, d.solution)
  const holes = p.val.flatMap((v, c) => (v ? [] : [c]))
  for (const c of holes.slice(0, 20)) p.put(c, p.solution[c] as number)
  const at = holes[20] as number
  p.put(at, ((p.solution[at] as number) % 9) + 1)
  const h = p.hint()
  assert.ok(h)
  p.follow(h)
  assert.equal(p.filled, 20)
  assert.equal(p.helped, 1, "but the bird did help")
  const kept = new Play(d.shape, d.givens, d.solution)
  assert.ok(kept.restore(JSON.parse(JSON.stringify(p.toData()))))
  assert.deepEqual([kept.filled, kept.helped], [20, 1])
})

test("every puzzle can be finished by every child: there is no dead end, whatever goes in wrong", () => {
  for (const child of SOLVERS) for (const k of [kind(6, 3), kind(9, 5)]) assert.equal(rate(child, k, 25).won, 1, `${child.name}, ${k.size}-${k.tier}`)
})

test("there is a step up for everyone: the eight-year-old's is Bud and Bloom, the twelve-year-old's is Briar", () => {
  assert.ok(rate(eight, kind(9, 1), 40).alone > 0.9)
  assert.ok(rate(eight, kind(9, 4), 40).alone < 0.6)
  const top = rate(twelve, kind(9, 5), 60)
  assert.ok(top.alone < 0.8, `${top.alone}: the last strength is still hard for an old hand`)
  assert.ok(rate(twelve, kind(9, 3), 40).alone > 0.9)
})

test("a gentle start needs the bird less than half as often", () => {
  for (const k of [kind(6, 2), kind(6, 3), kind(9, 3)]) {
    const plain = rate(five, k, 50).hints
    const gentle = rate(five, k, 50, (open) => Math.round(open * 0.42)).hints
    assert.ok(gentle < plain / 2, `${k.size}-${k.tier}: ${plain} and ${gentle}`)
  }
})

test("what the bird plants is right, and leaves the child a puzzle", () => {
  for (const count of [0, 1, 4, 99]) {
    const d = deal(kind(4, 1), 3, 5)
    const cells = toPlant(d, count)
    assert.equal(new Set(cells).size, cells.length)
    assert.ok(cells.every((c) => d.givens[c] === 0))
    assert.ok(cells.length <= count && d.givens.filter((v) => !v).length - cells.length >= 4)
  }
})
