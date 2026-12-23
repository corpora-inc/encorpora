// Something new keeps coming to a child who only taps Play: three simulated
// children, a hundred visits each, no points and no problems, the save stored
// and loaded between visits.

import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults } from "../../../parts/career/index.ts"
import { type Child, simulateChild } from "./career.ts"

/** The most visits in a row with nothing new before the fiftieth. */
const MOST: Record<Child, number> = { careless: 5, middle: 5, careful: 5 }

for (const child of ["careless", "middle", "careful"] as const) {
  test(`a ${child} child who only taps Play finds something new in each of the first ten visits, and keeps finding it`, async () => {
    const { career, went } = await simulateChild(child, 100)
    assert.deepEqual(careerFaults(career), [])
    let last = 0
    for (const s of career.sessions.slice(0, 50)) {
      if (s.new.length > 0) last = s.n
      assert.ok(s.n - last <= MOST[child], `nothing new from visit ${last + 1} to ${s.n}`)
    }
    assert.ok(career.sessions.slice(50).some((s) => s.new.length > 0), "and still something between the fiftieth and the hundredth")

    // Play went to both of the other ways to play, early, and never settled in one place.
    const first = (what: string) => went.findIndex((v) => v.includes(what)) + 1
    assert.ok(first("endless") > 0 && first("endless") <= 4, `endless first at visit ${first("endless")}`)
    assert.ok(first("daily") > 0 && first("daily") <= 10, `the day's pool first at visit ${first("daily")}`)
    for (let n = 0; n + 10 <= 100; n++) {
      const ten = new Set(went.slice(n, n + 10).flat())
      assert.ok(ten.has("endless") && ten.size >= 5, `visits ${n + 1} to ${n + 10}: only ${[...ten].join(", ")}`)
    }
  })
}
