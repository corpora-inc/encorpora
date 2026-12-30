// The slow press, played: simulated children whose thumb stays down a while
// at every jump, through the game's own controls. No hold may cost a run more
// than it did when every still press jumped at 180 ms; and a thumb held down
// is no way to play.

import assert from "node:assert/strict"
import { test } from "node:test"

import { autopilot } from "../sim/autopilot.ts"
import { type Care, CHILDREN } from "../sim/child.ts"
import { airTime, HALF_D } from "../sim/physics.ts"
import { Rng } from "../sim/rng.ts"
import { World } from "../sim/world.ts"
import { type Controls, createControls } from "./input.ts"

const FRAME = 1 / 60

type Handler = (event: Record<string, unknown>) => void

function thumb(world: World, clock: () => number, before: boolean) {
  const on: Record<string, Handler> = {}
  ;(globalThis as { window?: unknown }).window = { innerWidth: 390, innerHeight: 844, addEventListener: () => {} }
  const target = { addEventListener: (type: string, f: Handler) => (on[type] = f), setPointerCapture: () => {} }
  // Before, any still press jumped at 180 ms, whatever was ahead.
  const controls: Controls = createControls(target as unknown as HTMLElement, () => world.status === "running", (action) => world.input(action), clock, () => (before ? "good" : world.jump))
  const at = (type: string, x = 180, y = 500) => on[type]?.({ pointerId: 1, pointerType: "touch", button: 0, clientX: x, clientY: y })
  return { controls, down: () => at("pointerdown"), tremble: (by: number) => at("pointermove", 180 + by, 500), up: (by = 0) => at("pointerup", 180 + by, 500) }
}

/** One run: metres. `hold`: this child's usual press, seconds, give or take two fifths; they have learned to press that much early. */
function run(care: Care, seed: number, hold: number, before: boolean, trembles = 0): number {
  const world = new World({ seed, learned: ["jump", "slide", "lane"], forms: ["plane", "boat", "hopper"], folded: 20 })
  const eyes = new Rng(seed * 7 + 3)
  const hand = new Rng(seed * 13 + 5)
  let t = 0
  const touch = thumb(world, () => t * 1000, before)
  const seen = new Set<number>()
  let away = -1
  let ready = 0
  let lift = Number.POSITIVE_INFINITY
  let next: { action: ReturnType<typeof autopilot>; at: number } | null = null
  while (world.status === "running" && t < 400) {
    t += FRAME
    if (world.folding) {
      if (lift < Number.POSITIVE_INFINITY) touch.controls.release()
      lift = Number.POSITIVE_INFINITY
      next = null
      if (t >= ready) {
        world.input(world.folding.want)
        ready = t + care.fold
      }
    } else {
      const r = world.runner
      for (const o of world.track.near(r.z, r.z + world.speed * 1.3)) {
        if (seen.has(o.id) || o.lane !== r.lane) continue
        seen.add(o.id)
        if (o.kind !== "block" && eyes.next() < care.lapse) away = Math.max(away, t + (o.z - r.z) / world.speed + 0.1)
      }
      const pressing = lift < Number.POSITIVE_INFINITY
      if (pressing && trembles > 0) touch.tremble((hand.next() * 2 - 1) * trembles)
      if (t >= lift) {
        touch.up()
        lift = Number.POSITIVE_INFINITY
        ready = t + 0.05
      } else if (!pressing && !next && t > away && t > ready) {
        let action = autopilot(world)
        const best = (world.speed * airTime(world.speed)) / 2 - 0.9
        if (action !== "jump" && !world.flying && r.y < 0.9) {
          const hedge = world.track.near(r.z, r.z + world.speed + 4).find((o) => o.kind === "hedge" && o.lane === r.lane && !o.broken && o.z - (r.z + HALF_D) > -0.5)
          const d = hedge ? hedge.z - (r.z + HALF_D) : Number.POSITIVE_INFINITY
          if (d <= best + world.speed * hold && !(action && d > best + (world.speed * hold) / 2)) action = "jump"
        }
        if (action) {
          ready = t + care.late + 0.12
          next = { action, at: t + Math.max(0, care.late + (eyes.next() * 2 - 1) * care.vary) }
        }
      }
      if (next && next.at <= t && !pressing) {
        if (next.action === "jump") {
          touch.down()
          lift = t + hold * (1 + (hand.next() * 2 - 1) * 0.4)
        } else if (next.action) world.input(next.action)
        next = null
      }
    }
    touch.controls.step()
    world.update(FRAME)
    world.drain()
  }
  return world.distance
}

const middle = (list: readonly number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] as number

function measure(care: Care, hold: number, before: boolean, runs: number, trembles = 0) {
  const metres = Array.from({ length: runs }, (_, i) => run(care, i + 1, hold, before, trembles))
  return { typical: middle(metres), crashes: (runs * 1000) / metres.reduce((a, b) => a + b, 0) }
}

/** Runs of each hold: more of those around the moment a still press is answered. */
const HOLDS: readonly (readonly [number, number])[] = [[60, 300], [100, 300], [150, 600], [200, 600], [250, 300], [300, 600], [350, 300], [400, 300]]
/** What chance alone moves a figure from so many runs: about one part in the root of them. */
const chance = (runs: number) => 1.1 / Math.sqrt(runs)

for (const [name, care] of [["young", CHILDREN.young], ["middling", CHILDREN.middling]] as const) {
  test(`${name}: no hold from 60 to 400 ms makes a shorter run than a jump at 180 ms did, still or trembling`, () => {
    let [then, now] = [0, 0]
    for (const [ms, runs] of HOLDS) {
      const before = measure(care, ms / 1000, true, runs)
      const still = measure(care, ms / 1000, false, runs)
      const said = `${ms} ms: ${before.typical.toFixed(0)} m and ${before.crashes.toFixed(2)} crashes a km before, ${still.typical.toFixed(0)} m and ${still.crashes.toFixed(2)} now`
      assert.ok(still.crashes <= before.crashes * (1 + chance(runs)), said)
      assert.ok(still.typical >= before.typical * (1 - chance(runs)), said)
      then += before.crashes
      now += still.crashes
    }
    assert.ok(now <= then * 1.02, `over them all: ${(then / HOLDS.length).toFixed(2)} crashes a km before, ${(now / HOLDS.length).toFixed(2)} now`)
    // A thumb that trembles used to wait for the lift: it is answered like a still one now. Its presses differ, so its runs do: twice the chance.
    const shaky = measure(care, 0.3, false, 300, 4)
    const steady = measure(care, 0.3, true, 300)
    assert.ok(shaky.crashes <= steady.crashes * (1 + 2 * chance(300)), `trembling: ${shaky.crashes.toFixed(2)}, still ${steady.crashes.toFixed(2)}`)
  })
}

test("a thumb held down for a whole run gets one jump, and no further than one that taps once", () => {
  let [held, never] = [0, 0]
  for (let seed = 1; seed <= 200; seed++) {
    for (const down of [true, false]) {
      const world = new World({ seed, learned: ["jump", "slide", "lane"] })
      let t = 0
      const touch = thumb(world, () => t * 1000, false)
      if (down) touch.down()
      let jumps = 0
      for (; world.status === "running" && t < 200; t += FRAME) {
        touch.controls.step()
        world.update(FRAME)
        for (const e of world.drain()) if (e.type === "jump") jumps++
        if (world.folding) world.input(world.folding.want)
      }
      assert.ok(jumps <= (down ? 1 : 0), `seed ${seed}: ${jumps} jumps`)
      if (down) held += world.distance / 200
      else never += world.distance / 200
    }
  }
  // One press may clear one hedge: what lies between that and the next thing.
  assert.ok(held < never + 90, `${held.toFixed(0)} m held, ${never.toFixed(0)} m with no thumb`)
})
