// Timing the swing pays. On every level and in Endless, a child who watches
// the swing is well ahead of a finger that taps without looking, and even a
// young child, late and unsure, comes home on the early levels.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS } from "./levels.ts"
import { BLIND, CHILDREN, endlessDistance, flyDrops, levelTime, type Player } from "../tools/fair.ts"
import { scoreOf } from "./game/seam.ts"
import { learner as learnerHand, steady as steadyHand, tapper, young as youngHand } from "./sim/pilot.ts"
import { learner as plainLearner, SHORT_HANDS, young as plainYoung } from "../tools/plain.ts"
import { bitCount } from "./save.ts"
import { CALLS_UNTIL, callOf, Sim, TICK_HZ } from "./sim/sim.ts"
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

/** Blind beats slower than any in `BLIND`: a finger that holds through a whole swing and more, and still does not look. */
const SLOW = [
  [0.9, 1.3],
  [1.2, 1.6],
] as const

/** What a flight brings, over some levels; `had`: how many drops the child has, which says how far one floats. */
function bring(levels: typeof LEVELS, who: (seed: number) => (sim: Sim) => boolean, seeds: number, had: number) {
  let drops = 0
  let score = 0
  let seconds = 0
  for (const level of levels) {
    for (let seed = 1; seed <= seeds; seed++) {
      const sim = new Sim(buildWorld(level.data), { respawn: true, call: callOf(had) })
      const press = who(seed)
      for (let t = 0; t < 150 * TICK_HZ && sim.mode !== "done"; t++) sim.step(press(sim))
      drops += bitCount(sim.dropsTaken)
      seconds += sim.t
      if (sim.mode === "done") score += scoreOf(sim.dropsTaken, sim.falls)
    }
  }
  const flights = levels.length * seeds
  return { drops: drops / flights, minute: (drops / seconds) * 60, score: score / flights }
}

test("looking pays in every flight: a learner takes more moon drops than any blind finger, and brings home nearly twice the score", () => {
  const each = (who: (seed: number) => (sim: Sim) => boolean) => {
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
  const learner = each((seed) => learnerHand(seed, 0.8))
  // The quick beats take half as many as these (tools/fair.ts has them all).
  for (const [on, every] of BLIND.filter(([on]) => on >= 0.3)) {
    const blind = each((seed) => tapper(on, every, seed))
    assert.ok(learner.drops > blind.drops, `tapping ${on}/${every} takes ${blind.drops.toFixed(2)}, a learner ${learner.drops.toFixed(2)}`)
    assert.ok(learner.score > blind.score * 1.7, `tapping ${on}/${every} brings ${blind.score.toFixed(2)}, a learner ${learner.score.toFixed(2)}`)
  }
})

// The child here only guesses at the swing (tools/plain.ts): seven drops in ten seen, a quarter of a second late.
test("looking pays: a learner who guesses takes more moon drops in a minute than any blind finger, quick or slow, more in a flight than a quick one, and brings a far better score", () => {
  const learner = bring(LEVELS, (seed) => plainLearner(seed, 0.7), 6, CALLS_UNTIL)
  assert.ok(learner.drops >= 1.35, `a learner takes ${learner.drops.toFixed(2)}`)
  for (const [on, every] of [...BLIND, ...SLOW]) {
    const blind = bring(LEVELS, (seed) => tapper(on, every, seed), 2, CALLS_UNTIL)
    const said = `tapping ${on}/${every}: ${JSON.stringify(blind)}, a learner ${JSON.stringify(learner)}`
    // A slow beat can take as many in one flight, for it falls and flies the same gap again and again. No rule may mend that at a child's cost.
    if (on < 0.3) assert.ok(learner.drops > blind.drops * 1.25, said)
    assert.ok(learner.minute > blind.minute * 1.7, said)
    assert.ok(learner.score > blind.score * 1.5, said)
  }
})

/** Drops a flight each of these took before (77c275073): levels 1 to 6 with none had, fifteen flights a level; all 40 with twelve or more, three a level. */
const BEFORE: Readonly<Record<string, readonly [number, number]>> = {
  "a learner who aims": [2.28, 1.28],
  "a young child": [2.32, 0.97],
  "a steady child, by 0.6 s": [2.1, 1.2],
  "a learner who presses early and holds": [2.3, 1.47],
  "a learner who presses a little early and holds": [2.19, 1.42],
  "a learner with little taps in the air": [2.41, 1.56],
  "a quick, careful child": [2.36, 1.66],
}

for (const [name, hand] of Object.entries(SHORT_HANDS)) {
  test(`${name}, in short swings, takes no fewer moon drops than ever, and the first of all`, () => {
    const [early, all] = BEFORE[name] as readonly [number, number]
    const first = bring(LEVELS.slice(0, 6), hand, 15, 0)
    assert.ok(first.drops >= early - 0.005, `levels 1 to 6: ${first.drops.toFixed(2)}, before ${early}`)
    const every = bring(LEVELS, hand, 3, CALLS_UNTIL)
    assert.ok(every.drops >= all - 0.005, `all levels: ${every.drops.toFixed(2)}, before ${all}`)
    let had = 0
    for (let seed = 1; seed <= 40; seed++) {
      const sim = new Sim(buildWorld((LEVELS[0] as (typeof LEVELS)[number]).data), { respawn: true, call: callOf(0) })
      const press = hand(seed)
      for (let t = 0; t < 150 * TICK_HZ && sim.mode !== "done"; t++) sim.step(press(sim))
      if (sim.world.drops[0]?.taken) had += 1
    }
    assert.ok(had >= 38, `the first moon drop in ${had} of 40 first flights`)
  })
}

test("aiming shows from the first: on levels 1 to 6, drops floating, a learner who aims takes more than one who does not, and far more in a minute than any blind finger", () => {
  const early = LEVELS.slice(0, 6)
  const aims = bring(early, (seed) => plainLearner(seed, 0.7), 12, 0)
  const not = bring(early, (seed) => plainLearner(seed), 12, 0)
  const young = bring(early, (seed) => plainYoung(seed, 0.4), 12, 0)
  assert.ok(aims.drops > not.drops * 1.1, `aiming ${aims.drops.toFixed(2)}, not ${not.drops.toFixed(2)}`)
  assert.ok(young.drops >= 2.3, `a young child ${young.drops.toFixed(2)}`)
  for (const [on, every] of [...BLIND, ...SLOW]) {
    const blind = bring(early, (seed) => tapper(on, every, seed), 6, 0)
    assert.ok(aims.minute > blind.minute * 1.7 && aims.score > blind.score * 1.3, `tapping ${on}/${every} ${JSON.stringify(blind)}, aiming ${JSON.stringify(aims)}`)
  }
})

