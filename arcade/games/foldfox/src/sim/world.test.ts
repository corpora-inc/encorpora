// A run: teaching by play, power-ups, carrying on after a crash, the score.

import assert from "node:assert/strict"
import { test } from "node:test"

import { autopilot } from "./autopilot.ts"
import { type Action, HALF_D } from "./physics.ts"
import { BIOME_LEN } from "./track.ts"
import { FLY_Y, NEAR_BONUS, World, type WorldEvent } from "./world.ts"

const FRAME = 1 / 60
const ALL = ["jump", "slide", "lane"] as const

/** Frames until a condition, or a limit. The events seen on the way. */
function until(world: World, done: (w: World) => boolean, seconds = 60): WorldEvent[] {
  const seen: WorldEvent[] = []
  for (let i = 0; i < seconds * 60 && !done(world); i++) {
    world.update(FRAME)
    seen.push(...world.drain())
  }
  return seen
}

const frames = (world: World, seconds: number) => until(world, () => false, seconds)

test("a new player's first hedge: time eases to a stop where a jump works, and waits", () => {
  const world = new World({ seed: 1 })
  until(world, (w) => w.teaching !== null && w.timeScale === 0)
  assert.equal(world.teaching?.move, "jump")
  assert.equal(world.status, "running")
  const at = world.distance
  frames(world, 10)
  assert.equal(world.distance, at, "nothing moves while it waits")
  assert.equal(world.status, "running", "and nothing ends the run")
})

test("the wrong move does not count; the right one carries on and is learned", () => {
  const world = new World({ seed: 1 })
  until(world, (w) => w.teaching !== null && w.timeScale === 0)
  world.input("slide")
  frames(world, 1)
  assert.equal(world.teaching?.move, "jump", "still waiting for a jump")
  world.input("jump")
  const seen = frames(world, 2)
  assert.ok(seen.some((e) => e.type === "taught" && e.move === "jump"))
  assert.equal(world.status, "running")
  assert.ok(world.counts.hops >= 1, "the hedge was cleared")
  assert.ok(world.hasLearned("jump"))
})

test("the right move pressed as soon as the moment begins, even twice, waits for its spot and works", () => {
  for (const seed of [1, 2, 3]) {
    const world = new World({ seed })
    until(world, (w) => w.teaching !== null)
    const move = world.teaching?.move
    assert.ok(move === "jump" || move === "slide")
    world.input(move)
    world.input(move)
    const seen = frames(world, 3)
    assert.equal(world.status, "running", `seed ${seed}: an early ${move} still clears`)
    assert.ok(seen.some((e) => e.type === "taught" && e.move === move))
  }
})

test("every first move is taught in turn: jump, slide, a step aside", () => {
  const world = new World({ seed: 3 })
  const taught: string[] = []
  for (let i = 0; i < 6 && taught.length < 3; i++) {
    until(world, (w) => w.teaching !== null && w.timeScale === 0, 60)
    const t = world.teaching
    if (!t) break
    const action: Action = t.move === "jump" ? "jump" : t.move === "slide" ? "slide" : t.dir < 0 ? "left" : "right"
    world.input(action)
    for (const e of frames(world, 1.5)) if (e.type === "taught") taught.push(e.move)
  }
  assert.deepEqual(taught, ["jump", "slide", "lane"])
  assert.equal(world.status, "running")
})

test("a player who knows the moves is never slowed", () => {
  const world = new World({ seed: 1, learned: [...ALL] })
  let slowest = 1
  for (let i = 0; i < 60 * 20 && world.status === "running"; i++) {
    world.update(FRAME)
    slowest = Math.min(slowest, world.timeScale)
  }
  assert.equal(slowest, 1)
})

test("a jump pressed just before landing still happens", () => {
  const world = new World({ seed: 1, learned: [...ALL] })
  world.input("jump")
  // Most of the way through the jump.
  until(world, (w) => w.runner.vy < 0 && w.runner.y < 0.25)
  world.input("jump")
  const seen = frames(world, 0.3)
  assert.equal(seen.filter((e) => e.type === "jump").length, 1, "the held jump fired on landing")
})

test("score: metres and near misses times the rank's multiplier, ten a star", () => {
  const world = new World({ seed: 2, learned: [...ALL], multiplier: 3 })
  frames(world, 3)
  assert.equal(world.score, (Math.floor(world.distance) + world.counts.near * NEAR_BONUS) * 3 + world.counts.stars * 10)
  assert.ok(world.counts.stars > 0, "the runway's stars")
})

test("a near miss: slipping past a wall at the last moment pays a bonus", () => {
  const world = new World({ seed: 1, learned: [...ALL], multiplier: 2 })
  world.track.extend(600)
  const clear = (lane: number, z: number) => lane >= 0 && lane <= 2 && !world.track.near(z - 4, z + 4).some((o) => o.lane === lane)
  const wall = world.track.obstacles.find((o) => o.kind === "wall" && o.z > 80 && (clear(o.lane - 1, o.z) || clear(o.lane + 1, o.z)))
  assert.ok(wall)
  const side = clear(wall.lane - 1, wall.z) ? "left" : "right"
  const r = world.runner
  r.lane = wall.lane
  r.x = (wall.lane - 1) * 2
  r.z = wall.z - 20
  const seen: WorldEvent[] = []
  let moved = false
  while (r.z < wall.z + 6 && world.status === "running") {
    if (!moved && wall.z - (r.z + HALF_D) <= 1.5) {
      world.input(side)
      moved = true
    }
    world.update(FRAME)
    seen.push(...world.drain())
  }
  const near = seen.filter((e) => e.type === "near")
  assert.equal(near.length, 1, "one near miss")
  assert.deepEqual(near[0], { type: "near", bonus: NEAR_BONUS * 2 })
  assert.equal(world.counts.near, 1)
})

test("a pal piece: taken by touch, counted apart from stars, never pulled by the fan", () => {
  const world = new World({ seed: 6, learned: [...ALL] })
  world.track.extend(900)
  const pal = world.track.stars.find((s) => s.pal)
  assert.ok(pal, "a pal piece in the first land")
  const stars = world.counts.stars
  // Put the runner on it with a fan running: it is the touch that takes it.
  world.power.fan = 5
  world.runner.lane = pal.lane
  world.runner.x = (pal.lane - 1) * 2
  world.runner.z = pal.z - 6
  world.runner.y = pal.y - 0.6
  world.runner.grounded = false
  ;(world as unknown as { collect(): void }).collect()
  assert.equal(pal.taken, false, "the fan leaves it where it is")
  world.runner.z = pal.z
  ;(world as unknown as { collect(): void }).collect()
  assert.equal(pal.taken, true)
  assert.equal(world.counts.pals, 1)
  assert.ok(world.drain().some((e) => e.type === "pal"))
  assert.ok(world.counts.stars - stars < 20, "a pal is not a star")
})

test("a crash stops the run; carrying on breaks what it hit and gives a moment of safety", () => {
  const world = new World({ seed: 4, learned: [...ALL] })
  const seen = until(world, (w) => w.status === "crashed", 120)
  const crash = seen.find((e) => e.type === "crash")
  assert.ok(crash && crash.type === "crash")
  const at = world.distance
  frames(world, 2)
  assert.equal(world.distance, at, "a crashed run stays put")
  world.revive()
  assert.equal(world.status, "running")
  assert.ok(crash.obstacle.broken)
  assert.ok(world.ghost > 2)
  frames(world, 1.5)
  assert.equal(world.status, "running", "safe for a moment after")
  assert.deepEqual(world.revives.length, 1)
})

test("a paper-plane start flies over everything, lays stars in the sky, and lands safely", () => {
  const world = new World({ seed: 5, headStart: true, learned: [...ALL] })
  assert.ok(world.flying)
  frames(world, 1)
  assert.ok(world.runner.y > FLY_Y - 0.5)
  const sky = world.track.stars.filter((s) => s.y > FLY_Y)
  assert.ok(sky.length > 10, `${sky.length} sky stars`)
  const seen = until(world, (w) => !w.flying, 15)
  assert.ok(seen.some((e) => e.type === "power-end" && e.kind === "plane"))
  assert.equal(world.status, "running")
  assert.ok(world.ghost > 1, "a moment to land")
})

test("the crane's guard breaks one obstacle instead of ending the run", () => {
  const world = new World({ seed: 4, learned: [...ALL] })
  world.guard = true
  const seen = until(world, (w) => w.status === "crashed", 120)
  const guard = seen.find((e) => e.type === "guard")
  assert.ok(guard && guard.type === "guard")
  assert.ok(guard.obstacle.broken)
  assert.equal(world.guard, false)
})

test("gold doubles stars; the fan pulls them in", () => {
  const plain = new World({ seed: 6, learned: [...ALL] })
  frames(plain, 4)
  const gold = new World({ seed: 6, learned: [...ALL] })
  gold.power.gold = 100
  frames(gold, 4)
  assert.equal(gold.counts.stars, plain.counts.stars * 2)
  const fan = new World({ seed: 6, learned: [...ALL] })
  fan.input("left")
  fan.power.fan = 100
  const pulled = frames(fan, 4).filter((e) => e.type === "star" && e.pulled).length
  assert.ok(pulled > 0, "stars from another lane came to it")
})

test("a new land every 650 m", () => {
  const world = new World({ seed: 7, learned: [...ALL], invincible: true })
  const seen = until(world, (w) => w.distance > BIOME_LEN + 10, 200)
  const lands = seen.filter((e) => e.type === "biome")
  assert.equal(lands.length, 1)
  assert.equal(world.biomeIndex, 1)
})

test("the same seed and the same moves make the same run", () => {
  const play = () => {
    const world = new World({ seed: 8, learned: [...ALL] })
    for (let i = 0; i < 60 * 40 && world.status === "running"; i++) {
      const a = autopilot(world)
      if (a) world.input(a)
      world.update(FRAME)
    }
    return `${world.score}|${world.distance.toFixed(4)}|${world.counts.stars}`
  }
  assert.equal(play(), play())
})

test("the stress load cannot end, keeps every effect on, and starts deep in", () => {
  const world = new World({ seed: 99, stress: true, from: BIOME_LEN * 4 + 40 })
  assert.equal(world.biomeIndex, 4)
  for (let i = 0; i < 60 * 30; i++) {
    const a = autopilot(world)
    if (a) world.input(a)
    world.update(FRAME)
    world.drain()
  }
  assert.equal(world.status, "running")
  assert.ok(world.power.fan > 0 && world.power.gold > 0)
  assert.ok(world.speed > 18)
})
