import assert from "node:assert/strict"
import { test } from "node:test"

import { CAREER_BEFORE, CAREER_GAP, careerReport, longestGap } from "../../../kit/src/career.ts"
import { ITEMS } from "../src/wardrobe.ts"
import { career } from "./career-sim.ts"

// New here is a rival, a pond with its own rule, or a look. A flower or a bend more is not.
for (const child of ["careless", "eager", "thinking"] as const) {
  test(`a ${child} child never goes ten sessions without something new before the fiftieth`, () => {
    for (const seed of [1, 2]) {
      const { news, save } = career(child, seed, CAREER_BEFORE)
      const report = careerReport({ game: "hopcrown", session: "three games", sessions: CAREER_BEFORE, news })
      const gap = longestGap(report.news, CAREER_BEFORE)
      assert.ok(gap.sessions < CAREER_GAP, `seed ${seed}: ${gap.sessions} after ${gap.after}`)
      assert.ok((report.news["1"] ?? []).length + (report.news["2"] ?? []).length > 0, "something in the first two")
      assert.ok(save.wins > 0)
    }
  })
}

test("at a hundred sessions a middling child is still finding things, and not all of them", () => {
  const { news } = career("eager", 1, 100)
  assert.ok(news.filter((n) => n.session > 50).length >= 6)
  assert.ok(news.filter((n) => n.what.endsWith("a look")).length < ITEMS.length - 3)
})
