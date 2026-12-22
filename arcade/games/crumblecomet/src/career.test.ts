import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults } from "../../../parts/career/index.ts"
import { visits } from "./career.ts"
import { CHILDREN, STILL } from "./core/players.ts"

test("only Play, no points, no problems: something new in each of the first ten visits, never ten without to the fiftieth, and more after it", async () => {
  for (const child of [CHILDREN.careless, CHILDREN.middling, CHILDREN.careful]) {
    const { career } = await visits(70, child)
    assert.deepEqual(careerFaults(career), [])
    assert.ok(career.sessions.slice(50).some((s) => s.new.length > 0), "something past the fiftieth")
  }
})

test("thirty visits: the careful bake more buns than the careless, and both more than a hat left still", async () => {
  const mean = async (who: Parameters<typeof visits>[1]) => {
    const { buns } = await visits(30, who, 3)
    return (buns[1] + buns[2] * 2 + buns[3] * 3) / buns.reduce((a, b) => a + b, 0)
  }
  const [still, careless, middling, careful] = [await mean(() => STILL), await mean(CHILDREN.careless), await mean(CHILDREN.middling), await mean(CHILDREN.careful)]
  assert.ok(still + 0.6 < careless && careless + 0.3 < middling && middling + 0.2 < careful, [still, careless, middling, careful].map((n) => n.toFixed(2)).join())
})
