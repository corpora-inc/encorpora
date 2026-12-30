// The physics: deterministic, no energy from nowhere, no falling through the ground.

import assert from "node:assert/strict"
import { test } from "node:test"

import { BACK, cloneSim, createSim, GAS, type Input, leanCaught, type Sim, step, TICK_HZ } from "./sim.ts"
import { LEVELS, trackOf } from "../levels.ts"
import { decodeTape, encodeTape, Recorder, runTape } from "./tape.ts"
import { buildTrack, LIP_RUN, type LevelData, type WorldData } from "./track.ts"
import { VEHICLES, type Vehicle } from "./vehicles.ts"

const scout = VEHICLES[0] as Vehicle

const world = (gravity = 1): WorldData => ({ id: "canyon", name: "Test", look: "canyon", gravity, levels: [] })
const level = (track: LevelData["track"]): LevelData => ({ name: "Test", stars: [10, 20], track })

const state = (sim: Sim) => [sim.tick, sim.chassis.x, sim.chassis.y, sim.chassis.c, sim.chassis.s, sim.chassis.vx, sim.chassis.vy, sim.chassis.w, ...sim.wheels.flatMap((w) => [w.x, w.y, w.w])]

/** A busy input pattern: gas, coasting, leaning both ways. */
const pattern = (tick: number) => [GAS, GAS, GAS, 0, BACK, GAS, GAS | BACK, GAS][Math.floor(tick / 37) % 8] as number

test("the same inputs give the same run, bit for bit", () => {
  const track = buildTrack(level([["flat", 6], ["down", 20, 5], ["kicker", 8, 2, 26], ["gap", 18, -5, -20], ["down", 20, 5], ["bumps", 20, 0.8, 4], ["loop", 4], ["flat", 20], ["finish"]]), world())
  const a = createSim(track, scout)
  const b = createSim(track, scout)
  for (let t = 0; t < 12 * TICK_HZ; t++) {
    step(a, pattern(t))
    step(b, pattern(t))
  }
  assert.deepEqual(state(a), state(b))
})

test("a copy of a run goes on exactly as the run does", () => {
  const track = buildTrack(level([["flat", 6], ["down", 20, 5], ["kicker", 8, 2, 26], ["gap", 18, -5, -20], ["down", 20, 5], ["bridge", 12], ["flat", 20], ["finish"]]), world())
  const a = createSim(track, scout)
  for (let t = 0; t < 200; t++) step(a, pattern(t))
  const b = cloneSim(a)
  for (let t = 200; t < 1400; t++) {
    step(a, pattern(t))
    step(b, pattern(t))
  }
  assert.deepEqual(state(a), state(b))
})

test("a recorded tape replays to the same finish", () => {
  const track = buildTrack(level([["flat", 6], ["down", 20, 5], ["kicker", 8, 2, 26], ["gap", 18, -5, -20], ["down", 20, 5], ["flat", 30], ["finish"]]), world())
  const sim = createSim(track, scout)
  const recorder = new Recorder()
  for (let t = 0; t < 30 * TICK_HZ && sim.status !== "finished"; t++) {
    recorder.push(GAS)
    step(sim, GAS)
  }
  assert.equal(sim.status, "finished")
  const tape = decodeTape(encodeTape(recorder.tape))
  assert.ok(tape)
  const replay = runTape(track, scout, tape)
  assert.equal(replay.status, "finished")
  assert.equal(replay.ticks, sim.finishTick)
})

test("left alone on a slope, the buggy never gains energy", () => {
  const track = buildTrack(level([["flat", 4], ["down", 40, 12], ["flat", 20], ["up", 30, 6], ["flat", 40], ["finish"]]), world())
  const sim = createSim(track, scout)
  // Drive onto the slope, the last of it with gas just let go (it drives on for 0.6 s); then the motor is off.
  for (let t = 0; t < 0.8 * TICK_HZ; t++) step(sim, t < 0.2 * TICK_HZ ? GAS : 0)
  const v = scout
  const energy = () => {
    const ch = sim.chassis
    let e = 0.5 * v.chassisMass * (ch.vx * ch.vx + ch.vy * ch.vy) + 0.5 * v.chassisInertia * ch.w * ch.w + v.chassisMass * 20 * ch.y
    for (let i = 0; i < 2; i++) {
      const w = sim.wheels[i] as Sim["wheels"][number]
      const r = v.wheelRadius[i] as number
      e += 0.5 * v.wheelMass * (w.vx * w.vx + w.vy * w.vy) + 0.25 * v.wheelMass * r * r * w.w * w.w + v.wheelMass * 20 * w.y
    }
    return e
  }
  // Suspension springs store a little; allow for that, nothing more.
  const start = energy() + 2
  let most = Number.NEGATIVE_INFINITY
  for (let t = 0; t < 10 * TICK_HZ; t++) {
    step(sim, 0)
    most = Math.max(most, energy())
  }
  assert.ok(most <= start, `energy rose from ${start.toFixed(2)} to ${most.toFixed(2)}`)
  assert.ok(sim.chassis.x > 30, `it rolled down the hill (to ${sim.chassis.x.toFixed(1)} m)`)
})

test("a fall from high at full speed does not pass through thin ground", () => {
  // A long drop onto a flat landing: the wheels must stay above the ground line.
  const track = buildTrack(level([["flat", 4], ["down", 30, 10], ["kicker", 8, 3, 40], ["gap", 40, -40, 0], ["flat", 60], ["finish"]]), world())
  const sim = createSim(track, scout, { startBoost: 4 })
  let lowest = Number.POSITIVE_INFINITY
  let fastest = 0
  for (let t = 0; t < 12 * TICK_HZ && sim.status !== "finished"; t++) {
    step(sim, GAS)
    if (sim.chassis.x > 80) {
      for (const w of sim.wheels) lowest = Math.min(lowest, w.y)
      fastest = Math.max(fastest, Math.abs(sim.chassis.vy))
    }
  }
  const groundY = -10 + 3 - 40
  assert.ok(fastest > 25, `it came down fast (${fastest.toFixed(1)} m/s)`)
  assert.ok(lowest > groundY, `a wheel went to ${lowest.toFixed(2)}, below the ground at ${groundY}`)
})

test("gravity is per world: the moon is floatier", () => {
  const track = (g: number) => buildTrack(level([["flat", 4], ["down", 20, 5], ["kicker", 8, 2.5, 30], ["gap", 30, -8, -24], ["down", 40, 10], ["flat", 30], ["finish"]]), world(g))
  const airTime = (g: number) => {
    const sim = createSim(track(g), scout)
    let most = 0
    for (let t = 0; t < 15 * TICK_HZ && sim.status !== "finished"; t++) {
      step(sim, GAS)
      most = Math.max(most, sim.air)
    }
    return most
  }
  assert.ok(airTime(0.6) > airTime(1) * 1.15)
})

test("holding gas through the air does not flip the buggy; pressing again leans", () => {
  const track = buildTrack(level([["flat", 4], ["down", 20, 5], ["kicker", 8, 3, 34], ["gap", 30, -14, -30], ["down", 30, 10], ["flat", 30], ["finish"]]), world())
  const held = createSim(track, scout)
  for (let t = 0; t < 20 * TICK_HZ && held.status === "running" || held.status === "ready"; t++) step(held, GAS)
  assert.equal(held.status, "finished")
  assert.equal(held.stats.crashes, 0)

  // Release and press back in the air: a backflip.
  const flipper = createSim(track, scout)
  let flipped = false
  for (let t = 0; t < 20 * TICK_HZ && flipper.status !== "finished"; t++) {
    const airborne = flipper.wheelAir > 8
    step(flipper, airborne ? BACK : GAS)
    for (const e of flipper.events) if (e.kind === "stunt" && e.flips > 0) flipped = true
    flipper.events.length = 0
  }
  assert.ok(flipped || flipper.stats.crashes > 0, "leaning back in a long jump turns the buggy over")
})

test("a short landing rolls up over the lip or drops into the gap; it is never thrown back", () => {
  // Holding gas over a kicker at every speed from a crawl to flat out, onto
  // each kind of gap, in every buggy. Wherever a wheel first meets the
  // landing side: with the buggy's middle already past the foot of the lip it
  // must get over; short of that it may drop, but not be flung back.
  const kinds: [string, LevelData["track"]][] = [
    ["down", [["kicker", 8, 2, 26], ["gap", 15, -6, -24], ["down", 30, 6]]],
    ["level", [["kicker", 8, 2, 24], ["gap", 12, -2, 0], ["flat", 30]]],
    ["up", [["kicker", 8, 3, 30], ["gap", 10, 2, 0], ["flat", 30]]],
  ]
  let overs = 0
  for (const vehicle of VEHICLES) {
    for (const [kind, pieces] of kinds) {
      const track = buildTrack(level([["flat", 40], ...pieces, ["finish"]]), world())
      const kicker = pieces[0] as readonly [string, number, number]
      const gap = pieces[1] as readonly [string, number, number]
      const lipX = 40 + kicker[1] + gap[1]
      const lipY = kicker[2] + gap[2]
      for (let speed = 6; speed <= 24; speed += 1) {
        const sim = createSim(track, vehicle)
        step(sim, GAS)
        for (const b of [sim.chassis, ...sim.wheels]) {
          b.x += 34
          b.vx = speed
        }
        let metAt: number | null = null
        let back = 0
        let outcome = "none"
        for (let t = 0; t < 8 * TICK_HZ; t++) {
          step(sim, GAS)
          sim.events.length = 0
          const c = sim.chassis
          if (metAt === null) {
            for (let i = 0; i < 2; i++) {
              const w = sim.wheels[i] as Sim["wheels"][number]
              if (sim.touching & (i + 1) && w.x > lipX - LIP_RUN - 0.8 && w.x < lipX + 0.5) metAt = c.x
            }
          }
          if (metAt !== null) back = Math.max(back, metAt - c.x)
          if (c.x > lipX + 5) {
            outcome = "over"
            break
          }
          if (c.y < lipY - 6) {
            outcome = "dropped"
            break
          }
          if (sim.status !== "running") break
        }
        if (outcome === "over") overs++
        if (metAt === null) continue
        const what = `${vehicle.name}, ${kind} gap, ${speed} m/s`
        if (metAt > lipX - LIP_RUN) assert.notEqual(outcome, "dropped", `${what}: past the foot of the lip and still dropped`)
        assert.ok(back < 3, `${what}: thrown back ${back.toFixed(2)} m`)
      }
    }
  }
  assert.ok(overs > 150, `only ${overs} runs got over`)
})

test("one press of back is one flip, however long it is held; a second press is a second flip", () => {
  const track = buildTrack(level([["flat", 6], ["down", 30, 9], ["kicker", 9, 3, 34], ["gap", 40, -40, -40], ["down", 70, 24], ["flat", 30], ["finish"]]), world())
  for (const vehicle of VEHICLES) {
    const turns = (hands: (sim: Sim, ticks: number) => number) => {
      const sim = createSim(track, vehicle)
      let most = 0
      for (let t = 0; t < 20 * TICK_HZ && sim.status !== "finished"; t++) {
        step(sim, sim.wheelAir > 14 && sim.chassis.x > 44 ? GAS | hands(sim, sim.wheelAir - 15) : GAS)
        most = Math.max(most, sim.airTurn)
        if (sim.wheelAir > 0 && sim.chassis.x > 100) break
      }
      return Math.round(most / (Math.PI * 2))
    }
    for (const held of [100, 160, 400]) assert.equal(turns((_, ticks) => (ticks < held ? BACK : 0)), 1, `${vehicle.name}, held ${held} ticks`)
    assert.ok(turns((sim) => (leanCaught(sim) ? 0 : BACK)) >= 2, `${vehicle.name}, let go and pressed again`)
  }
})

test("with a flip made, a thumb that comes back to the gas before the landing upsets nothing", () => {
  const track = trackOf(LEVELS[0] as (typeof LEVELS)[number])
  for (const vehicle of VEHICLES) {
    const sim = createSim(track, vehicle)
    let made = false
    for (let t = 0; t < 30 * TICK_HZ && sim.stats.flips === 0 && sim.status !== "crashed"; t++) {
      made ||= leanCaught(sim)
      // One finger: off the gas, onto back, and to the gas again.
      const jump = sim.wheelAir > 14 && sim.chassis.x > 44
      step(sim, jump && !made ? BACK : GAS)
    }
    assert.equal(sim.stats.flips, 1, `${vehicle.name}: ${sim.status}`)
  }
})

test("gas let go for a moment still drives; let go for longer the buggy rolls, and back brakes at once", () => {
  const track = buildTrack(level([["flat", 200], ["finish"]]), world())
  const after = (input: Input, ticks: number) => {
    const sim = createSim(track, scout)
    for (let t = 0; t < 0.5 * TICK_HZ; t++) step(sim, GAS)
    for (let t = 0; t < ticks; t++) step(sim, input)
    return sim.chassis.vx
  }
  const moment = Math.round(0.4 * TICK_HZ)
  assert.equal(after(0, moment), after(GAS, moment))
  assert.ok(after(0, 1.5 * TICK_HZ) < after(GAS, 1.5 * TICK_HZ) - 1)
  assert.ok(after(BACK, moment) < after(0, moment) - 1)
})

test("a buggy set back at a flag waits there until it is told to go", () => {
  const sim = createSim(buildTrack(level([["flat", 20], ["checkpoint"], ["flat", 20], ["gap", 40, 0, 0], ["flat", 20], ["finish"]]), world()), scout)
  while (sim.status !== "crashed") step(sim, GAS)
  while (sim.status === "crashed") step(sim, 0)
  const from = sim.chassis.x
  for (let t = 0; t < TICK_HZ; t++) step(sim, 0)
  assert.ok(Math.abs(sim.chassis.x - from) < 0.05, `it drove ${(sim.chassis.x - from).toFixed(2)} m`)
})
