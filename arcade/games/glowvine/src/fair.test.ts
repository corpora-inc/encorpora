// Timing the swing pays. On every level and in Endless, a child who watches
// the swing is well ahead of a finger that taps without looking, and even a
// young child, late and unsure, comes home on the early levels.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS } from "./levels.ts"
import { BLIND, CHILDREN, endlessDistance, levelTime, type Player } from "../tools/fair.ts"
import { tapper } from "./sim/pilot.ts"

const { steady, learner, young } = CHILDREN as Record<"steady" | "learner" | "young", Player>
const LIMIT = 240

for (const level of LEVELS) {
  test(`${level.number} ${level.data.name}: a steady child beats every blind finger; a learner gets home`, () => {
    const child = levelTime(level.index, steady, 7, LIMIT)
    assert.ok(child.seconds <= 75, `steady: ${child.seconds.toFixed(0)} s`)
    assert.ok(child.falls <= 2, `steady falls ${child.falls}`)
    const times: number[] = []
    for (const [on, every] of BLIND) {
      const blind = levelTime(level.index, (seed) => tapper(on, every, seed), 7, LIMIT)
      times.push(blind.seconds)
      assert.ok(blind.seconds > child.seconds * 1.1, `tapping ${on}/${every}: ${blind.seconds.toFixed(0)} s to a child's ${child.seconds.toFixed(0)} s`)
      assert.ok(blind.falls >= child.falls + 2, `tapping ${on}/${every} falls ${blind.falls}`)
    }
    const middle = times.sort((a, b) => a - b)[times.length >> 1] as number
    assert.ok(middle > child.seconds * 1.9, `the middle blind finger takes ${middle.toFixed(0)} s to ${child.seconds.toFixed(0)} s`)
    assert.ok(levelTime(level.index, learner, 7, LIMIT).seconds <= 110, "a learning child gets home")
  })
}

test("a young child comes home on each of the first ten levels, most in about a minute", () => {
  const times = LEVELS.slice(0, 10).map((l) => levelTime(l.index, young, 7, LIMIT).seconds)
  for (const [i, t] of times.entries()) assert.ok(t <= 130, `level ${i + 1}: ${t.toFixed(0)} s`)
  assert.ok((times[0] as number) <= 60, `the first in ${times[0]?.toFixed(0)} s`)
})

test("in Endless a steady child flies far past any blind finger, a learner too, a young child as well", () => {
  const far = { steady: endlessDistance(steady), learner: endlessDistance(learner), young: endlessDistance(young) }
  const blind = Math.max(...BLIND.map(([on, every]) => endlessDistance((seed) => tapper(on, every, seed))))
  assert.ok(far.steady > blind * 5, `steady ${far.steady} m, blind at best ${blind} m`)
  assert.ok(far.learner > blind * 3, `learner ${far.learner} m`)
  assert.ok(far.young > blind * 1.5, `young ${far.young} m`)
})
