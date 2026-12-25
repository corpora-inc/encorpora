// The hand and the answer: what is drawn in the very next frame after a press,
// through the real controls and the real run; and what each length of press does.
// (That the pad lights in that frame too is seen in a browser: tools/layout.ts.)

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS, type LevelRef, trackOf } from "../levels.ts"
import { BACK, cloneSim, createSim, GAS, leanCaught, type Sim, step } from "../sim/sim.ts"
import { VEHICLES, type Vehicle } from "../sim/vehicles.ts"
import { headAt } from "./art.ts"
import { createControls } from "./input.ts"
import { airLeft } from "./lesson.ts"
import { LevelRun } from "./play.ts"
import { Sound } from "./sound.ts"
import { PAINTS, WHEELS } from "./theme.ts"

const scout = VEHICLES[0] as Vehicle
const look = { paint: PAINTS[0] as (typeof PAINTS)[number], wheels: WHEELS[0] as (typeof WHEELS)[number], decal: "none" }
const hooks = { onFinish: () => {}, onSettled: () => {}, onStunt: () => {}, onCrash: () => {}, onStart: () => {}, onGate: () => {}, onCheckpoint: () => {}, others: () => [] }
const frame = { width: 390, height: 844, safeTop: 0, safeBottom: 110 }

test("in the air, the next drawn frame after a press shows the driver thrown over, and the buggy turning", () => {
  for (const [key, way] of [["ArrowLeft", 1], ["ArrowRight", 0]] as const) {
    const page = new EventTarget()
    const surface = new EventTarget()
    const place = globalThis as { window?: unknown }
    place.window = page
    try {
      const controls = createControls(surface as unknown as HTMLElement, () => true, () => {})
      const press = (type: string, name: string) => page.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { key: name, repeat: false }))
      const run = new LevelRun(LEVELS[0] as LevelRef, scout, look, 0, null, hooks, new Sound(null), { reducedMotion: () => false })
      let now = 0
      const next = () => {
        now += 1000 / 60
        run.update(1 / 60, controls.bits(), now, frame)
      }
      press("keydown", "ArrowRight")
      while (run.airTicks < 40) next()
      // Gas pressed again: driving on, and no lean.
      if (way === 0) {
        press("keyup", "ArrowRight")
        next()
      }
      const turning = run.world.chassis.w
      assert.equal(run.drawn.lean, 0)
      press("keydown", key)
      next()
      assert.equal(run.drawn.lean, way, `${key}: the driver`)
      const turned = run.world.chassis.w - turning
      assert.ok(way > 0 ? turned > 0.1 : Math.abs(turned) < 0.1, `${key}: turned ${turned.toFixed(2)}`)
      controls.dispose()
    } finally {
      delete place.window
    }
  }
  // The throw is a good third of a radian of head: more than a pixel or two at any size.
  assert.ok(Math.abs(headAt("scout", "calm", 0, 0, true).tilt) < 0.3)
})

/** Every jump of every level with time for a flip, from the moment a child can press. */
function jumps(): Sim[] {
  const out: Sim[] = []
  for (const level of LEVELS) {
    const sim = createSim(trackOf(level), scout, { openGates: true })
    while (sim.status !== "finished") {
      step(sim, GAS)
      sim.events.length = 0
      if (sim.wheelAir === 16 && airLeft(sim) >= 1.2) out.push(cloneSim(sim))
    }
  }
  return out
}

test("the turn is the child's to judge: too short is the roof, about a second is clean, too long comes down hard and pays nothing, and is no crash", () => {
  const all = jumps()
  assert.ok(all.length > 100, `${all.length} jumps`)
  const held = (ticks: number) => {
    const count = { clean: 0, hard: 0, crash: 0 }
    for (const from of all) {
      const sim = cloneSim(from)
      const before = sim.stats.flips
      let hard = false
      let down = 0
      for (let t = 0; down < 80 && sim.status === "running"; t++) {
        if (sim.wheelAir === 0 || down > 0) down++
        step(sim, down === 0 && t < ticks ? GAS | BACK : GAS)
        for (const event of sim.events) {
          if (event.kind === "hard") hard = true
          if (event.kind === "stunt" && hard) assert.ok(event.boost === 0 && !event.perfect, "a hard landing pays nothing")
        }
        sim.events.length = 0
      }
      if (sim.status === "crashed") count.crash++
      else if (hard) count.hard++
      else if (sim.stats.flips > before) count.clean++
    }
    return count
  }
  const [short, good, long] = [held(60), held(114), held(10_000)]
  assert.ok(short.crash > all.length * 0.7, `half a second: ${JSON.stringify(short)}`)
  assert.ok(good.clean > all.length * 0.9 && good.crash <= 2, `about a second: ${JSON.stringify(good)}`)
  assert.ok(long.hard > all.length * 0.8 && long.crash <= 2, `never let go: ${JSON.stringify(long)}`)
})

test("a child who lifts the thumb when the hand on the pad lifts never comes down hard", () => {
  for (const vehicle of VEHICLES) {
    const sim = createSim(trackOf(LEVELS[0] as LevelRef), vehicle)
    let late = 0
    while (sim.stats.flips === 0 && sim.status !== "crashed") {
      // A quarter of a second behind the hand.
      if (late > 0 || leanCaught(sim)) late++
      step(sim, sim.wheelAir > 14 && sim.chassis.x > 44 && late < 30 ? GAS | BACK : GAS)
      for (const event of sim.events) assert.notEqual(event.kind, "hard", vehicle.name)
      sim.events.length = 0
    }
    assert.equal(sim.stats.flips, 1, vehicle.name)
  }
})
