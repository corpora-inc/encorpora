// The solver: the same seed plays the same jar, and a long run in every jar
// keeps every creature inside the glass, out of its neighbours, finite, and
// still once it settles.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Game } from "./game.ts"
import { type Jar, JARS, jarById } from "./jars.ts"
import { radiusOf } from "./kinds.ts"
import { type Body, Physics, SUBSTEPS, TICK_HZ } from "./physics.ts"
import { Pilot, type Style } from "./pilot.ts"

const DT = 1 / 60

function play(jar: Jar, style: Style, seed: number, seconds: number, each?: (game: Game) => void): Game {
  const game = new Game({ jar, seed })
  const pilot = new Pilot(style, seed * 7 + 1)
  while (!game.over && game.seconds < seconds) {
    pilot.play(game, DT)
    game.update(DT)
    game.events.length = 0
    each?.(game)
  }
  return game
}

/** The worst a body sits in a wall, and two bodies in each other: any, and at rest. */
function worst(game: Game): { wall: number; overlap: number; resting: number } {
  let wall = 0
  let overlap = 0
  let resting = 0
  const bodies = game.phys.bodies.filter((b) => !b.dead && b.y - b.r > 0)
  for (const b of bodies) {
    for (const p of game.jar.planes) wall = Math.max(wall, -(p.nx * b.x + p.ny * b.y - p.d - b.r))
  }
  const still = (b: Body) => Math.abs(b.vx) + Math.abs(b.vy) < 0.5
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i]
      const c = bodies[j]
      if (!a || !c) continue
      // A growing creature is still reaching its size: measure only the settled.
      if (a.r < a.target - 1e-3 || c.r < c.target - 1e-3) continue
      const depth = a.r + c.r - Math.hypot(a.x - c.x, a.y - c.y)
      overlap = Math.max(overlap, depth)
      if (still(a) && still(c)) resting = Math.max(resting, depth)
    }
  }
  return { wall, overlap, resting }
}

const fingerprint = (game: Game) =>
  game.phys.bodies
    .map((b) => `${b.id}:${b.tier}:${b.x.toFixed(9)}:${b.y.toFixed(9)}`)
    .join("|")
    .concat(`#${game.stats.score}`)

test("the same seed plays the same jar to the last digit", () => {
  for (const jar of JARS) {
    const a = play(jar, "careful", 3, 40)
    const b = play(jar, "careful", 3, 40)
    assert.equal(fingerprint(a), fingerprint(b), jar.id)
    assert.ok(a.stats.drops > 20, `${jar.id}: the pilot played`)
  }
})

for (const jar of JARS) {
  test(`${jar.name}: a long run keeps every creature in the glass and out of its neighbours`, () => {
    let wall = 0
    let overlap = 0
    let resting = 0
    let finite = true
    let fast = 0
    for (const seed of [1, 2]) {
      play(jar, "clumsy", seed, 150, (game) => {
        if (game.tick % 6 !== 0) return
        const w = worst(game)
        wall = Math.max(wall, w.wall)
        overlap = Math.max(overlap, w.overlap)
        resting = Math.max(resting, w.resting)
        for (const b of game.phys.bodies) {
          if (!Number.isFinite(b.x + b.y + b.vx + b.vy)) finite = false
          fast = Math.max(fast, Math.hypot(b.vx, b.vy))
        }
      })
    }
    assert.ok(finite, "every number finite")
    // Inside the glass to a hair: never through it, never stuck in it.
    assert.ok(wall < 0.02, `deepest in a wall ${wall.toFixed(4)}`)
    // Pressed together under a full jar, never through each other; at rest, a hair at most.
    assert.ok(overlap < 0.2, `deepest overlap ${overlap.toFixed(4)}`)
    assert.ok(resting < 0.05, `deepest overlap at rest ${resting.toFixed(4)}`)
    // No tunnelling: in one substep nothing moves more than a quarter of the smallest creature.
    const stepMove = fast / (TICK_HZ * SUBSTEPS)
    assert.ok(stepMove < radiusOf(0) / 4, `fastest ${fast.toFixed(1)} units a second, ${stepMove.toFixed(3)} a substep`)
  })
}

test("a settled pile is still: nothing creeps, nothing jitters", () => {
  for (const id of ["pantry", "moon", "storm"] as const) {
    const game = new Game({ jar: jarById(id), seed: 5, twist: { fill: 30 } })
    for (let i = 0; i < TICK_HZ * 3; i++) game.step()
    const before = game.phys.bodies.map((b) => [b.x, b.y] as const)
    for (let i = 0; i < TICK_HZ * 3; i++) game.step()
    let moved = 0
    game.phys.bodies.forEach((b, i) => {
      const [x, y] = before[i] ?? [b.x, b.y]
      moved = Math.max(moved, Math.hypot(b.x - x, b.y - y))
    })
    assert.ok(moved < 0.005, `${id}: moved ${moved.toFixed(5)} in three seconds at rest`)
    assert.ok(
      game.phys.bodies.every((b) => b.asleep),
      `${id}: the pile sleeps`,
    )
  }
})

test("a small creature dropped at full speed onto a big one does not pass through it", () => {
  const jar = jarById("pantry")
  const phys = new Physics(jar)
  const big = phys.add(8, jar.width / 2, jar.depth - radiusOf(8), radiusOf(8))
  const small = phys.add(0, jar.width / 2, 0, radiusOf(0), 0, 60)
  for (let i = 0; i < TICK_HZ; i++) phys.step()
  assert.ok(small.y < big.y, "it lands on top")
  assert.ok(Math.hypot(small.x - big.x, small.y - big.y) > small.r + big.r - 0.05)
})

test("a creature dropped down the side of the glass never ends up outside it", () => {
  for (const jar of JARS) {
    const phys = new Physics(jar)
    for (let i = 0; i < 30; i++) phys.add(i % 4, 0.3 + (i % 2) * (jar.width - 0.6), -1 - i * 0.6, radiusOf(i % 4), (i % 2 ? 1 : -1) * 30, 30)
    for (let i = 0; i < TICK_HZ * 4; i++) phys.step()
    for (const b of phys.bodies) {
      for (const p of jar.planes) assert.ok(p.nx * b.x + p.ny * b.y - p.d - b.r > -0.02, `${jar.id}: body ${b.id} in the glass`)
    }
  }
})
