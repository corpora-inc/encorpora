// Something new keeps coming: three simulated children, a hundred visits each,
// no points and no problems.

import assert from "node:assert/strict"
import { test } from "node:test"

import { careerReport } from "../../../kit/src/career.ts"
import { type Child, simulateCareer } from "./career.ts"

/** The most visits in a row with nothing new before the fiftieth. */
const MOST: Record<Child, number> = { careless: 5, middle: 5, careful: 5 }

for (const child of ["careless", "middle", "careful"] as const) {
  test(`a ${child} child finds something new in each of the first ten visits, and keeps finding it`, async () => {
    const { news, marks } = careerReport({ game: "tidebloom", session: "a visit", sessions: 100, news: await simulateCareer(child, 100) })
    for (let visit = 1; visit <= 10; visit++) assert.ok((news[String(visit)]?.length ?? 0) > 0, `visit ${visit}`)
    let last = 0
    for (let visit = 1; visit <= 50; visit++) {
      if (news[String(visit)]) last = visit
      assert.ok(visit - last <= MOST[child], `nothing new from visit ${last + 1} to ${visit}`)
    }
    assert.ok((marks.at(-1)?.total ?? 0) > (marks.at(-2)?.total ?? 0), "and still something between the fiftieth and the hundredth")
  })
}
