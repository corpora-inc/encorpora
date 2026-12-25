// The curve over a career, with the quiet difficulty at work: a child who is
// learning does better than a hand with no thought in it, and no kind of
// child who is trying does worse than it did before the bonk was made to pay.
// The full table: node tools/players.ts table.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, thinkingPays } from "../../../parts/children/index.ts"
import { career, curve, YOUNG } from "./players.ts"

test("thinking pays: the skilled child, and the clumsy one, win clearly more than circling or a random stick with the button mashed", () => {
  thinkingPays(curve({ careers: 4, rounds: 40, from: 5, only: ["circles and mashes", "random stick, mashes", "careless", "careful"] }), { by: 0.1, measure: "wins" })
})

test("the first rounds are kind: a clumsy child wins half of them", () => {
  firstIsKind(curve({ careers: 8, rounds: 4, from: 1, only: ["careless"] }), { least: 0.5, measure: "wins" })
})

/**
 * Rounds 5 to 40 of twelve careers, won by the same hands on the same seeds
 * with the rules as they were before (5fbcc3fc8). A rule that helps one kind of
 * child must not be paid for by another: one that made misses cost, and kept
 * the help for those who land a bonk, took the first of these from 132 wins to
 * 40, and nothing here saw it. `run`: the most losses in a row there may be; it
 * was 9 and 26. A round is not the same to the bit on every machine, so the
 * wins may fall short by one standard error.
 */
const BEFORE: Readonly<Record<string, { readonly won: number; readonly run: number }>> = {
  "young, only gathers": { won: 132, run: 12 },
  "young, misses most": { won: 90, run: 20 },
}
const CHANCE = 10

for (const child of YOUNG) {
  const before = BEFORE[child.name]
  if (!before) continue
  test(`${child.name}: wins as often as before, and does not lose on and on`, () => {
    let won = 0
    let longest = 0
    for (let c = 0; c < 12; c++) {
      let run = 0
      for (const r of career(child, 40, 201 + c * 13)) {
        run = r.won ? 0 : run + 1
        longest = Math.max(longest, run)
        if (r.round >= 5 && r.won) won += 1
      }
    }
    assert.ok(won >= before.won - CHANCE, `${won} of 432 won, ${before.won} before`)
    assert.ok(longest <= before.run, `${longest} lost in a row`)
  })
}
