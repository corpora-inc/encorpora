// The promise of a gentle or a kind deal: there is a way to win it. proofs.json
// holds one for every deal on the lists, and here each is played out, card by
// card, under the game's own rules.

import assert from "node:assert/strict"
import { test } from "node:test"

import pools from "./deals.json" with { type: "json" }
import { dailyDeal, dayNumber, dealNumber, poolSize, WEEK, weekday } from "./deals.ts"
import { Game } from "./game.ts"
import { simpleWins } from "./players.ts"
import proofs from "./proofs.json" with { type: "json" }
import { apply, canMove, deal, isWon, readMoves } from "./rules.ts"
import { solve } from "./solver.ts"
import { VARIANTS, variant, type VariantId } from "./variants.ts"

const lines = proofs as unknown as Record<VariantId, Record<string, string>>

for (const v of VARIANTS) {
  test(`${v.name}: every gentle and kind deal is won by its own proof`, () => {
    const seeds = [...pools[v.id].gentle, ...pools[v.id].kind]
    assert.equal(new Set(seeds).size, seeds.length, "a deal is on the lists twice")
    for (const seed of seeds) {
      const s = deal(v, seed)
      const moves = readMoves(lines[v.id][String(seed)] ?? "?")
      assert.ok(moves, `${v.id} ${seed} has no proof`)
      for (const [i, m] of moves.entries()) {
        assert.ok(canMove(s, m), `${v.id} ${seed}: move ${i} is not legal`)
        apply(s, m)
      }
      assert.ok(isWon(s), `${v.id} ${seed}: the proof does not win`)
    }
  })
}

test("the solver finds a way again from the deal itself, as it must in play", () => {
  for (const v of VARIANTS) for (const seed of [pools[v.id].gentle[0], pools[v.id].kind[0], pools[v.id].kind.at(-1)]) assert.ok(solve(deal(v, seed as number), 2500).line, `${v.id} ${seed}`)
})

test("the first gentle deals are easy enough for a child who never looks ahead", () => {
  for (const seed of pools.classic.gentle.slice(0, 5)) assert.ok(simpleWins(deal(variant("classic"), seed), 10) >= 0.8)
})

test("gentle is gentle in every patience: a simple child wins more than one deal in three", () => {
  for (const v of VARIANTS) {
    const list = pools[v.id].gentle
    const won = list.reduce((n, seed) => n + simpleWins(deal(v, seed), 10), 0) / list.length
    assert.ok(won >= 0.35, `${v.name}: ${won.toFixed(2)}`)
  }
})

test("deals come in order, none twice before all have been", () => {
  const n = poolSize("classic", "gentle")
  const seen = new Set(Array.from({ length: n }, (_, i) => dealNumber("classic", "gentle", i, 0).seed))
  assert.equal(seen.size, n)
  assert.equal(dealNumber("classic", "gentle", n, 0).seed, dealNumber("classic", "gentle", 0, 0).seed)
  assert.notEqual(dealNumber("classic", "wild", 0, 0.2).seed, dealNumber("classic", "wild", 0, 0.7).seed)
})

test("today's deal: the same for everyone, by the day of the week, winnable, and long in coming back", () => {
  assert.equal(weekday("2026-12-21"), 1)
  assert.equal(weekday("2027-01-03"), 0)
  assert.equal(dayNumber("2027-01-01") - dayNumber("2026-12-31"), 1)
  const seen = new Map<string, number>()
  for (let i = 0; i < 400; i++) {
    const day = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)
    const d = dailyDeal(day)
    assert.deepEqual(d, dailyDeal(day))
    assert.equal(d.variant, WEEK[weekday(day)])
    assert.ok(lines[d.variant][String(d.seed)], `${day} is not a proven deal`)
    const key = `${d.variant}:${d.seed}`
    const before = seen.get(key)
    assert.ok(before === undefined || i - before > 100, `${day} came back after ${i - (before ?? 0)} days`)
    seen.set(key, i)
    assert.equal(Game.from(new Game(d).toData())?.deal.day, day)
  }
})
