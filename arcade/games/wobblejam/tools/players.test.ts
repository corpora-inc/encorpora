// A short career for each simulated child, through the real model, career
// and rivals: no round is lost in its first 20 seconds to a bot, the lesson
// is won, and even the clumsy child wins again soon after it.
// (The full 30-round table: node tools/players.ts.)

import assert from "node:assert/strict"
import { test } from "node:test"

import { career, PROFILES } from "./players.ts"

const ROUNDS = 6

for (const profile of Object.values(PROFILES)) {
  test(`${profile.name}: ${ROUNDS} rounds, no bot hit in a round's first 20 seconds`, () => {
    for (const seed of [101, 114]) {
      const rounds = career(profile, ROUNDS, seed)
      assert.equal(rounds.length, ROUNDS)
      assert.equal(rounds[0]?.mode, "first")
      assert.equal(rounds.reduce((n, r) => n + r.early, 0), 0)
    }
  })
}

test("the clumsy child wins a real round within the first few", () => {
  let won = 0
  for (const seed of [101, 114, 127]) if (career(PROFILES.clumsy, ROUNDS, seed).some((r) => r.round > 1 && r.won)) won += 1
  assert.ok(won >= 2, `${won} of 3 careers`)
})
