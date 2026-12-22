// The proofs. Every puzzle that ships has exactly one solution, by two
// searchers that share no code, and its grade is exact: the techniques of its
// tier solve it, those one tier easier do not. Dealing keeps both true.

import assert from "node:assert/strict"
import { test } from "node:test"

import { entries, type Kind, KINDS, kindKey, pack, readEntry, unpack } from "./bank.ts"
import { countByCover } from "./cover.ts"
import { dailyKinds, dailyPuzzle, type DailySlot } from "./daily.ts"
import { connected, makePuzzle } from "./maker.ts"
import { deal } from "./scramble.ts"
import { search } from "./solve.ts"
import { makeShape, type Shape } from "./shape.ts"
import { apply, candidates, firstStep, grade, type Grid, nextStep, TIER, type Tier } from "./teach.ts"

function prove(shape: Shape, givens: readonly number[], tier: Tier, name: string): void {
  assert.equal(search(shape, givens, 2).count, 1, `${name}: one solution`)
  assert.equal(countByCover(shape, givens, 2), 1, `${name}: one solution, by the second searcher`)
  const at = grade(shape, givens, tier)
  assert.ok(at.solved, `${name}: its own techniques solve it`)
  assert.equal(at.tier, tier, `${name}: it needs its hardest technique`)
  if (tier > 1) assert.ok(!grade(shape, givens, (tier - 1) as Tier).solved, `${name}: easier techniques do not solve it`)
}

const total = KINDS.reduce((n, k) => n + entries(k).length, 0)

test(`all ${total} puzzles that ship have one solution and the grade they claim`, () => {
  assert.ok(total >= 1000, "the bank is made")
  for (const kind of KINDS) {
    const list = entries(kind)
    assert.equal(new Set(list).size, list.length, `${kindKey(kind)}: none twice`)
    for (const [i, entry] of list.entries()) {
      const base = readEntry(kind, entry)
      assert.equal(base.givens.length, kind.size ** 2)
      prove(makeShape(kind.size, kind.pattern, base.regions), base.givens, kind.tier, `${kindKey(kind)} #${i}`)
    }
  }
})

test("a dealt puzzle keeps its one solution and its grade: 40 of every kind", () => {
  for (const kind of KINDS) {
    for (let turn = 0; turn < 40; turn++) {
      const p = deal(kind, turn, 977 + turn * 31)
      prove(p.shape, p.givens, kind.tier, `${kindKey(kind)} turn ${turn}`)
      assert.deepEqual(search(p.shape, p.givens, 1).first, p.solution)
      if (kind.pattern === "patch") assert.ok(connected(kind.size, p.shape.box))
    }
  }
})

test("a deal is the same for the same seed, differs for another, and walks the whole bank before any comes back", () => {
  const kind: Kind = { size: 9, pattern: "plain", tier: 3 }
  assert.deepEqual(deal(kind, 4, 11), deal(kind, 4, 11))
  assert.notDeepEqual(deal(kind, 4, 11).givens, deal(kind, 4, 12).givens)
  const n = entries(kind).length
  const seen = new Set(Array.from({ length: n * 2 }, (_, t) => deal(kind, t, 5).givens.join("")))
  assert.equal(seen.size, n * 2, "even the second time round, a puzzle comes back in other numbers and places")
})

test("today's three can be made on every day for three years", () => {
  const start = Date.UTC(2026, 11, 1)
  for (let i = 0; i < 1100; i++) {
    const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10)
    const kinds = dailyKinds(date)
    assert.equal(kinds.length, 3)
    if (i % 12 === 0) for (const slot of [0, 1, 2] as DailySlot[]) {
      const p = dailyPuzzle(date, slot)
      prove(p.shape, p.givens, p.kind.tier, `${date} ${slot}`)
    }
  }
})

test("dealing fits in a frame, on a device far slower than this one", () => {
  // The best of twelve, so a busy machine does not fail it: 3.4 ms at worst where it was written.
  let worst = 0
  for (const kind of KINDS) {
    for (let t = 0; t < 12; t++) {
      let best = Number.POSITIVE_INFINITY
      for (let i = 0; i < 12; i++) {
        const from = performance.now()
        deal(kind, t, 3)
        best = Math.min(best, performance.now() - from)
      }
      worst = Math.max(worst, best)
    }
  }
  assert.ok(worst < 16, `${worst.toFixed(1)} ms`)
})

test("the maker makes what it is asked for", () => {
  for (const tier of [1, 2, 3] as const) {
    const shape = makeShape(tier === 3 ? 9 : 6, "plain")
    let made = 0
    for (let seed = 1; seed < 400 && made < 4; seed++) {
      const grid = makePuzzle(shape, tier, seed)
      if (!grid) continue
      made++
      prove(shape, grid, tier, `made ${tier} ${seed}`)
    }
    assert.equal(made, 4)
  }
})

test("packing a board and unpacking it changes nothing", () => {
  const grid = [0, 0, 5, 1, 0, 0, 0, 9, ...new Array(40).fill(0), 3]
  assert.deepEqual(unpack(pack(grid)), grid)
  assert.equal(pack([5, 0, 0, 7]), "5b7")
})

test("no step ever rules out or puts in a wrong number, and a hint's step can always be taken", () => {
  const seen = new Set<string>()
  for (const kind of KINDS) {
    for (let t = 0; t < 12; t++) {
      const p = deal(kind, t, 40 + t)
      const g: Grid = { val: [...p.givens], cand: candidates(p.shape, p.givens) }
      const removed = p.givens.map(() => 0)
      while (g.val.includes(0)) {
        const s = t % 2 ? firstStep(p.shape, g) : nextStep(p.shape, g.val, removed)
        assert.ok(s, `${kindKey(kind)} ${t}: a step`)
        seen.add(s.tech)
        if (s.put) assert.equal(s.put.digit, p.solution[s.put.cell], s.tech)
        for (const o of s.out) {
          assert.equal(o.bits & (1 << ((p.solution[o.cell] as number) - 1)), 0, `${s.tech} keeps the right number`)
          removed[o.cell] = (removed[o.cell] as number) | o.bits
        }
        apply(p.shape, g, s)
      }
      assert.deepEqual(g.val, p.solution)
    }
  }
  for (const tech of Object.keys(TIER)) assert.ok(seen.has(tech) || tech === "swordfish" || tech === "hiddenTriple", `${tech} was met`)
})
