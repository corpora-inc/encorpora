// Portrait lookahead: on an upright phone the world is wide and the screen is
// tall. Whenever Bobbin lets go, the next thing Bobbin needs (the next bloom,
// or the cap that will bounce Bobbin on) must already be on screen, so a
// child sees where to go before committing. Checked at every release of every
// level's recorded runs, and along endless courses flown by the pilot.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS } from "../levels.ts"
import replays from "../levels/replays.json" with { type: "json" }
import { EndlessGrower, emptyWorld } from "../sim/endless.ts"
import { pilot } from "../sim/pilot.ts"
import { DT, RANGE, Sim } from "../sim/sim.ts"
import { holdAt, type Tape } from "../sim/tape.ts"
import { buildWorld, type World } from "../sim/world.ts"
import { Camera, type Frame } from "./camera.ts"

/** Upright phones, after the host's bar: the game's frame, with the HUD's band at the top. */
const FRAMES: readonly Frame[] = [
  { width: 390, height: 800, safeTop: 56, safeBottom: 0 },
  { width: 320, height: 524, safeTop: 56, safeBottom: 0 },
]

/** The next bloom ahead, or the cap ahead if it comes first. */
function next(world: World, x: number): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null
  for (const a of world.anchors) if (a.x > x + 1 && (!best || a.x < best.x)) best = { x: a.x, y: a.y }
  for (const c of world.caps) if (c.x > x + 1 && (!best || c.x < best.x)) best = { x: c.x, y: c.y + c.ry * 0.5 }
  // Rising air, moonlight and a ring are the next thing to fly for, where they come before a bloom.
  for (const z of [...world.zones, ...world.hoops]) if (z.x > x + 1 && (!best || z.x < best.x)) best = { x: z.x, y: Math.max(3, z.y) }
  return best
}

/** Fly a sim with a camera following as the game does (60 frames a second); report each release where the next thing is off screen. */
function fly(sim: Sim, press: (tick: number) => boolean, ticks: number, frame: Frame): string[] {
  const camera = new Camera()
  camera.snap(frame, sim.x, sim.y)
  const misses: string[] = []
  for (let i = 0; i < ticks && sim.mode !== "done" && sim.mode !== "fallen"; i++) {
    sim.step(press(i))
    if (i % 2 === 1) camera.follow(frame, DT * 2, sim.x, sim.y, sim.vx, sim.vy, false)
    // A snapdragon's throw is not the child's to time: the bloom it throws to comes into view on the way.
    if (!sim.events.some((e) => e.k === "release") || sim.events.some((e) => e.k === "fling")) continue
    const n = next(sim.world, sim.x)
    // Two metres and a half past the vine's reach is soon enough to see it.
    if (!n || n.x - sim.x > RANGE + 2.5) continue
    const halfW = frame.width / camera.ppm / 2
    const halfH = frame.height / camera.ppm / 2
    const margin = 0.6
    const inX = n.x < camera.x + halfW - margin && n.x > camera.x - halfW + margin
    const inY = n.y < camera.y + halfH - frame.safeTop / camera.ppm - margin && n.y > camera.y - halfH + margin
    if (!inX || !inY) misses.push(`at ${sim.x.toFixed(1)},${sim.y.toFixed(1)} v ${sim.vx.toFixed(1)},${sim.vy.toFixed(1)}: next ${n.x.toFixed(1)},${n.y.toFixed(1)} vs view x ${(camera.x - halfW).toFixed(1)}..${(camera.x + halfW).toFixed(1)}`)
  }
  return misses
}

const tapes = replays as Record<string, { finish: Tape; drops: Tape | null }>

for (const frame of FRAMES) {
  test(`${frame.width}x${frame.height}: at every release of every level's runs, the next bloom is on screen`, () => {
    const misses: string[] = []
    for (const level of LEVELS) {
      const t = tapes[String(level.index)]
      assert.ok(t)
      for (const tape of [t.finish, t.drops]) {
        if (!tape) continue
        const sim = new Sim(buildWorld(level.data), { respawn: true })
        for (const m of fly(sim, (i) => holdAt(tape, i), 120 * 120, frame)) misses.push(`${level.number} ${m}`)
      }
    }
    assert.deepEqual(misses, [])
  })

  test(`${frame.width}x${frame.height}: in endless, at every release, the next bloom is on screen`, () => {
    const misses: string[] = []
    for (const seed of [1, 2, 3, 4, 5]) {
      const grower = new EndlessGrower(seed)
      const sim = new Sim(emptyWorld(), { respawn: false, grower })
      for (const m of fly(sim, () => pilot(sim), 120 * 60, frame)) misses.push(`seed ${seed} ${m}`)
    }
    assert.deepEqual(misses, [])
  })
}
