// How it rolls: the same every time, never through a bank, always to rest, and
// where the dots said.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { GROWN_HOLES, holeAt } from "./gardens.ts"
import { foresee, gateShut, type Hole, HOP_TICKS, LATE, play, powerFor, R, reach, Roll, type Shot, sin, size, type Spot } from "./sim.ts"

const BARE: Hole = { seed: 1, way: [[50, 130], [50, 20]], cells: [[5, 5, 90, 140]], tee: [50, 130], cup: [50, 20], walls: [[5, 5, 95, 5], [5, 5, 5, 145], [95, 5, 95, 145], [5, 145, 95, 145]], slants: [], posts: [], sand: [], streams: [], lilies: [], frogs: [], gates: [], stops: [], logs: [] }
const HOLES = Array.from({ length: GROWN_HOLES }, (_, n) => holeAt(n).hole)
const anyShot = (rng: Rng): Shot => ({ angle: rng.next() * Math.PI * 2, power: rng.next() })

test("the same shot at the same moment gives the same path, step for step", () => {
  const rng = new Rng(3)
  for (const hole of HOLES) {
    const shot = anyShot(rng)
    const [a, b] = [new Roll(hole, hole.tee, shot, 77), new Roll(hole, hole.tee, shot, 77)]
    while (!a.done) {
      a.step()
      b.step()
      assert.deepEqual([a.x, a.y, a.vx, a.vy], [b.x, b.y, b.vx, b.vy])
    }
  }
})

test("a path is pinned: a change to the rolling changes every proof, and is made on purpose", () => {
  const roll = play(BARE, BARE.tee, { angle: 0.7, power: 0.8 }, 0)
  assert.deepEqual([roll.x.toFixed(6), roll.y.toFixed(6), roll.bounces, roll.age], ["43.447796", "77.946354", 2, 219])
})

test("always at rest in the end, and inside the banks, at any strength, on every hole", () => {
  const rng = new Rng(11)
  for (const hole of HOLES) {
    const inside = (x: number, y: number) => hole.cells.some(([cx, cy, w, h]) => x >= cx && x <= cx + w && y >= cy && y <= cy + h)
    let at: Spot = hole.tee
    for (let i = 0; i < 24; i++) {
      // Every third one as hard as it goes.
      const roll = new Roll(hole, at, i % 3 === 0 ? { ...anyShot(rng), power: 1 } : anyShot(rng), rng.int(1000))
      while (!roll.done) {
        roll.step()
        assert.ok(roll.age < LATE + 4 * 120, `hole ${hole.seed} rolls for ever`)
        if (roll.hop < 0) assert.ok(inside(roll.x, roll.y), `hole ${hole.seed}: through a bank at ${roll.x}, ${roll.y}`)
      }
      at = roll.holed ? hole.tee : [roll.x, roll.y]
    }
  }
})

test("at full strength it never crosses a bank, a stone or a shut gate", () => {
  const rng = new Rng(5)
  const cross = (w: readonly number[], x: number, y: number) => Math.sign(((w[2] as number) - (w[0] as number)) * (y - (w[1] as number)) - ((w[3] as number) - (w[1] as number)) * (x - (w[0] as number)))
  for (const hole of HOLES.filter((h) => h.gates.length + h.slants.length > 0)) {
    for (let i = 0; i < 6; i++) {
      const roll = new Roll(hole, hole.tee, { angle: rng.next() * 7, power: 1 }, rng.int(900))
      while (!roll.done) {
        const [x, y, tick] = [roll.x, roll.y, roll.tick]
        roll.step()
        if (roll.hop >= 0) continue
        const barriers = [...hole.walls, ...hole.gates.filter((g) => gateShut(g, tick) && gateShut(g, roll.tick)).map((g) => g.at)]
        for (const w of barriers) {
          if (cross(w, x, y) === cross(w, roll.x, roll.y)) continue
          const t = ((roll.x - w[0]) * (w[2] - w[0]) + (roll.y - w[1]) * (w[3] - w[1])) / size(w[2] - w[0], w[3] - w[1]) ** 2
          assert.ok(t < 0 || t > 1, `hole ${hole.seed} at ${roll.x}, ${roll.y}`)
        }
        for (const p of hole.posts) assert.ok(size(roll.x - p.x, roll.y - p.y) > p.r + R * 0.3, "inside a stone")
      }
    }
  }
})

test("a bank gives back the angle it was given", () => {
  for (const angle of [0.3, 0.8, 1.2, -0.5, -1.1]) {
    const roll = new Roll(BARE, [50, 75], { angle, power: 0.9 }, 0)
    let before = [roll.vx, roll.vy]
    while (roll.bounces === 0) {
      before = [roll.vx, roll.vy]
      roll.step()
    }
    const [vx = 0, vy = 0] = before
    // Off an upright bank or a level one: one part turned about, the slope the same.
    assert.ok(Math.abs(Math.abs(roll.vx / roll.vy) - Math.abs(vx / vy)) < 1e-9, String(angle))
    assert.equal(Number(Math.sign(vx) !== Math.sign(roll.vx)) + Number(Math.sign(vy) !== Math.sign(roll.vy)), 1)
  }
})

test("the dots are where it goes", () => {
  const rng = new Rng(8)
  for (const hole of HOLES) {
    const shot = anyShot(rng)
    const dots = foresee(hole, hole.tee, shot, 41)
    const roll = new Roll(hole, hole.tee, shot, 41)
    const been: Spot[] = []
    while (!roll.done) {
      roll.step()
      been.push([roll.x, roll.y])
    }
    for (const [x, y] of dots) assert.ok(been.some(([a, b]) => a === x && b === y), `hole ${hole.seed}`)
  }
})

test("the dots stop a short way after the first bounce", () => {
  const far = (dots: readonly Spot[]) => dots.reduce((sum, p, i) => sum + (i === 0 ? 0 : size(p[0] - (dots[i - 1] as Spot)[0], p[1] - (dots[i - 1] as Spot)[1])), 0)
  assert.ok(far(foresee(BARE, [50, 75], { angle: 0, power: 1 }, 0)) < 42 + 30)
})

test("harder goes further, sand holds, water carries, a leaf turns it, a frog hops it once", () => {
  let last = 0
  for (let p = 0; p <= 1; p += 0.1) {
    assert.ok(reach(p) > last)
    last = reach(p)
    assert.ok(Math.abs(powerFor(reach(p)) - p) < 0.001)
  }
  const up: Shot = { angle: -Math.PI / 2, power: powerFor(70) }
  const from: Spot = [20, 130]
  const plain = play(BARE, from, up, 0)
  assert.ok(Math.abs(from[1] - plain.y - 70) < 2, `the reach is what it says: ${from[1] - plain.y}`)
  assert.ok(play({ ...BARE, sand: [{ x: 20, y: 100, rx: 10, ry: 10 }] }, from, up, 0).y > plain.y + 15)
  assert.ok(play({ ...BARE, streams: [{ x: 5, y: 90, w: 90, h: 15, fx: 50, fy: 0 }] }, from, up, 0).x > 28)
  assert.ok(Math.abs(play({ ...BARE, lilies: [{ x: 20, y: 95, r: 12, spin: 2 }] }, from, up, 0).x - 20) > 5)
  const frogs = [{ x: 20, y: 100, tx: 70, ty: 60 }, { x: 72, y: 57, tx: 20, ty: 120 }]
  const roll = play({ ...BARE, frogs }, from, up, 0)
  assert.ok(roll.hopped && roll.x > 60, `at ${roll.x}`)
  assert.ok(roll.age > HOP_TICKS)
})

test("the cup takes what rolls in and not what is flung over it; a kinder one takes more", () => {
  const at = (d: number, power: number, ease = 0) => play(BARE, [50, 20 + d], { angle: -Math.PI / 2, power }, 0, ease).holed
  assert.ok(at(30, 0.15))
  const over = new Roll(BARE, [50, 45], { angle: -Math.PI / 2, power: 1 }, 0)
  while (over.y > 14) over.step()
  assert.equal(over.holed, false)
  let kinder = 0
  for (let i = 0; i < 60; i++) kinder += Number(play(BARE, [50, 60], { angle: -Math.PI / 2 + (i - 30) * 0.008, power: 0.3 }, 0, 3).holed) - Number(play(BARE, [50, 60], { angle: -Math.PI / 2 + (i - 30) * 0.008, power: 0.3 }, 0).holed)
  assert.ok(kinder > 0)
})

test("sine is a sine", () => {
  for (let a = -20; a < 20; a += 0.137) assert.ok(Math.abs(sin(a) - Math.sin(a)) < 1e-6, String(a))
})
