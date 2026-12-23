// The swing itself: a hop, a catch, a pump, a sweet release, caps, puffs,
// brambles, the mist, a revive, and the solver's snapshot.

import assert from "node:assert/strict"
import { test } from "node:test"

import { pilot } from "./pilot.ts"
import { BOUNCE_MIN, HERO_R, MIST_Y, PUFF_HOLD, pickAnchor, RANGE, Sim, type SimEvent, segmentDistance, TICK_HZ, touchesThorn, WAKE } from "./sim.ts"
import { buildWorld, type LevelData, makeAnchor, makeThorn } from "./world.ts"

const course = (over: Partial<LevelData> = {}): LevelData => ({
  name: "test",
  anchors: [
    [5, 12],
    [13, 12],
    [21, 12],
    [29, 12],
  ],
  drops: [],
  perches: [[0, 6]],
  finish: [36, 10],
  ...over,
})

/** Step the sim `seconds` with the button as given, collecting events. */
function run(sim: Sim, seconds: number, hold: boolean | ((sim: Sim) => boolean)): SimEvent[] {
  const seen: SimEvent[] = []
  for (let i = 0; i < Math.round(seconds * TICK_HZ); i++) {
    sim.step(typeof hold === "function" ? hold(sim) : hold)
    seen.push(...sim.events)
  }
  return seen
}

const kinds = (events: SimEvent[]) => events.map((e) => e.k)

test("Bobbin waits on the perch until the button", () => {
  const sim = new Sim(buildWorld(course()), { respawn: true })
  run(sim, 1, false)
  assert.equal(sim.mode, "perch")
  assert.equal(sim.started, false)
  assert.equal(sim.seconds, 0)
})

test("a press hops and throws the vine to the bloom ahead", () => {
  const sim = new Sim(buildWorld(course()), { respawn: true })
  const events = run(sim, 0.05, true)
  assert.deepEqual(kinds(events).slice(0, 2), ["hop", "attach"])
  assert.equal(sim.mode, "swing")
  assert.equal(sim.anchor?.x, 5)
  assert.ok(sim.started)
})

test("on the vine Bobbin stays the vine's length from the bloom", () => {
  const sim = new Sim(buildWorld(course()), { respawn: true })
  run(sim, 1.2, true)
  assert.equal(sim.mode, "swing")
  const a = sim.anchor
  assert.ok(a)
  const d = Math.hypot(sim.x - a.x, sim.y - a.y)
  assert.ok(Math.abs(d - sim.len) < 0.05, `distance ${d} against length ${sim.len}`)
  assert.ok(sim.len <= RANGE)
})

test("holding through the low point pumps the swing: it rises higher each time", () => {
  const sim = new Sim(buildWorld(course({ anchors: [[5, 12]] })), { respawn: true })
  const highs: number[] = []
  let rising = false
  let lastY = sim.y
  for (let i = 0; i < 6 * TICK_HZ; i++) {
    sim.step(true)
    if (sim.y < lastY && rising) highs.push(lastY)
    rising = sim.y > lastY
    lastY = sim.y
  }
  assert.ok(highs.length >= 3, `swings ${highs.length}`)
  assert.ok((highs.at(-1) as number) > (highs[0] as number), `highs ${highs.map((h) => h.toFixed(2)).join(" ")}`)
})

test("letting go on the rise forward is a sweet release, with a push", () => {
  const sim = new Sim(buildWorld(course()), { respawn: true })
  // Swing until moving up and forward fast, then let go.
  let events: SimEvent[] = []
  for (let i = 0; i < 4 * TICK_HZ; i++) {
    const angle = (Math.atan2(sim.vy, sim.vx) * 180) / Math.PI
    const speed = Math.hypot(sim.vx, sim.vy)
    const go = sim.mode === "swing" && sim.t > 0.3 && angle > 20 && angle < 55 && speed > 8.5
    sim.step(!go)
    events = [...events, ...sim.events]
    if (go) break
  }
  const release = events.find((e): e is Extract<SimEvent, { k: "release" }> => e.k === "release")
  assert.ok(release, `events ${kinds(events).join(",")}`)
  assert.equal(release.sweet, true)
  assert.equal(sim.mode, "air")
  assert.equal(sim.sweets, 1)
})

test("the pilot flies an even course to the lantern without a fall", () => {
  const sim = new Sim(buildWorld(course()), { respawn: true })
  const events = run(sim, 20, () => pilot(sim))
  assert.equal(sim.mode, "done")
  assert.equal(sim.falls, 0)
  assert.ok(events.filter((e) => e.k === "attach").length >= 2)
  assert.ok(sim.seconds > 1 && sim.seconds < 15)
})

test("the vine catches the nearest bloom ahead, never one out of reach", () => {
  const near = makeAnchor(6, 10)
  const behind = makeAnchor(-4, 10)
  const far = makeAnchor(30, 10)
  assert.equal(pickAnchor([behind, near, far], 2, 6, null, 1), near)
  assert.equal(pickAnchor([far], 2, 6, null, 1), null)
  // A bloom just let go of gives way to another for a moment.
  const next = makeAnchor(9, 11)
  assert.equal(pickAnchor([near, next], 2, 6, near, 0.1), next)
  assert.equal(pickAnchor([near, next], 2, 6, near, 2), near)
  // A puff that blew away cannot be caught until it grows back.
  near.gone = 1
  assert.equal(pickAnchor([near], 2, 6, null, 1), null)
})

test("a cap bounces Bobbin back up", () => {
  const sim = new Sim(buildWorld(course({ anchors: [], caps: [[0, 1, 3]] })), { respawn: true })
  sim.placeAt(0, 5)
  sim.mode = "air"
  sim.started = true
  const events = run(sim, 1, false)
  const bounce = events.find((e) => e.k === "bounce")
  assert.ok(bounce, `events ${kinds(events).join(",")}`)
  assert.ok(sim.y > 2, "still above the cap")
  assert.notEqual(sim.mode, "popped")
  assert.ok(BOUNCE_MIN > 0)
})

test("a puff holds for a moment, then blows away and lets go", () => {
  const sim = new Sim(buildWorld(course({ anchors: [[5, 12, "puff"]] })), { respawn: true })
  const events = run(sim, PUFF_HOLD + 0.3, true)
  assert.ok(kinds(events).includes("attach"))
  assert.ok(kinds(events).includes("puff"))
  assert.equal(sim.mode, "air")
  assert.ok((sim.world.anchors[0]?.gone ?? 0) > 0)
})

test("a bramble pops Bobbin, and a level brings Bobbin back at the last perch", () => {
  const sim = new Sim(buildWorld(course({ anchors: [], perches: [[0, 6]] })), { respawn: true })
  sim.world.thorns.push(makeThorn(0.5, 8, 1))
  sim.placeAt(0.5, 10)
  sim.mode = "air"
  sim.started = true
  const events = run(sim, 2, false)
  const pop = events.find((e): e is Extract<SimEvent, { k: "pop" }> => e.k === "pop")
  assert.equal(pop?.why, "thorn")
  assert.ok(kinds(events).includes("respawn"))
  assert.equal(sim.mode, "perch")
  assert.equal(sim.falls, 1)
})

test("the mist pops Bobbin; endless stops at fallen and a revive floats Bobbin back up", () => {
  const sim = new Sim(buildWorld(course()), { respawn: false })
  run(sim, 0.4, true)
  sim.anchor = null
  sim.mode = "air"
  sim.x = 8
  sim.y = MIST_Y + HERO_R + 1
  sim.vx = 0
  sim.vy = -12
  const events = run(sim, 2, false)
  assert.ok(events.some((e) => e.k === "pop" && e.why === "mist"))
  assert.ok(kinds(events).includes("fallen"))
  assert.equal(sim.mode, "fallen")
  sim.revive()
  assert.equal(sim.mode, "perch")
  assert.ok(sim.y > 2)
  run(sim, 0.1, false)
  run(sim, 0.2, true)
  assert.equal(sim.mode, "swing")
})

test("moon drops sleep until Bobbin has swung a full moment on one vine; tapping never wakes it", () => {
  const world = () => buildWorld(course({ anchors: [[4, 12]], drops: [[14, 9]] }))
  const held = new Sim(world(), { respawn: true })
  const drop = held.world.drops[0]
  let on = 0
  for (let i = 0; i < 4 * TICK_HZ && !drop?.awake; i++) {
    held.step(true)
    on = held.mode === "swing" ? on + 1 : 0
  }
  assert.equal(drop?.awake, true)
  assert.ok(Math.abs(on / TICK_HZ - WAKE) < 0.05, `woken after ${on / TICK_HZ} s`)

  const tapped = new Sim(world(), { respawn: true })
  for (let i = 0; i < 30 * TICK_HZ; i++) tapped.step(i % 96 < 78)
  assert.ok(!tapped.world.drops[0]?.awake, "0.65 s at a time")

  const asleep = new Sim(buildWorld(course({ anchors: [], drops: [[0.2, 9]] })), { respawn: true })
  asleep.placeAt(0.2, 5)
  asleep.mode = "air"
  asleep.started = true
  asleep.vy = 12
  const events = run(asleep, 0.4, false)
  assert.ok(kinds(events).includes("doze") && !kinds(events).includes("drop"))
  assert.equal(asleep.dropsTaken, 0)
})

test("berries and moon drops are taken by flying through them", () => {
  const sim = new Sim(buildWorld(course({ anchors: [], berries: [[0.2, 7.5]], drops: [[0.2, 9]] })), { respawn: true })
  for (const d of sim.world.drops) d.awake = true
  sim.placeAt(0.2, 5)
  sim.mode = "air"
  sim.started = true
  sim.vy = 12
  const events = run(sim, 0.4, false)
  assert.ok(kinds(events).includes("berry"))
  assert.ok(kinds(events).includes("drop"))
  assert.equal(sim.berriesTaken, 1)
  assert.equal(sim.dropsTaken, 1)
})

test("a snapshot restores the exact run", () => {
  const a = new Sim(buildWorld(course({ anchors: [[5, 12], [13, 12, "puff"], [21, 12, "drift", 0, 2, 3, 0]] })), { respawn: true })
  run(a, 1.3, () => pilot(a))
  const snap = a.snapshot()
  const b = new Sim(buildWorld(course({ anchors: [[5, 12], [13, 12, "puff"], [21, 12, "drift", 0, 2, 3, 0]] })), { respawn: true })
  b.restore(snap)
  for (let i = 0; i < 2 * TICK_HZ; i++) {
    a.step(pilot(a))
    b.step(pilot(b))
  }
  assert.equal(b.x, a.x)
  assert.equal(b.y, a.y)
  assert.equal(b.mode, a.mode)
})

test("thorn touch and segment distance", () => {
  assert.equal(segmentDistance(0, 1, -1, 0, 1, 0), 1)
  assert.equal(segmentDistance(3, 0, -1, 0, 1, 0), 2)
  const ball = makeThorn(0, 0, 1)
  assert.ok(touchesThorn(ball, 1.5, 0, 0.6))
  assert.ok(!touchesThorn(ball, 2, 0, 0.6))
  const bar = makeThorn(0, 0, 0.5, 10, 0)
  assert.ok(touchesThorn(bar, 5, 1, 0.6))
  assert.ok(!touchesThorn(bar, 5, 2, 0.6))
})

test("what the garden did for a stuck child is still so when the level is gone on with", () => {
  const data = course({ thorns: [[9, 8, 2]] })
  const first = new Sim(buildWorld(data), { respawn: true })
  // A tap now and then: a hop, and down into the mist or the bramble.
  for (let i = 0; i < 120 * TICK_HZ && first.falls < 4; i++) first.step(i % 300 < 3)
  assert.ok(first.falls >= 4)
  assert.ok(first.helped.length > 0, "helped after the third fall")
  const next = new Sim(buildWorld(data), { respawn: true })
  next.resumeAt(first.perch, 0, 0, 0, first.stuck, first.helped)
  assert.equal(next.stuck, first.stuck)
  assert.deepEqual(next.world.thorns.map((t) => t.asleep), first.world.thorns.map((t) => t.asleep))
  assert.deepEqual(next.world.caps.map((c) => c.x), first.world.caps.map((c) => c.x))
})

test("holding on from rest grows a swing, wherever on the vine Bobbin hangs", () => {
  for (const off of [0, 0.4, 1.2, -1.2]) {
    const sim = new Sim(buildWorld(course()), { respawn: true })
    run(sim, 0.3, true)
    const a = sim.anchor
    assert.ok(a)
    sim.x = a.x + off
    sim.y = a.y - Math.sqrt(sim.len ** 2 - off ** 2)
    sim.vx = 0
    sim.vy = 0
    let fastest = 0
    for (let i = 0; i < 12 * TICK_HZ; i++) {
      sim.step(true)
      fastest = Math.max(fastest, Math.hypot(sim.vx, sim.vy))
    }
    assert.ok(fastest > 9, `from ${off}: ${fastest.toFixed(1)} m/s`)
  }
})

test("what a sleeping drop had been is kept: a level's drops of before are still a child's, awake or not", () => {
  const world = buildWorld(course({ anchors: [[4, 12]], drops: [[14, 9]] }))
  for (const d of world.drops) d.owned = true
  const sim = new Sim(world, { respawn: true })
  const events = run(sim, 2, true)
  assert.ok(!kinds(events).includes("wake"), "nothing wakes that is had")
  assert.equal(world.drops[0]?.owned, true)
})
