// What is on screen: a buggy a child can see, and at the end the arch, the
// buggy and what is thrown up, all together.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS, type LevelRef, trackOf } from "../levels.ts"
import { drive } from "../sim/driver.ts"
import { createSim, GAS, step, TICK, TICK_HZ } from "../sim/sim.ts"
import { VEHICLES, type Vehicle } from "../sim/vehicles.ts"
import { BUGGY_LONG, BUGGY_PX, Camera, type Frame } from "./camera.ts"
import { landingAt } from "./lesson.ts"
import { Particles } from "./particles.ts"
import { LevelRun } from "./play.ts"
import { FINISHES, finishShow } from "./shows.ts"
import { Sound } from "./sound.ts"
import { PAINTS, WHEELS } from "./theme.ts"

const scout = VEHICLES[0] as Vehicle
const look = { paint: PAINTS[0] as (typeof PAINTS)[number], wheels: WHEELS[0] as (typeof WHEELS)[number], decal: "none" }
const hooks = { onFinish: () => {}, onSettled: () => {}, onStunt: () => {}, onCrash: () => {}, onStart: () => {}, onGate: () => {}, onCheckpoint: () => {}, others: () => [] }
const frameOf = (width: number, height: number): Frame => ({ width, height, safeTop: 0, safeBottom: height > width ? Math.min(110, height * 0.13) : 70 })
const UPRIGHT = [[390, 844], [320, 524], [384, 788], [768, 980]] as const
const WIDE = [[568, 276], [832, 340], [1280, 756]] as const

/** Drive a flipping child's run through the real run and camera, a look at every frame. */
function watch(level: LevelRef, frame: Frame, calm: boolean, each: (run: LevelRun, sinceFlag: number) => void): void {
  const ride = drive(trackOf(level), scout, { flips: true, error: 0.06, seed: 5 }) ?? drive(trackOf(level), scout, { flips: false })
  assert.ok(ride)
  const inputs: number[] = []
  for (let i = 0; i + 1 < ride.tape.length; i += 2) for (let n = 0; n < (ride.tape[i] as number); n++) inputs.push(ride.tape[i + 1] as number)
  const run = new LevelRun(level, scout, look, 0, null, hooks, new Sound(null), { reducedMotion: () => calm })
  run.snapCamera(frame)
  let since = 0
  // A tick to a frame, so that the tape drives the very same run.
  const dt = TICK * 1.000001
  for (let t = 0; t < 130 * TICK_HZ && since < 0.7; t++) {
    run.update(dt, inputs[run.world.tick] ?? 0, t * dt * 1000, frame)
    if (run.status === "finished") since += dt
    each(run, since)
  }
  assert.ok(since > 0.6, `level ${level.number}: the flag was reached`)
}

test("upright, the buggy is never less than 56 px long, nor pressed to the edge", () => {
  for (const [width, height] of UPRIGHT) {
    for (const n of [1, 5, 9]) {
      watch(LEVELS[n - 1] as LevelRef, frameOf(width, height), false, (run, since) => {
        const long = run.camera.ppm * BUGGY_LONG
        assert.ok(long >= BUGGY_PX - 0.5, `level ${n} at ${width}x${height}: ${long.toFixed(0)} px`)
        const left = width / 2 + (run.state.x - run.camera.x) * run.camera.ppm
        if (since === 0) assert.ok(left > 50, `level ${n} at ${width}x${height}: its middle ${left.toFixed(0)} px from the edge`)
      })
    }
  }
})

test("half a second after the flag the arch, the buggy and the confetti are in the picture", () => {
  for (const [width, height] of [...UPRIGHT, ...WIDE]) {
    for (const calm of [false, true]) {
      for (const n of [1, 6, 17]) {
        const level = LEVELS[n - 1] as LevelRef
        const { finishX } = trackOf(level)
        let looked = false
        watch(level, frameOf(width, height), calm, (run, since) => {
          if (since < 0.5 || looked) return
          looked = true
          const px = (x: number) => width / 2 + (x - run.camera.x) * run.camera.ppm
          const where = `level ${n} at ${width}x${height}${calm ? ", calm" : ""}`
          assert.ok(px(finishX - 1.9) >= 0 && px(finishX + 2.1) <= width, `${where}: the arch from ${px(finishX - 1.9).toFixed(0)} to ${px(finishX + 2.1).toFixed(0)}`)
          const at = run.state.x
          assert.ok(px(at - 1.4) >= 0 && px(at + 1.4) <= width, `${where}: the buggy at ${px(at).toFixed(0)}`)
          const thrown = run.particles.live(({ x }) => px(x) >= 0 && px(x) <= width)
          assert.ok(thrown >= 8, `${where}: ${thrown} bits of confetti`)
        })
      }
    }
  }
})

test("in every long jump of every level the place the buggy comes down is on screen well before it does", () => {
  const late: string[] = []
  for (const [width, height] of [...WIDE, [1180, 768], [390, 790], [820, 1120]] as const) {
    const frame = frameOf(width, height)
    for (const level of LEVELS) {
      const track = trackOf(level)
      const sim = createSim(track, scout, { openGates: true })
      const camera = new Camera()
      camera.snap(sim.chassis.x, sim.chassis.y, frame)
      let looks: { x: number; y: number; ppm: number }[] = []
      while (sim.status !== "finished") {
        step(sim, GAS)
        step(sim, GAS)
        sim.events.length = 0
        const ch = sim.chassis
        const next = track.features.find((f) => f.to && f.to.x >= ch.x)
        camera.update(1 / 60, ch.x, ch.y, ch.vx, ch.vy, frame, sim.wheelAir > 10, next?.to && next.x - ch.x < (Camera.upright(frame) ? 24 : 40) ? next.to : null, null, sim.wheelAir > 6 ? landingAt(sim) : null)
        if (sim.wheelAir > 0) {
          looks.push({ x: camera.x, y: camera.y, ppm: camera.ppm })
          continue
        }
        // Back from the touch: how long this place has been in the picture, and how long above the pads too.
        const seen = (floor: number) => {
          const hidden = looks.findLastIndex(({ x, y, ppm }) => {
            const px = width / 2 + (ch.x - x) * ppm
            const py = (height - frame.safeBottom) / 2 - (ch.y - 0.8 - y) * ppm
            return px < 0 || px > width || py < 0 || py > floor
          })
          return (looks.length - 1 - hidden) / 60
        }
        const [there, clear] = [seen(height), seen(height - frame.safeBottom)]
        if (looks.length > 48 && (there < 0.42 || clear < 0.24)) late.push(`level ${level.number} at ${width}x${height}: ${there.toFixed(2)} s, clear of the pads ${clear.toFixed(2)} s`)
        looks = []
      }
    }
  }
  assert.deepEqual(late, [])
})

test("a finish is a finish with reduced motion too: every one of its dozen looks, every time", () => {
  for (const show of FINISHES) {
    for (let again = 0; again < 40; again++) {
      const particles = new Particles()
      particles.calm = true
      finishShow(particles, show, 0, 0, true)
      const thrown = particles.live(() => true)
      assert.ok(thrown >= 16 && thrown <= 30, `${JSON.stringify(show)}: ${thrown}`)
    }
  }
})
