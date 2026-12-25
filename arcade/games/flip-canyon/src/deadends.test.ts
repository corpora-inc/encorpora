// No dead ends: wherever a child stops, the pedals move the buggy or it goes
// back by itself. And the ground is built once, left to right.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Camera, MENU_PX } from "./game/camera.ts"
import { landingAt } from "./game/lesson.ts"
import { LEVELS, type LevelRef, trackOf } from "./levels.ts"
import { BACK, createSim, GAS, type Sim, step, TICK_HZ } from "./sim/sim.ts"
import { VEHICLES, type Vehicle } from "./sim/vehicles.ts"

const scout = VEHICLES[0] as Vehicle

/** Hold gas to `x`, then roll on at `speed` with no pedal until the buggy settles. */
function rest(level: LevelRef, x: number, speed: number): Sim | null {
  const sim = createSim(trackOf(level), scout, { openGates: true })
  while (sim.status !== "finished" && sim.chassis.x < x) step(sim, GAS)
  if (sim.status !== "running" || sim.wheelAir > 0) return null
  const now = Math.sqrt(sim.chassis.vx ** 2 + sim.chassis.vy ** 2) || 1
  for (const b of [sim.chassis, ...sim.wheels]) {
    b.vx *= speed / now
    b.vy *= speed / now
    b.w *= speed / now
  }
  sim.boost = 0
  for (let t = 0; t < 3 * TICK_HZ; t++) step(sim, 0)
  return sim.status === "running" ? sim : null
}

/** Whether these pedals move the buggy on from where it rests, or send it back. */
function leaves(sim: Sim, pedal: (tick: number) => number, seconds: number, metres: number): boolean {
  const from = sim.chassis.x
  const crashes = sim.stats.crashes
  for (let t = 0; t < seconds * TICK_HZ; t++) {
    step(sim, pedal(t))
    if (sim.status !== "running" || sim.stats.crashes > crashes || Math.abs(sim.chassis.x - from) > metres) return true
  }
  return false
}

test("a buggy stopped on the edge of a jump is never stuck there", () => {
  let rested = 0
  for (const level of LEVELS) {
    for (const f of trackOf(level).features) {
      if (f.kind !== "gap") continue
      for (let speed = 7; speed <= 9; speed++) {
        const sim = rest(level, f.x - 6, speed)
        if (!sim) continue
        rested++
        assert.ok(leaves(sim, () => GAS, 3, 1), `level ${level.number}, gap at ${f.x}, rolled at ${speed} m/s: stuck at ${sim.chassis.x.toFixed(1)}`)
      }
    }
  }
  assert.ok(rested > 40, `only ${rested} buggies came to rest near an edge`)
})

test("a buggy that cannot get on goes back as soon for a thumb that taps gas as for one that holds it", () => {
  const goesBack = (pedal: (tick: number) => number) => {
    const sim = rest(LEVELS[8] as LevelRef, 68, 0)
    assert.ok(sim)
    let t = 0
    while (sim.status === "running" && t < 100 * TICK_HZ) step(sim, pedal(t++))
    assert.equal(sim.status, "crashed")
    return t / TICK_HZ
  }
  const [held, tapped] = [goesBack(() => GAS), goesBack((t) => (t % 60 < 6 ? GAS : 0))]
  assert.ok(tapped < held + 2, `held ${held.toFixed(1)} s, tapped ${tapped.toFixed(1)} s`)
})

test("set back at any flag, the buggy waits for the child: no pad sends it off by itself", () => {
  const off: string[] = []
  for (const level of LEVELS) {
    trackOf(level).checkpoints.forEach((flag, i) => {
      const sim = createSim(trackOf(level), scout, { openGates: true })
      while (sim.checkpoint < i) step(sim, GAS)
      sim.chassis.y = trackOf(level).killY - 1
      step(sim, 0)
      assert.equal(sim.status, "crashed")
      while (sim.status === "crashed") step(sim, 0)
      let boosted = false
      for (let t = 0; t < 2 * TICK_HZ; t++) {
        step(sim, 0)
        if (sim.boost > 0) boosted = true
      }
      // A slope may roll it a few metres.
      if (boosted || sim.status !== "running" || Math.abs(sim.chassis.x - flag.x) > 8) off.push(`level ${level.number}, flag ${i + 1}: ${(sim.chassis.x - flag.x).toFixed(1)} m`)
    })
  }
  assert.deepEqual(off, [])
})

test("a buggy stopped anywhere on the ice gets on, or goes back", () => {
  for (const level of LEVELS.filter((l) => l.number === 9 || l.number === 10)) {
    const end = trackOf(level).finishX
    for (let x = 20; x < end; x += 12) {
      const sim = rest(level, x, 0)
      if (!sim) continue
      assert.ok(leaves(sim, (t) => (t % 300 < 90 ? BACK : GAS), 40, 25), `level ${level.number}: stopped at ${x}, still at ${sim.chassis.x.toFixed(1)}`)
    }
  }
})

test("the ground never doubles back", () => {
  for (const level of LEVELS) {
    for (const chain of trackOf(level).chains) {
      if (chain.kind !== "ground") continue
      for (let i = 2; i < chain.points.length; i += 2) assert.ok((chain.points[i] as number) >= (chain.points[i - 2] as number), `level ${level.number} at ${chain.points[i]}`)
    }
  }
})

test("the buggy stays in the frame, with or without reduced motion", () => {
  for (const calm of [false, true]) {
    for (const [width, height] of [[390, 844], [320, 568], [768, 1024], [1280, 800], [832, 340]] as const) {
      const frame = { width, height, safeTop: 0, safeBottom: height > width ? Math.min(110, height * 0.13) : 70 }
      for (const level of LEVELS.filter((l) => l.slot % 4 === 1)) {
        const track = trackOf(level)
        const sim = createSim(track, scout, { openGates: true })
        const camera = new Camera()
        camera.calm = calm
        camera.snap(sim.chassis.x, sim.chassis.y, frame)
        while (sim.status !== "finished") {
          step(sim, GAS)
          step(sim, GAS)
          const ch = sim.chassis
          const next = track.features.find((f) => f.to && f.to.x >= ch.x)
          camera.update(1 / 60, ch.x, ch.y, ch.vx, ch.vy, frame, sim.wheelAir > 10, next?.to && next.x - ch.x < 40 ? next.to : null, null, sim.wheelAir > 6 ? landingAt(sim) : null)
          const left = width / 2 / camera.ppm + (ch.x - camera.x)
          assert.ok(left > 1.4, `level ${level.number} at ${width}x${height}: ${left.toFixed(2)} m from the edge`)
        }
      }
    }
  }
})

test("on a phone on its side the buggy never goes behind the menu button, in any level's highest jump", () => {
  for (const [width, height, safeLeft] of [[568, 276, 0], [667, 331, 0], [832, 340, 47]] as const) {
    const frame = { width, height, safeTop: 0, safeBottom: 70, safeLeft }
    for (const calm of [false, true]) {
      for (const level of LEVELS) {
        const track = trackOf(level)
        const sim = createSim(track, scout, { openGates: true })
        const camera = new Camera()
        camera.calm = calm
        camera.snap(sim.chassis.x, sim.chassis.y, frame)
        while (sim.status !== "finished") {
          step(sim, GAS)
          step(sim, GAS)
          for (const event of sim.events) if (event.kind === "land") camera.shake(Math.min(1, event.impact / 14) * 0.55)
          sim.events.length = 0
          const ch = sim.chassis
          const next = track.features.find((f) => f.to && f.to.x >= ch.x)
          camera.update(1 / 60, ch.x, ch.y, ch.vx, ch.vy, frame, sim.wheelAir > 10, next?.to && next.x - ch.x < 40 ? next.to : null, null, sim.wheelAir > 6 ? landingAt(sim) : null)
          // As scene.ts draws it: the buggy's rear, and the top of the driver's ears.
          const left = width / 2 + (ch.x - 1.5 - camera.x - camera.shakeX) * camera.ppm
          const top = (height - 70) / 2 - (ch.y + 1.6 - camera.y - camera.shakeY) * camera.ppm
          assert.ok(left >= safeLeft + MENU_PX.right || top >= MENU_PX.bottom, `level ${level.number} at ${width}x${height}: ${left.toFixed(0)}, ${top.toFixed(0)}`)
        }
      }
    }
  }
})
