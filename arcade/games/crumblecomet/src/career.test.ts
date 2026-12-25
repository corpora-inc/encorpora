import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults } from "../../../parts/career/index.ts"
import { PICTURES } from "./core/bakes.ts"
import { visits } from "./career.ts"
import { CHILDREN, STILL, Sweeper } from "./core/players.ts"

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
    // Several lives of each: in one, a tenth of a bun is luck.
    let [walls, all] = [0, 0]
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { buns } = await visits(30, who, seed)
      all += buns[1] + buns[2] * 2 + buns[3] * 3
      walls += buns.reduce((a, b) => a + b, 0)
    }
    return all / Math.max(1, walls)
  }
  const [still, careless, middling, careful] = [await mean(() => STILL), await mean(CHILDREN.careless), await mean(CHILDREN.middling), await mean(CHILDREN.careful)]
  assert.ok(((await visits(30, () => STILL)).career.sessions.at(-1)?.totals["picture"] ?? 99) <= 8, "a hat nobody touches finds little")
  // Help is for a child who looks: a hat swept to and fro does not live off it.
  const swept = await mean(() => new Sweeper())
  assert.ok(swept + 0.5 < careless, `${swept} against ${careless}`)
  assert.ok(still + 0.6 < careless && careless + 0.3 < middling && middling + 0.2 < careful, [still, careless, middling, careful].map((n) => n.toFixed(2)).join())
})
