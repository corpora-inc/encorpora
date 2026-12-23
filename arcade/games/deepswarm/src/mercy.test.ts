// The curve, in the real game: a careless child who has just had short dives
// can clear a water that was too much for them.
import assert from "node:assert/strict"
import { test } from "node:test"

import { dive } from "../../../../dynawalla/games/horde/src/game/simulate.ts"
import { WATERS } from "../../../../dynawalla/games/horde/src/game/waters.ts"

test("after short dives, a careless child clears the ship's first depth", () => {
  const go = (short: number) => [1, 2, 3].map((seed) => dive({ child: "careless", seed, water: 2, cap: 170, start: "pulse", slain: 7000, deep: { short: WATERS.map(() => short), cleared: [4, 4, 0, 4, 4, 4] } }))
  const before = go(0)
  const after = go(4)
  assert.ok(after.filter((d) => d.cleared).length >= 2, "gentler, and still too much")
  const mean = (a: readonly { seconds: number }[]) => a.reduce((n, d) => n + d.seconds, 0) / a.length
  assert.ok(mean(after) > 1.5 * mean(before))
})
