// A run: teaching by play, power-ups, carrying on after a crash, the score.

import assert from "node:assert/strict"
import { test } from "node:test"

import { autopilot } from "./autopilot.ts"
import { type Action, HALF_D, type Obstacle } from "./physics.ts"
import { BIOME_LEN, type Form, FORMS } from "./track.ts"
import { CHAIN, FLY_Y, FOLDS, LONG_FROM, NEAR_BONUS, waysOf, World, type WorldEvent } from "./world.ts"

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

test("a new land every 400 m", () => {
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
  const world = new World({ seed: 99, stress: true, from: BIOME_LEN * 9 + 40 })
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

/** Run to a sheet, steering by the autopilot. */
function toSheet(form: Form, seed = 5): World {
  const world = new World({ seed, learned: [...ALL], forms: [form] })
  for (let i = 0; i < 60 * 60 && !world.folding; i++) {
    const a = autopilot(world)
    if (a) world.input(a)
    world.update(FRAME)
  }
  assert.equal(world.folding?.form, form)
  world.drain()
  return world
}

test("a sheet across the road waits to be folded: wrong swipes do nothing, the right ones make the shape", () => {
  for (const form of FORMS) {
    const world = toSheet(form)
    const at = world.distance
    frames(world, 20)
    assert.equal(world.distance, at, "no hurry")
    for (const want of world.folding?.ways ?? []) {
      for (const wrong of ["left", "right", "jump", "slide"] as const) if (wrong !== want) world.input(wrong)
      assert.equal(world.folding?.want, want)
      world.input(want)
    }
    assert.equal(world.folding, null)
    assert.equal(world.form, form)
    assert.equal(world.counts.folds, 1)
    const seen = frames(world, 0.5)
    assert.equal(world.status, "running")
    assert.ok(!seen.some((e) => e.type === "crash"))
  }
})

test("nobody can miss a sheet: it hangs across every lane", () => {
  for (const move of [null, "left", "right"] as const) {
    const world = new World({ seed: 3, learned: [...ALL], forms: ["plane"] })
    world.track.extend(400)
    const sheet = world.track.sheets[0]
    assert.ok(sheet)
    world.runner.z = sheet.z - 4
    if (move) world.input(move)
    frames(world, 0.6)
    assert.ok(world.folding, String(move))
  }
})

test("the boat sails through what is low, the hopper springs off anything, and either takes a knock for the runner", () => {
  const at = (form: "boat" | "hopper", kind: Obstacle["kind"], up: boolean) => {
    const world = new World({ seed: 1, learned: [...ALL] })
    world.track.extend(600)
    const o = world.track.obstacles.find((x) => x.kind === kind && x.z > 60)
    assert.ok(o, kind)
    world.power[form] = 5
    const r = world.runner
    r.lane = o.lane
    r.x = (o.lane - 1) * 2
    r.z = o.z - 1.2
    if (up) {
      r.y = 2
      r.grounded = false
    }
    return { world, seen: frames(world, 0.35) }
  }
  const boat = at("boat", "hedge", false)
  assert.ok(boat.seen.some((e) => e.type === "smash"))
  assert.ok(boat.world.power.boat > 0)
  const hopper = at("hopper", "wall", true)
  assert.ok(hopper.seen.some((e) => e.type === "boing"))
  const knock = at("boat", "wall", false)
  assert.equal(knock.world.status, "running")
  assert.equal(knock.world.power.boat, 0)
  assert.ok(knock.world.ghost > 0.5)
})

test("a hopper's leap clears the tallest wall", () => {
  const world = new World({ seed: 1, learned: [...ALL] })
  world.power.hopper = 9
  world.input("jump")
  let top = 0
  for (let i = 0; i < 90; i++) {
    world.update(FRAME)
    top = Math.max(top, world.runner.y)
  }
  assert.ok(top > 3.2, `${top.toFixed(2)} m`)
})

test("safety never runs out inside something", () => {
  let inside = 0
  for (let seed = 1; seed <= 150; seed++) {
    const world = new World({ seed, learned: [...ALL] })
    until(world, (w) => w.status === "crashed", 60)
    world.revive()
    until(world, (w) => w.ghost === 0, 12)
    frames(world, 0.1)
    if (world.status === "crashed") inside++
  }
  assert.equal(inside, 0)
})

test("a row of stars is one with no gap: a pause between begins it again", () => {
  const world = new World({ seed: 2, learned: [...ALL] })
  frames(world, 4)
  const first = world.counts.streak
  assert.ok(first > 5)
  frames(world, CHAIN + 0.2)
  world.track.stars.length = 0
  world.runner.z += 0
  world.track.stars.push({ z: world.runner.z + 1, lane: world.runner.lane, y: world.runner.y + 0.9, taken: false })
  frames(world, 0.05)
  assert.ok(world.counts.streak <= first + 1)
})

test("lands: the road begins where it is told, goes on in order, and comes round", () => {
  const world = new World({ seed: 7, learned: [...ALL], invincible: true, lands: [0, 1, 2, 3, 4, 5], startLand: 4 })
  assert.equal(world.biomeIndex, 4)
  const seen = until(world, (w) => w.counts.gates === 3, 300).filter((e) => e.type === "biome")
  assert.deepEqual(
    seen.map((e) => e.type === "biome" && e.index),
    [5, 0, 1],
  )
  assert.equal(world.counts.seen, 0b110011)
})

test("after the host's pause time comes back over most of a second", () => {
  const world = new World({ seed: 2, learned: [...ALL] })
  frames(world, 1)
  world.wake()
  const at = world.distance
  frames(world, 0.4)
  assert.ok(world.distance - at < world.speed * 0.25, "gently at first")
  frames(world, 1.6)
  assert.equal(world.timeScale, 1)
})

test("flying over walls and rolling things is not slipping past them", () => {
  const world = new World({ seed: 6, headStart: true, learned: [...ALL] })
  for (let i = 0; i < 60 * 7 && world.flying; i++) {
    if (i % 14 === 0) world.input(i % 28 === 0 ? "left" : "right")
    world.update(FRAME)
  }
  assert.equal(world.counts.near, 0)
  assert.equal(world.counts.carts, 0)
})

test("sheets fold in many ways, two swipes at first and three as well once a child has folded many", () => {
  const met = (folded: number) => {
    const ways = new Set<string>()
    for (const form of FORMS) for (let i = 0; i < 300; i++) ways.add(`${form}: ${waysOf({ z: 150 + i * 1.7, form, taken: false }, folded).join(" ")}`)
    return ways
  }
  const first = met(0)
  assert.ok([...first].every((w) => w.split(" ").length === 3), "a shape and two swipes")
  const count = (kind: "short" | "long") => FORMS.reduce((n, form) => n + FOLDS[form][kind].length, 0)
  assert.equal(first.size, count("short"))
  assert.equal(met(LONG_FROM).size, count("short") + count("long"))
  // No crease follows itself: each swipe is a new one to look for.
  for (const w of met(LONG_FROM)) {
    const ways = w.split(" ").slice(1)
    for (let i = 1; i < ways.length; i++) assert.notEqual(ways[i], ways[i - 1])
  }
})

test("the newest move wins: one that could not happen never comes back to undo it", () => {
  const edge = new World({ seed: 1, learned: [...ALL] })
  edge.input("right")
  frames(edge, 0.3)
  edge.input("right")
  edge.input("left")
  frames(edge, 0.5)
  assert.equal(edge.runner.lane, 1, "right at the edge, then left: it stays left")
  const air = new World({ seed: 1, learned: [...ALL] })
  air.input("jump")
  until(air, (w) => w.runner.vy < 0 && w.runner.y < 0.4)
  air.input("jump")
  air.input("slide")
  const seen = frames(air, 0.3)
  assert.equal(seen.filter((e) => e.type === "jump").length, 0, "the slide stands")
})

test("every press in a run gets an answer: at the road's edge, in the air, on a plane, in a lesson, at a sheet", () => {
  const cases: [string, World][] = []
  const put = (name: string, set: (w: World) => void, options: Partial<ConstructorParameters<typeof World>[0]> = {}) => {
    const world = new World({ seed: 1, learned: [...ALL], ...options })
    frames(world, 0.2)
    set(world)
    world.drain()
    cases.push([name, world])
  }
  for (const action of ["left", "right", "jump", "slide"] as const) {
    cases.length = 0
    put("running", () => {})
    put("left lane", (w) => { w.input("left"); frames(w, 0.3) })
    put("right lane", (w) => { w.input("right"); frames(w, 0.3) })
    put("rising", (w) => { w.input("jump"); frames(w, 0.1) })
    put("falling", (w) => { w.input("jump"); frames(w, 0.45) })
    put("sliding", (w) => { w.input("slide"); frames(w, 0.1) })
    put("flying", () => {}, { headStart: true })
    put("a lesson", (w) => { until(w, (x) => x.teaching !== null && x.timeScale === 0) }, { learned: [] })
    for (const form of FORMS) cases.push([`a sheet for a ${form}`, toSheet(form)])
    for (const [name, world] of cases) {
      world.input(action)
      // The early right move of a lesson waits for its spot: it is answered there.
      // A jump in the air is kept a moment, and answered on landing or when the moment has gone.
      const waits = name === "a lesson" || (action === "jump" && (name === "rising" || name === "falling"))
      const seen = [...world.drain(), ...(waits ? frames(world, 0.4) : [])]
      assert.ok(seen.some((e) => !["star", "land", "cleared"].includes(e.type)), `${action}, ${name}: nothing`)
    }
  }
})

test("every ring begins full and falls from the first moment", () => {
  const rings: [string, World, Form | "fan" | "gold"][] = []
  for (const form of FORMS) {
    for (const folded of [0, 200]) {
      const world = new World({ seed: 5, learned: [...ALL], forms: [form], folded })
      world.track.extend(400)
      for (let i = 0; i < 60 * 60 && !world.folding; i++) {
        const a = autopilot(world)
        if (a) world.input(a)
        world.update(FRAME)
      }
      while (world.folding) world.input(world.folding.want)
      rings.push([`${form} after ${folded}`, world, form])
    }
  }
  const start = new World({ seed: 5, headStart: true, learned: [...ALL] })
  rings.push(["a plane from a gift", start, "plane"])
  for (const [name, world, kind] of rings) {
    assert.equal(world.left(kind), 1, name)
    let last = 1
    for (let i = 0; i < 15; i++) {
      // Four frames at a time: a fold lets time go again gently.
      for (let k = 0; k < 4; k++) world.update(FRAME)
      const now = world.left(kind)
      assert.ok(now < last, `${name}: ${now} after ${last}`)
      last = now
    }
    assert.ok(last < 1, name)
  }
})

test("a press that moves the runner never sounds like one that does not", () => {
  const early = new World({ seed: 1, learned: [...ALL] })
  early.input("jump")
  until(early, (w) => w.runner.vy < 0 && w.runner.y < 0.3)
  early.drain()
  early.input("jump")
  const landed = frames(early, 0.4)
  assert.ok(landed.some((e) => e.type === "jump"))
  assert.ok(!landed.some((e) => e.type === "nudge"), "kept, and used")
  const dive = new World({ seed: 1, learned: [...ALL] })
  dive.input("jump")
  frames(dive, 0.2)
  dive.input("slide")
  const down = frames(dive, 0.3)
  assert.ok(down.some((e) => e.type === "dive") && !down.some((e) => e.type === "nudge"))
  const lost = new World({ seed: 1, learned: [...ALL] })
  lost.input("jump")
  frames(lost, 0.05)
  lost.input("jump")
  assert.equal(frames(lost, 0.4).filter((e) => e.type === "nudge").length, 1, "nothing came of it: one rustle")
})
