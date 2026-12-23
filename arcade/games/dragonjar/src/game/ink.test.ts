// The danger line and the aim can be seen in every jar: against its sky, dark
// or pale, some part of the line stands out by 3 to 1, and its two parts stand
// out from each other.

import assert from "node:assert/strict"
import { test } from "node:test"

import { JAR_IDS } from "../sim/jars.ts"
import { SKY } from "./art.ts"
import { AIM, AIM_TWIN, contrast, EDGE, line, over, pointsSize, type Rgb } from "./ink.ts"

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb

test("the danger line and the aim stand out 3 to 1 on every jar's sky", () => {
  for (const jar of JAR_IDS) {
    assert.ok(SKY[jar].length >= 3, jar)
    for (const hex of SKY[jar]) {
      const sky = rgb(hex)
      const edge = over(EDGE, sky)
      for (const [name, ink] of [["line, jar empty", line(0)], ["line, jar full", line(1)], ["aim", AIM], ["aim on its twin", AIM_TWIN]] as const) {
        const light = over(ink, edge)
        const against = Math.max(contrast(edge, sky), contrast(light, sky))
        assert.ok(against >= 3, `${jar} ${hex}, ${name}: ${against.toFixed(2)} against the sky`)
        assert.ok(contrast(light, edge) >= 3, `${jar} ${hex}, ${name}: ${contrast(light, edge).toFixed(2)} between its two parts`)
      }
    }
  }
})

test("points that luck set off are written as large as they were, and aimed ones larger", () => {
  assert.ok(pointsSize(false, 1) >= 0.6, `luck: ${pointsSize(false, 1)}`)
  for (const mult of [1, 2, 4, 8]) assert.ok(pointsSize(true, mult) > pointsSize(false, 1), `aimed, ×${mult}: ${pointsSize(true, mult)}`)
})
