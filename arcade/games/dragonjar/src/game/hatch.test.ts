// A long player sees dozens of hatchings: there are eight ways for a dragon to
// fly, and no two look alike a third of a second into it. All of them stay in
// sight until they leave.

import assert from "node:assert/strict"
import { test } from "node:test"

import { jarById } from "../sim/jars.ts"
import { dragonOf } from "./creatures.ts"
import { Hatch, WAYS } from "./hatch.ts"

const jar = jarById("pantry")
const flight = (way: number) => {
  const hatch = new Hatch(4, 9, jar, dragonOf("pantry"), false, true, null, way)
  return [1.05, 1.3, 1.55, 1.9, 2.1].map((u) => {
    hatch.t = hatch.burstAt + u
    return hatch.pose()
  })
}

test("eight ways to fly, no two alike", () => {
  assert.equal(WAYS, 8)
  const all = Array.from({ length: WAYS }, (_, way) => flight(way))
  for (let a = 0; a < WAYS; a++) {
    for (let b = a + 1; b < WAYS; b++) {
      const apart = Math.max(...(all[a] ?? []).map((p, i) => Math.hypot(p.x - (all[b]?.[i]?.x ?? 0), p.y - (all[b]?.[i]?.y ?? 0)) + Math.abs(p.face - (all[b]?.[i]?.face ?? 0))))
      assert.ok(apart > 1.2, `ways ${a} and ${b}: ${apart.toFixed(2)}`)
    }
  }
})

test("whichever way, the dragon stays over its jar while it loops, and leaves by the top", () => {
  for (let way = 0; way < WAYS; way++) {
    const poses = flight(way)
    for (const p of poses.slice(0, 3)) assert.ok(p.x > 1 && p.x < jar.width - 1 && p.y > 0 && p.y < jar.depth - 1, `way ${way} at ${p.x}, ${p.y}`)
    assert.ok((poses.at(-1)?.y ?? 9) < (poses[2]?.y ?? 0), `way ${way} goes up`)
    for (const p of poses) assert.ok(Number.isFinite(p.face) && p.face !== 0)
  }
})
