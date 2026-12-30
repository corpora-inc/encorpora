// What a child finds new, and when: Play tapped, no points, no problems, every
// run driven and every save stored and loaded (tools/career.ts).

import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults } from "../../../parts/career/index.ts"
import { besidesPaint, career } from "../tools/career.ts"
import { PAINTS } from "./game/theme.ts"
import { LEVELS } from "./levels.ts"

const SESSIONS = 50

for (const child of ["careless", "learner", "careful"] as const) {
  test(`${child}: something new in each of the first ten sessions, and never ten without, nor ten with only paint`, async () => {
    const seen = await career(child, SESSIONS)
    assert.deepEqual(careerFaults(seen), [])
    let only = 0
    besidesPaint(seen).forEach((news, i) => {
      only = news.length > 0 ? 0 : only + 1
      assert.ok(only < 10, `ten sessions with nothing but paint, to session ${i + 1}`)
    })
    const last = seen.sessions.at(-1)?.totals ?? {}
    assert.equal(last["level"], LEVELS.length, "every level is seen")
    // Pressing anything gets everywhere, with little more than a star a level; flipping wins far more.
    if (child === "careless") assert.ok((last["star"] ?? 0) <= 34, `${last["star"]} stars`)
    if (child === "careful") assert.ok((last["star"] ?? 0) >= 48, `${last["star"]} stars`)
  })
}

test("the wild canyons' paints come one at a time, further and further apart", () => {
  const wilds = PAINTS.flatMap((p) => (p.wilds === undefined ? [] : [p.wilds]))
  assert.ok(wilds.length >= 12)
  for (let i = 1; i < wilds.length; i++) assert.ok((wilds[i] as number) > (wilds[i - 1] as number) && (wilds[i] as number) - (wilds[i - 1] as number) <= 45)
})
