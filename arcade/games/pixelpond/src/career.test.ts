import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults } from "../../../parts/career/index.ts"
import { visits } from "./career.ts"
import { CHILDREN } from "./core/players.ts"

test("only Play, no points, no problems: something new in each of the first ten visits, and never ten without to the hundredth", async () => {
  for (const child of [CHILDREN.careless, CHILDREN.middling, CHILDREN.careful]) {
    const { career } = await visits(100, child)
    assert.deepEqual(careerFaults(career), [])
    assert.ok(career.longestDry < 10, `${career.longestDry} visits with nothing new`)
  }
})

test("thirty visits: the careful keep more fireflies than the careless, and both more than a thumb on the glass", async () => {
  const mean = async (child: (typeof CHILDREN)[keyof typeof CHILDREN]) => {
    const { glows } = await visits(30, child, 3)
    return (glows[0] + glows[1] * 2 + glows[2] * 3) / (glows[0] + glows[1] + glows[2])
  }
  const [mindless, careless, middling, careful] = [await mean(CHILDREN.mindless), await mean(CHILDREN.careless), await mean(CHILDREN.middling), await mean(CHILDREN.careful)]
  const swiper = await mean(CHILDREN.swiper)
  assert.ok(swiper + 0.5 < careless, `swiping: ${swiper.toFixed(2)}`)
  assert.ok(mindless + 0.4 < careless && careless < middling && middling <= careful, [mindless, careless, middling, careful].join())
})
