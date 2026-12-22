// The curve, held: the youngest child finishes what the game first gives
// them, the oldest still meets something they cannot do alone, and a child
// who leans on the bird gets a start that needs it less.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Kind } from "./bank.ts"
import { toPlant } from "./planting.ts"
import { rate, SOLVERS, type Solver } from "./players.ts"
import { deal } from "./scramble.ts"

const [five, eight, twelve] = SOLVERS as [Solver, Solver, Solver]
const kind = (size: Kind["size"], tier: Kind["tier"]): Kind => ({ size, pattern: "plain", tier })

test("the youngest wins the first puzzles, most of them alone, in a few minutes each", () => {
  const r = rate(five, kind(4, 1), 100)
  assert.equal(r.won, 1)
  assert.ok(r.alone > 0.75, `${r.alone}`)
  assert.ok(r.minutes < 4, `${r.minutes}`)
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
