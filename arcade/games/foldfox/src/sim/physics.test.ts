// Collisions: what ends a run, what only bumps, and what a move gets past.

import assert from "node:assert/strict"
import { test } from "node:test"

import {
  type Action,
  act,
  airTime,
  BLOCK_H,
  cartZ,
  JUMP_H,
  type Kind,
  laneX,
  type Near,
  newRunner,
  type Obstacle,
  type Runner,
  speedAt,
  STEP,
  step,
  TICK,
  V0,
  VMAX,
} from "./physics.ts"

let ids = 1
const ob = (kind: Kind, lane: number, z: number, more: Partial<Obstacle> = {}): Obstacle => ({
  id: ids++,
  kind,
  lane,
  z,
  len: kind === "block" ? 20 : 0.6,
  ramp: 0,
  teach: null,
  broken: false,
  ...more,
})

const nearOf =
  (list: Obstacle[]): Near =>
  (zMin, zMax) =>
    list.filter((o) => o.z <= zMax && o.z + o.len >= zMin)

type Plan = { at: number; action: Action }[]

/** Run from z=0 in a lane, pressing at given distances. What happened, and where. */
function run(list: Obstacle[], plan: Plan, options: { lane?: number; to?: number; speed?: number } = {}) {
  const r: Runner = newRunner(0, options.lane ?? 1)
  const near = nearOf(list)
  const todo = [...plan]
  const to = options.to ?? 40
  let bumps = 0
  while (r.z < to) {
    while (todo.length > 0 && r.z >= (todo[0] as Plan[number]).at) act(r, (todo.shift() as Plan[number]).action, options.speed ?? V0)
    const hit = step(r, near, TICK, options.speed ?? V0)
    if (hit.bump) bumps++
    if (hit.crash) return { crashed: hit.crash, r, bumps }
  }
  return { crashed: null, r, bumps }
}

test("speed starts kind and rises towards its top", () => {
  assert.equal(speedAt(0), V0)
  assert.ok(speedAt(1000) > V0 && speedAt(1000) < VMAX)
  assert.ok(speedAt(1e6) <= VMAX && speedAt(1e6) > VMAX - 0.01)
  for (let d = 0; d < 5000; d += 100) assert.ok(speedAt(d + 100) > speedAt(d), "never slows")
})

test("a jump is as high as it says and lands in the time it says, at any speed", () => {
  for (const speed of [V0, 16, VMAX]) {
    const r = newRunner()
    act(r, "jump", speed)
    let top = 0
    let t = 0
    while (!r.grounded || t === 0) {
      step(r, nearOf([]), TICK, speed)
      top = Math.max(top, r.y)
      t += TICK
    }
    assert.ok(Math.abs(top - JUMP_H) < 0.05, `top ${top} at ${speed}`)
    assert.ok(Math.abs(t - airTime(speed)) < 2.5 * TICK, `air ${t} vs ${airTime(speed)}`)
  }
})

test("a hedge ends the run unless jumped", () => {
  assert.equal(run([ob("hedge", 1, 20)], []).crashed?.kind, "hedge")
  assert.equal(run([ob("hedge", 1, 20)], [{ at: 17, action: "jump" }]).crashed, null)
  // Too early: down again before the hedge.
  assert.equal(run([ob("hedge", 1, 20)], [{ at: 6, action: "jump" }]).crashed?.kind, "hedge")
  // Or around it.
  assert.equal(run([ob("hedge", 1, 20)], [{ at: 10, action: "left" }]).crashed, null)
})

test("an arch ends the run unless slid under, and a jump does not clear it", () => {
  assert.equal(run([ob("arch", 1, 20)], []).crashed?.kind, "arch")
  assert.equal(run([ob("arch", 1, 20)], [{ at: 17, action: "slide" }]).crashed, null)
  assert.equal(run([ob("arch", 1, 20)], [{ at: 16, action: "jump" }]).crashed?.kind, "arch")
  // A slide pressed in the air pulls down and slides on landing: still under.
  assert.equal(run([ob("arch", 1, 20)], [{ at: 12, action: "jump" }, { at: 15, action: "slide" }]).crashed, null)
})

test("a wall can only be gone around", () => {
  assert.equal(run([ob("wall", 1, 20)], [{ at: 15, action: "jump" }]).crashed?.kind, "wall")
  assert.equal(run([ob("wall", 1, 20)], [{ at: 17, action: "slide" }]).crashed?.kind, "wall")
  assert.equal(run([ob("wall", 1, 20)], [{ at: 12, action: "right" }]).crashed, null)
})

test("moving sideways into a wall only bumps back to the lane it left", () => {
  const wall = ob("wall", 2, 10, { len: 12 })
  const out = run([wall], [{ at: 14, action: "right" }], { to: 30 })
  assert.equal(out.crashed, null)
  assert.ok(out.bumps >= 1)
  assert.equal(out.r.lane, 1)
  assert.equal(out.r.x, laneX(1))
})

test("no lane past the edge", () => {
  const r = newRunner(0, 0)
  assert.equal(act(r, "left", V0), false)
  const s = newRunner(0, 2)
  assert.equal(act(s, "right", V0), false)
})

test("a cart rolls towards the runner and meets it where it is placed", () => {
  const cart = ob("cart", 1, 30)
  assert.ok(cartZ(cart, 0) > 30, "far away it is further down the track")
  assert.equal(cartZ(cart, 30), 30)
  assert.equal(run([cart], []).crashed?.kind, "cart")
  // A cart is too tall to jump: go around.
  assert.equal(run([cart], [{ at: 24, action: "jump" }]).crashed?.kind, "cart")
  assert.equal(run([cart], [{ at: 20, action: "left" }]).crashed, null)
})

test("a block is climbed by its ramp and run along on top", () => {
  const block = ob("block", 1, 10, { len: 20, ramp: 7 })
  const out = run([block], [], { to: 25 })
  assert.equal(out.crashed, null)
  assert.ok(Math.abs(out.r.y - BLOCK_H) < 0.01, "on the roof")
  assert.ok(out.r.grounded)
  // Off the end, it falls back to the ground.
  const after = run([block], [], { to: 40 })
  assert.equal(after.crashed, null)
  assert.equal(after.r.y, 0)
})

test("a block without a ramp is a wall from the front, and too high to step onto from the side", () => {
  assert.ok(BLOCK_H > STEP)
  const block = ob("block", 1, 10, { len: 20, ramp: 0 })
  assert.equal(run([block], []).crashed?.kind, "block")
  const side = ob("block", 2, 5, { len: 30, ramp: 0 })
  const out = run([side], [{ at: 12, action: "right" }], { to: 30 })
  assert.equal(out.crashed, null)
  assert.equal(out.r.lane, 1, "bumped back")
})

test("nothing is solid to a ghost", () => {
  const r = newRunner()
  const near = nearOf([ob("wall", 1, 5)])
  while (r.z < 10) assert.equal(step(r, near, TICK, V0, true).crash, null)
})

test("a jump pressed a moment after running off a roof still takes, and later does not", () => {
  const r = newRunner(0)
  r.y = 1.65
  const none = () => [] as const
  step(r, none, TICK, 12)
  assert.equal(r.grounded, false, "it ran off")
  for (let i = 0; i < 9; i++) step(r, none, TICK, 12)
  assert.equal(act({ ...r }, "jump", 12), true)
  for (let i = 0; i < 10; i++) step(r, none, TICK, 12)
  assert.equal(act({ ...r }, "jump", 12), false)
})

test("ease: a gentler start and a slower climb, and the same top", () => {
  assert.ok(speedAt(0, 1) < speedAt(0))
  assert.ok(speedAt(1000, 1) < speedAt(1000, 0.5) && speedAt(1000, 0.5) < speedAt(1000))
  assert.ok(speedAt(40_000, 1) > 23)
})
