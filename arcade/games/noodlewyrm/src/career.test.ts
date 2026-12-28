import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults } from "../../../parts/career/index.ts"
import { career } from "./career.ts"

test("something new in each of the first ten visits and never ten without, for a child who only taps Play", async () => {
  for (const who of ["careless", "middling", "careful"] as const) {
    const c = await career(who, 100)
    assert.deepEqual(careerFaults(c), [], who)
    // Not only looks: from the thirtieth visit to the fiftieth a bowl of another shape, and guests in twos.
    const late = c.sessions.slice(29, 50).flatMap((s) => s.new.map((n) => JSON.stringify(n)))
    assert.ok(late.filter((n) => !n.includes("look")).length >= 2, `${who}: ${late}`)
    assert.ok(c.sessions.slice(50).some((s) => s.new.length > 0), `${who}: something is left after the fiftieth`)
  }
})
