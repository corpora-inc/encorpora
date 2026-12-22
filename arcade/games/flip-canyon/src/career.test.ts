// What a child finds new, and when, with no points and no problems; and that
// flipping is worth more than holding one button.

import assert from "node:assert/strict"
import { test } from "node:test"

import { career } from "../tools/career.ts"
import { PAINTS } from "./game/theme.ts"
import { LEVELS } from "./levels.ts"

test("something new keeps coming for a hundred sessions, for a child who flips and one who never does", () => {
  for (const child of ["holds", "learner", "careful"] as const) {
    const { report } = career(child)
    for (let s = 1; s <= 8; s++) assert.ok((report.news[String(s)]?.length ?? 0) > 0, `${child}: nothing new in session ${s}`)
    assert.ok(report.longestGap.sessions < 10, `${child}: ${report.longestGap.sessions} sessions with nothing new after ${report.longestGap.after}`)
  }
})

test("holding one button does not win everything; flipping does", () => {
  const holds = career("holds")
  const careful = career("careful")
  assert.equal(Object.keys(holds.at.get(100) ?? {}).length, 3)
  assert.equal(holds.at.get(100)?.levels, LEVELS.length, "the gentlest child still sees every level")
  assert.ok(holds.stars <= 30, `holding gas: ${holds.stars} stars`)
  assert.ok(careful.stars >= 48, `flipping: ${careful.stars} stars`)
})

test("the wild canyons' paints come one at a time, further and further apart", () => {
  const wilds = PAINTS.flatMap((p) => (p.wilds === undefined ? [] : [p.wilds]))
  assert.ok(wilds.length >= 12)
  for (let i = 1; i < wilds.length; i++) assert.ok((wilds[i] as number) > (wilds[i - 1] as number) && (wilds[i] as number) - (wilds[i - 1] as number) <= 30)
})
