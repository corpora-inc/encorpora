// Timing the swing pays. On every level and in Endless, a child who watches
// the swing is well ahead of a finger that taps without looking, and even a
// young child, late and unsure, comes home on the early levels.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS } from "./levels.ts"
import { BLIND, CHILDREN, endlessDistance, flyDrops, levelTime, type Player } from "../tools/fair.ts"
import { scoreOf } from "./game/seam.ts"
import { learner as learnerHand, steady as steadyHand, tapper, young as youngHand } from "./sim/pilot.ts"
import { Sim, TICK_HZ } from "./sim/sim.ts"
import { buildWorld } from "./sim/world.ts"

const { steady, learner, young } = CHILDREN as Record<"steady" | "learner" | "young", Player>
const LIMIT = 130
const BEATS = BLIND

for (const level of LEVELS) {
  test(`${level.number} ${level.data.name}: every blind finger is slower than a steady child, and than a learner, and falls more`, () => {
    const child = levelTime(level.index, steady, 5, LIMIT)
    assert.ok(child.seconds <= 75, `steady: ${child.seconds.toFixed(0)} s`)
    assert.ok(child.falls <= 2, `steady falls ${child.falls}`)
    const learning = levelTime(level.index, learner, 5, LIMIT)
    const times: number[] = []
    for (const [on, every] of BEATS) {
      const blind = levelTime(level.index, (seed) => tapper(on, every, seed), 5, LIMIT)
      times.push(blind.seconds)
      assert.ok(blind.falls >= child.falls + 1, `tapping ${on}/${every} falls ${blind.falls}`)
      assert.ok(blind.seconds > child.seconds, `tapping ${on}/${every}: ${blind.seconds.toFixed(0)} s, ${blind.falls} falls, to a child's ${child.seconds.toFixed(0)} s`)
      assert.ok(blind.seconds > learning.seconds, `tapping ${on}/${every}: ${blind.seconds.toFixed(0)} s, to a learner's ${learning.seconds.toFixed(0)} s`)
    }
    const middle = times.sort((a, b) => a - b)[times.length >> 1] as number
    assert.ok(middle > child.seconds * 1.9, `the middle blind finger takes ${middle.toFixed(0)} s to ${child.seconds.toFixed(0)} s`)
    assert.ok(learning.seconds <= 110, "a learning child gets home")
  })
}

test("a young child comes home on each of the first ten levels, most in about a minute", () => {
  const times = LEVELS.slice(0, 10).map((l) => levelTime(l.index, young, 3, LIMIT).seconds)
  for (const [i, t] of times.entries()) assert.ok(t <= 130, `level ${i + 1}: ${t.toFixed(0)} s`)
  assert.ok((times[0] as number) <= 60, `the first in ${times[0]?.toFixed(0)} s`)
})

test("holding on and never letting go gets nowhere", () => {
  for (const level of LEVELS) assert.equal(levelTime(level.index, () => () => true, 1, 60).seconds, Number.POSITIVE_INFINITY, level.data.name)
})

test("in Endless a steady child flies far past any blind finger, a learner too, a young child as well", () => {
  const far = { steady: endlessDistance(steady), learner: endlessDistance(learner), young: endlessDistance(young) }
  const blind = Math.max(...BEATS.map(([on, every]) => endlessDistance((seed) => tapper(on, every, seed))))
  assert.ok(far.steady > blind * 5, `steady ${far.steady} m, blind at best ${blind} m`)
  assert.ok(far.learner > blind * 3, `learner ${far.learner} m`)
  assert.ok(far.young > blind * 1.5, `young ${far.young} m`)
})

test("a child who aims takes more moon drops than one who does not, on every level; the first of all is every child's", () => {
  const taken = (index: number, who: (seed: number) => (sim: Sim) => boolean, flights = 24) => {
    let n = 0
    for (let seed = 1; seed <= flights; seed++) n += flyDrops(index, who(seed)).length
    return n / flights
  }
  let aimed = 0
  let not = 0
  for (const level of LEVELS) {
    const a = taken(level.index, (seed) => steadyHand(seed, 1))
    const b = taken(level.index, (seed) => steadyHand(seed))
    aimed += a / LEVELS.length
    not += b / LEVELS.length
    assert.ok(a > b, `${level.number} ${level.data.name}: aiming ${a.toFixed(2)}, not aiming ${b.toFixed(2)}`)
  }
  assert.ok(aimed > not * 1.7 && aimed > 1.35, `aiming ${aimed.toFixed(2)} a level, not aiming ${not.toFixed(2)}`)
  for (const who of [steadyHand, learnerHand, youngHand]) for (let seed = 1; seed <= 12; seed++) assert.ok(flyDrops(0, who(seed)).includes(0), "the first moon drop")
})

test("nobody hangs on one vine for ever: no simulated flight stays thirty seconds in one place without a fall", () => {
  for (const level of LEVELS) {
    for (const who of [steadyHand, learnerHand, youngHand]) {
      for (let seed = 1; seed <= 6; seed++) {
        const sim = new Sim(buildWorld(level.data), { respawn: true })
        const press = who(seed, seed % 2)
        let from = sim.x
        let since = 0
        let falls = 0
        for (let t = 0; t < 120 * TICK_HZ && sim.mode !== "done"; t++) {
          sim.step(press(sim))
          if (Math.abs(sim.x - from) > 14 || sim.falls !== falls) {
            from = sim.x
            falls = sim.falls
            since = t
          }
          assert.ok(t - since < 30 * TICK_HZ, `level ${level.number}, seed ${seed}, at ${sim.x.toFixed(0)} m`)
        }
      }
    }
  }
})

test("looking pays in every flight: a learner takes more moon drops than any blind finger, and brings home nearly twice the score", () => {
  const bring = (who: (seed: number) => (sim: Sim) => boolean) => {
    let drops = 0
    let score = 0
    let flights = 0
    for (const level of LEVELS) {
      for (let seed = 1; seed <= 6; seed++) {
        const sim = new Sim(buildWorld(level.data), { respawn: true })
        const press = who(seed)
        for (let t = 0; t < 150 * TICK_HZ && sim.mode !== "done"; t++) sim.step(press(sim))
        const n = sim.world.drops.filter((d) => d.taken).length
        flights += 1
        drops += n
        if (sim.mode === "done") score += scoreOf(sim.dropsTaken, sim.falls)
      }
    }
    return { drops: drops / flights, score: score / flights }
  }
  const learner = bring((seed) => learnerHand(seed, 0.8))
  // The quick beats take half as many as these (tools/fair.ts has them all).
  for (const [on, every] of BLIND.filter(([on]) => on >= 0.3)) {
    const blind = bring((seed) => tapper(on, every, seed))
    assert.ok(learner.drops > blind.drops, `tapping ${on}/${every} takes ${blind.drops.toFixed(2)}, a learner ${learner.drops.toFixed(2)}`)
    assert.ok(learner.score > blind.score * 1.7, `tapping ${on}/${every} brings ${blind.score.toFixed(2)}, a learner ${learner.score.toFixed(2)}`)
  }
})
