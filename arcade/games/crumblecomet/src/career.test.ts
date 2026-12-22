import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults } from "../../../parts/career/index.ts"
import { PICTURES } from "./core/bakes.ts"
import { visits } from "./career.ts"
import { CHILDREN, STILL } from "./core/players.ts"

test("only Play, no points, no problems: something new in each of the first ten visits, and never ten without in a hundred", async () => {
  for (const child of [CHILDREN.careless, CHILDREN.middling, CHILDREN.careful]) {
    const { career } = await visits(100, child)
    assert.deepEqual(careerFaults(career), [])
    assert.ok(career.longestDry < 10, `${career.longestDry}`)
    assert.ok(career.sessions.at(-1)?.totals["picture"] as number > PICTURES.length - 14)
  }
})

test("thirty visits: the careful bake more buns than the careless, and both more than a hat left still", async () => {
  const mean = async (who: Parameters<typeof visits>[1]) => {
    const { buns } = await visits(30, who, 3)
    return (buns[1] + buns[2] * 2 + buns[3] * 3) / Math.max(1, buns.reduce((a, b) => a + b, 0))
  }
  const [still, careless, middling, careful] = [await mean(() => STILL), await mean(CHILDREN.careless), await mean(CHILDREN.middling), await mean(CHILDREN.careful)]
  assert.ok(((await visits(30, () => STILL)).career.sessions.at(-1)?.totals["picture"] ?? 99) <= 8, "a hat nobody touches finds little")
  assert.ok(still + 0.6 < careless && careless + 0.3 < middling && middling + 0.2 < careful, [still, careless, middling, careful].map((n) => n.toFixed(2)).join())
})
