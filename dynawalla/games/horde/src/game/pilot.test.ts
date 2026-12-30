import assert from "node:assert/strict"
import { test } from "node:test"
import { headless, inside } from "./headless.ts"

test("the check's own child plays, falls and dives again, twice inside a minute and a half", () => {
  for (const seed of [1, 2, 3, 4]) {
    const h = headless({ seed, settings: { pilot: true } })
    const g = inside(h)
    for (let i = 0; i < 60 * 80; i++) {
      g.lastT = 0
      g.tick(1000 / 60)
    }
    const ended = h.rounds.filter((r) => typeof r === "number")
    assert.ok(ended.length >= 2, `seed ${seed}: ${ended.length} rounds ended`)
    assert.ok(ended.every((n) => (n as number) > 0))
  }
})
