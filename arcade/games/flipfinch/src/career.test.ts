import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults } from "../../../parts/career/index.ts"
import { live } from "./game/career.ts"

test("something new in each of the first ten visits, and never ten in a row without, for each kind of child who only taps Play", async () => {
  for (const [child, visits] of [["careless", 30], ["middle", 50], ["careful", 30]] as const) {
    const career = await live(child, visits)
    assert.deepEqual(careerFaults(career), [], child)
    assert.ok((career.sessions[0]?.totals["won"] ?? 0) > 0, `${child} wins on the first day`)
  }
})
