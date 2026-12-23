import assert from "node:assert/strict"
import { test } from "node:test"

import { roundness, TUBS } from "./art.ts"

test("every corner of every buggy is rounded within its own edges: no tail shoots out of a sharp nose", () => {
  for (const [name, tub] of Object.entries(TUBS)) {
    const n = tub.length
    tub.forEach((at, i) => {
      const before = tub[(i + n - 1) % n] as (typeof tub)[number]
      const after = tub[(i + 1) % n] as (typeof tub)[number]
      const radius = roundness(before, at, after, 0.16)
      assert.ok(radius > 0.01 && radius <= 0.16, `${name}, corner ${i}: ${radius}`)
      // How far along each edge the curve begins.
      const [a, b] = [before, after].map((p) => Math.atan2(p[1] - at[1], p[0] - at[0])) as [number, number]
      const angle = Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
      const reach = radius / Math.tan(angle / 2)
      for (const p of [before, after]) assert.ok(reach <= Math.hypot(p[0] - at[0], p[1] - at[1]) / 2, `${name}, corner ${i}`)
    })
  }
})
