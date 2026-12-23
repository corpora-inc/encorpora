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

test("a new way to play comes every ten visits or so until there are four, and a careful child's strangers go deeper", async () => {
  const { career, deep } = await visits(60, CHILDREN.careful)
  const came = career.sessions.flatMap((s, i) => ((s.totals["way to play"] ?? 0) > (career.sessions[i - 1]?.totals["way to play"] ?? 1) ? [s.n] : []))
  assert.equal(came.length, 3, came.join())
  assert.ok((came[0] as number) <= 11 && (came[1] as number) - (came[0] as number) <= 12 && (came[2] as number) - (came[1] as number) <= 12, came.join())
  assert.equal(deep, 3)
  // Swiping goes no deeper, however long.
  assert.equal((await visits(60, CHILDREN.swiper)).deep, 0)
})

test("a gentler pond comes to a child who tried and had a hard time, and not for swiping", async () => {
  const share = async (child: (typeof CHILDREN)[keyof typeof CHILDREN]) => ((await visits(80, child, 1)).gentle + (await visits(80, child, 2)).gentle) / 2
  const [swiper, careless, careful] = [await share(CHILDREN.swiper), await share(CHILDREN.careless), await share(CHILDREN.careful)]
  assert.ok(swiper < 0.1, `swiping: ${swiper.toFixed(2)}`)
  assert.ok(careless > swiper, `${careless.toFixed(2)} and ${swiper.toFixed(2)}`)
  assert.ok(careful < 0.02, `${careful.toFixed(2)}`)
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
