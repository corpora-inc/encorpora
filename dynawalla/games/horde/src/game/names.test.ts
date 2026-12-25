// The words themselves are read by arcade/games/deepswarm/src/words.test.ts.
import assert from "node:assert/strict"
import { test } from "node:test"
import { readDeep, recordDive } from "./deep.ts"

test("a child who met the creature that changed its name still has it", () => {
  const met = readDeep({ v: 1, cleared: [3, 2, 1, 0, 0, 0, 0], lit: { prick: 24, leech: 90 } })
  assert.deepEqual(met.lit, { prick: 24, leech: 90 })
  const again = recordDive(met, { water: 3, depth: 1, seconds: 90, cleared: false, wish: false, lit: { prick: 3 } })
  assert.equal(again.deep.lit["prick"], 27)
  assert.ok(!again.news.some((n) => n.kind === "creature"), "met before")
})
