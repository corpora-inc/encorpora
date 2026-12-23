import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults } from "../../../parts/career/index.ts"
import { visits } from "./sim.ts"

test("something new at each of the first ten visits and never long without, for every child", async () => {
  for (const who of ["careless", "middling", "careful"] as const) {
    const { career, record } = await visits(who, 60)
    assert.deepEqual(careerFaults(career), [], who)
    assert.ok(career.longestDry <= 6, `${who}: ${career.longestDry} visits with nothing new`)
    assert.ok((record[0]?.won ?? 0) > 0, `${who} finishes a level at the first visit`)
    // Nobody is stuck: never three visits running with nothing finished.
    assert.ok(record.every((_, i) => i < 2 || record.slice(i - 2, i + 1).some((r) => r.won > 0)), who)
  }
})
test("something that changes how it is played comes at least every ten visits, to the hundredth", async () => {
  const { career } = await visits("middling", 100)
  let since = 0
  for (const s of career.sessions) {
    since = s.new.some((x) => x.startsWith("changes play")) ? 0 : since + 1
    assert.ok(since <= 10, `ten visits and more with nothing that changes play, to visit ${s.n}`)
  }
  assert.ok(career.longestDry <= 8, `${career.longestDry} visits with nothing new at all`)
})
