#!/usr/bin/env node
// Prove levels finishable, and find what three stars takes.
//
//     node tools/solve.ts 5            level 5 (as a child counts them)
//     node tools/solve.ts 5 --stars    also set its star times from the runs found
//     node tools/solve.ts 5 --quick    a rough fast run only, for tuning a level; writes nothing
//
// Every result is a pure function of the level, its world and the physics:
// the searches are deterministic and the random changes are seeded, so the
// same commit always gives the same runs and the same star times.
//
// The work comes in stages, each cached in tools/.solve-cache/ under a hash of
// the level and PHYSICS_VERSION:
//
//   calm      holding gas, if that finishes (respawns allowed); otherwise a
//             beam search that leans toward plain gas.
//   beam      a beam search: decisions every 0.1 s among gas, coast and back,
//             each judged by holding gas (and coasting, and finishing a flip
//             begun) for a while after it. On a level with platforms, a
//             second beam also credits the ride time a boosted arrival saves;
//             the faster of the two goes on.
//   polish N  for seeds 1, 2 and 3: hundreds of small random changes to the
//             best run so far, kept when they make it faster.
//
// A run does the stages not yet cached, stopping between stages once it has
// worked for --budget seconds (default 150), so a shared build slot is held
// for minutes; run it again to go on. Budgets change how many runs it takes,
// never the result.
//
// Star times (see the README): three stars is the best of the seeded runs
// plus a third of the way back to the calm run, plus 0.3 s, rounded up to the
// half second, and always at least half a second faster than holding gas.
// Two stars is the calm run with a quarter to spare, and at least 3 s more.

import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { LEVELS, type LevelRef, trackOf } from "../src/levels.ts"
import { BACK, cloneSim, createSim, GAS, type Sim, step, TICK_HZ } from "../src/sim/sim.ts"
import { decodeTape, encodeTape, PHYSICS_VERSION, runTape, type Tape } from "../src/sim/tape.ts"
import { formatWorld } from "./format-levels.ts"
import { VEHICLES, type Vehicle } from "../src/sim/vehicles.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const REPLAYS = join(HERE, "src", "levels", "replays.json")

type Node = { sim: Sim; tape: number[]; score: number; gas: number; guided: boolean }

type Search = {
  /** Ticks per decision. */
  every: number
  actions: readonly number[]
  width: number
  /** Ticks of look-ahead: after each choice, hold gas this long and see where that leads. */
  lookahead: number
  /** Score per tick of gas so far, to prefer a plain driver. */
  gasBias: number
  maxSeconds: number
}

const POLISH_TRIES = 500
const SEEDS = [1, 2, 3]
const FAST: Search = { every: 12, actions: [GAS, 0, BACK], width: 24, lookahead: 160, gasBias: 0, maxSeconds: 90 }
const QUICK: Search = { every: 15, actions: [GAS, 0, BACK], width: 10, lookahead: 120, gasBias: 0, maxSeconds: 90 }
const CALM: Search = { every: 30, actions: [GAS, 0, BACK], width: 20, lookahead: 200, gasBias: 0.01, maxSeconds: 120 }
const CACHE = join(fileURLToPath(new URL(".", import.meta.url)), ".solve-cache")

function push(tape: number[], count: number, input: number): void {
  const n = tape.length
  if (n >= 2 && tape[n - 1] === input) tape[n - 2] = (tape[n - 2] as number) + count
  else tape.push(count, input)
}

type Found = { tape: Tape; ticks: number }

/**
 * How far along a run is, in metres: where the buggy is and how fast it goes,
 * less (when `rides`) every platform ride still ahead (its time left at its pace, at top
 * speed), so arriving at a platform boosting is worth what it saves.
 */
function progress(sim: Sim, rides: boolean): number {
  let score = sim.chassis.x + sim.chassis.vx * 0.2
  if (!rides) return score
  const movers = sim.track.movers
  for (let i = 0; i < movers.length; i++) {
    const m = movers[i] as (typeof movers)[number]
    const u = sim.movers[i] as number
    if (u >= 1 || sim.chassis.x > m.x + m.dx + m.width + 1) continue
    const left = u < 0 ? 1 : 1 - u
    const pace = u < 0 ? 1 : (sim.moverPace[i] as number)
    score -= (left * m.period * sim.vehicle.topSpeed) / pace
  }
  return score
}

/**
 * Where holding an input from here gets to in `ticks`: the search's sense of
 * what comes next. `air` is held instead while both wheels are off the
 * ground, so a stunt begun is judged as finished.
 */
function rollout(from: Sim, tape: readonly number[], ticks: number, input: number, found: { best: Found | null }, rides: boolean, air = input): number {
  const sim = cloneSim(from)
  for (let k = 0; k < ticks; k++) {
    const now = sim.wheelAir > 0 ? air : input
    if (now !== input) return rolloutMixed(sim, tape, k, ticks, input, air, found, rides)
    step(sim, input)
    sim.events.length = 0
    if (sim.status === "finished") {
      if (!found.best || sim.finishTick < found.best.ticks) {
        const whole = tape.slice()
        push(whole, k + 1, input)
        found.best = { tape: whole, ticks: sim.finishTick }
      }
      return 10_000 - sim.finishTick / TICK_HZ
    }
    if (sim.status === "crashed") return sim.chassis.x - (sim.checkpoint < 0 ? 1000 : 60)
  }
  return progress(sim, rides)
}

/** The rest of a rollout whose input changes in the air: its tape is spelled out tick by tick. */
function rolloutMixed(sim: Sim, tape: readonly number[], from: number, ticks: number, input: number, air: number, found: { best: Found | null }, rides: boolean): number {
  const whole = tape.slice()
  if (from > 0) push(whole, from, input)
  for (let k = from; k < ticks; k++) {
    const now = sim.wheelAir > 0 ? air : input
    push(whole, 1, now)
    step(sim, now)
    sim.events.length = 0
    if (sim.status === "finished") {
      if (!found.best || sim.finishTick < found.best.ticks) found.best = { tape: whole, ticks: sim.finishTick }
      return 10_000 - sim.finishTick / TICK_HZ
    }
    if (sim.status === "crashed") return sim.chassis.x - (sim.checkpoint < 0 ? 1000 : 60)
  }
  return progress(sim, rides)
}

/**
 * A beam search. With a guide (a run that finishes), the line that follows
 * it is always kept, so the search can only do better than the guide.
 */
function search(level: LevelRef, vehicle: Vehicle, how: Search, guide?: Found, rides = false): Found | null {
  const track = trackOf(level)
  const root = createSim(track, vehicle)
  const guideInputs = guide ? expand(guide.tape) : null
  let beam: Node[] = [{ sim: root, tape: [], score: 0, gas: 0, guided: guideInputs !== null }]
  const found: { best: Found | null } = { best: null }
  const maxTicks = how.maxSeconds * TICK_HZ
  for (let t = 0; t < maxTicks && beam.length > 0; t += how.every) {
    // Nothing still searching can beat a finish already in hand.
    if (found.best && t >= found.best.ticks) break
    const next: Node[] = []
    for (const node of beam) {
      // The first input has to be a press: the buggy waits until there is one.
      const actions: (number | "guide")[] = node.sim.status === "ready" ? [GAS] : [...how.actions]
      if (node.guided) actions.push("guide")
      for (const choice of actions) {
        const sim = cloneSim(node.sim)
        const tape = node.tape.slice()
        let gas = node.gas
        let dead = false
        for (let k = 0; k < how.every; k++) {
          const action = choice === "guide" ? ((guideInputs as number[])[t + k] ?? GAS) : choice
          push(tape, 1, action)
          step(sim, action)
          sim.events.length = 0
          if (action === GAS) gas += 1
          if (sim.status === "finished") break
          if (sim.status === "crashed" && sim.checkpoint < 0) {
            dead = true
            break
          }
        }
        if (dead) continue
        if (sim.status === "finished") {
          if (!found.best || sim.finishTick < found.best.ticks) found.best = { tape, ticks: sim.finishTick }
          continue
        }
        let ahead = Math.max(rollout(sim, tape, how.lookahead, GAS, found, rides), rollout(sim, tape, how.lookahead, 0, found, rides) - 2)
        // In the air, also judge leaning back until the wheels are down: a flip finished.
        if (sim.wheelAir > 0) ahead = Math.max(ahead, rollout(sim, tape, how.lookahead, GAS, found, rides, BACK))
        const score = (sim.status === "crashed" ? sim.chassis.x - 60 : ahead) + gas * how.gasBias
        next.push({ sim, tape, score, gas, guided: choice === "guide" })
      }
    }
    // Keep the best, but only a few per stretch of track, so the beam does not collapse onto one line.
    next.sort((a, b) => b.score - a.score)
    const kept: Node[] = []
    const perBucket = new Map<string, number>()
    for (const node of next) {
      const ch = node.sim.chassis
      const key = `${Math.round(ch.x / 0.5)}:${Math.round(ch.y / 1)}:${Math.round(Math.atan2(ch.s, ch.c) / 0.5)}:${Math.round(ch.vx / 2)}`
      const count = perBucket.get(key) ?? 0
      if (count >= 2) continue
      perBucket.set(key, count + 1)
      kept.push(node)
      if (kept.length >= how.width) break
    }
    const guided = next.find((n) => n.guided)
    if (guided && !kept.includes(guided)) kept.push(guided)
    beam = kept
    if (process.env.SOLVE_DEBUG && t % 120 === 0) console.log(t, beam.length, beam[0]?.score.toFixed(1), beam[0]?.sim.chassis.x.toFixed(1))
  }
  return found.best
}

/** The run, held to the end: gas the whole way. */
function holdGas(level: LevelRef, vehicle: Vehicle): Found | null {
  const sim = createSim(trackOf(level), vehicle)
  for (let k = 0; k < 120 * TICK_HZ; k++) {
    step(sim, GAS)
    sim.events.length = 0
    if (sim.status === "finished") return { tape: [k + 1, GAS], ticks: sim.finishTick }
    if (sim.status === "crashed" && sim.checkpoint < 0) return null
  }
  return null
}

/** Small changes to a run that finishes, kept when they make it faster. Seeded, so the same every time. */
function polish(level: LevelRef, vehicle: Vehicle, start: Found, tries: number, seedNumber: number): Found {
  const track = trackOf(level)
  let best = start
  let flat = expand(best.tape)
  let seed = (12345 + level.index * 7919 + seedNumber * 104729) % 2147483648
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  for (let i = 0; i < tries; i++) {
    const trial = flat.slice()
    const at = Math.floor(random() * Math.min(trial.length, best.ticks))
    const length = 6 + Math.floor(random() * 90)
    const input = [GAS, 0, BACK][Math.floor(random() * 3)] as number
    for (let k = at; k < Math.min(trial.length, at + length); k++) trial[k] = input
    if (trial[0] === 0) trial[0] = GAS
    const tape = compress(trial)
    const run = runTape(track, vehicle, tape)
    if (run.status === "finished" && run.ticks < best.ticks) {
      best = { tape: compress(trial.slice(0, run.ticks + 1)), ticks: run.ticks }
      flat = expand(best.tape)
    }
  }
  return best
}

function expand(tape: Tape): number[] {
  const out: number[] = []
  for (let i = 0; i + 1 < tape.length; i += 2) for (let k = 0; k < (tape[i] as number); k++) out.push(tape[i + 1] as number)
  return out
}

function compress(inputs: readonly number[]): number[] {
  const tape: number[] = []
  for (const input of inputs) push(tape, 1, input)
  return tape
}

type Replays = Record<string, { physics: number; finish: string; three: string; finishSeconds: number; threeSeconds: number }>

type Cache = { key: string; calm?: string; beam?: string | null; polish?: Record<string, string> }

/** What the level is, for the cache: change anything that shapes a run and the cache starts again. */
export function keyOf(level: LevelRef): string {
  // Not the star times: they come from the runs, and writing them must not undo the cache.
  const what = JSON.stringify({ physics: PHYSICS_VERSION, gravity: level.data.gravity ?? level.worldData.gravity, track: level.data.track, vehicle: VEHICLES[0] })
  return createHash("sha256").update(what).digest("hex").slice(0, 16)
}

function readCache(level: LevelRef): Cache {
  const path = join(CACHE, `${level.index}.json`)
  const key = keyOf(level)
  if (existsSync(path)) {
    const cache = JSON.parse(readFileSync(path, "utf8")) as Cache
    if (cache.key === key) return cache
  }
  return { key }
}

function writeCache(level: LevelRef, cache: Cache): void {
  mkdirSync(CACHE, { recursive: true })
  writeFileSync(join(CACHE, `${level.index}.json`), `${JSON.stringify(cache)}\n`)
}

function found(level: LevelRef, vehicle: Vehicle, text: string | null | undefined): Found | null {
  if (!text) return null
  const tape = decodeTape(text)
  if (!tape) return null
  const run = runTape(trackOf(level), vehicle, tape)
  return run.status === "finished" ? { tape, ticks: run.ticks } : null
}

/** The star times from the calm run and the best run. */
export function starTimes(calmS: number, fastS: number): [number, number] {
  const up = (s: number) => Math.ceil(s * 2) / 2
  const down = (s: number) => Math.floor(s * 2) / 2
  const three = Math.min(Math.max(up(fastS + (calmS - fastS) / 3 + 0.3), up(fastS + 0.3)), Math.max(down(calmS - 0.5), up(fastS + 0.3)))
  const two = Math.ceil(Math.max(three + 3, calmS * 1.25))
  return [three, two]
}

function main(): void {
  const args = process.argv.slice(2)
  const rewrite = args.includes("--stars")
  const quick = args.includes("--quick")
  const budgetAt = args.indexOf("--budget")
  const budget = budgetAt >= 0 ? Number(args[budgetAt + 1]) : 150
  const wanted = args.filter((a, i) => /^\d+$/.test(a) && args[i - 1] !== "--budget").map(Number)
  if (wanted.length !== 1) {
    console.error("solve one level at a time: node tools/solve.ts <level number> [--stars] [--quick] [--budget seconds]")
    process.exit(2)
  }
  const level = LEVELS.find((l) => l.number === wanted[0])
  if (!level) throw new Error(`no level ${wanted[0]}`)
  const vehicle = VEHICLES[0] as Vehicle
  const started = performance.now()
  const name = `level ${String(level.number).padStart(2)} ${level.data.name.padEnd(17)}`

  if (quick) {
    const calm = holdGas(level, vehicle) ?? search(level, vehicle, CALM)
    const fast = search(level, vehicle, QUICK, calm ?? undefined)
    const c = calm ? calm.ticks / TICK_HZ : Number.NaN
    const f = fast ? Math.min(fast.ticks, calm?.ticks ?? Number.POSITIVE_INFINITY) / TICK_HZ : Number.NaN
    console.log(`${name} calm ${c.toFixed(2)} s, quick ${f.toFixed(2)} s, ${(100 * (1 - f / c)).toFixed(0)}% faster  (${((performance.now() - started) / 1000).toFixed(1)} s)`)
    return
  }

  const cache = readCache(level)
  const spent = () => (performance.now() - started) / 1000
  const stop = () => {
    console.log(`${name} partly solved (${spent().toFixed(1)} s); run it again to go on`)
    process.exit(3)
  }
  if (cache.calm === undefined) {
    const calm = holdGas(level, vehicle) ?? search(level, vehicle, CALM)
    if (!calm) {
      console.log(`${name} NOT SOLVED: no calm run (${spent().toFixed(1)} s)`)
      process.exit(1)
    }
    cache.calm = encodeTape(calm.tape)
    writeCache(level, cache)
  }
  if (cache.beam === undefined) {
    if (spent() > budget) stop()
    const guide = found(level, vehicle, cache.calm) ?? undefined
    // Two beams where there are platforms: one judging by distance alone, one
    // also crediting the ride time a boosted arrival saves; the faster wins.
    let beam = search(level, vehicle, FAST, guide)
    if (trackOf(level).movers.length > 0) {
      const rides = search(level, vehicle, FAST, guide, true)
      if (rides && (!beam || rides.ticks < beam.ticks)) beam = rides
    }
    cache.beam = beam ? encodeTape(beam.tape) : null
    writeCache(level, cache)
  }
  const calm = found(level, vehicle, cache.calm) as Found
  const beam = found(level, vehicle, cache.beam)
  const start = beam && beam.ticks < calm.ticks ? beam : calm
  cache.polish ??= {}
  for (const seed of SEEDS) {
    if (cache.polish[seed] !== undefined) continue
    if (spent() > budget) stop()
    cache.polish[seed] = encodeTape(polish(level, vehicle, start, POLISH_TRIES, seed).tape)
    writeCache(level, cache)
  }
  const runs = SEEDS.map((seed) => found(level, vehicle, cache.polish?.[seed])).filter((f): f is Found => f !== null)
  const fast = [start, ...runs].sort((a, b) => a.ticks - b.ticks)[0] as Found
  const calmS = calm.ticks / TICK_HZ
  const fastS = fast.ticks / TICK_HZ
  const [three, two] = starTimes(calmS, fastS)
  console.log(
    `${name} calm ${calmS.toFixed(2)} s, fastest ${fastS.toFixed(2)} s (${(100 * (1 - fastS / calmS)).toFixed(0)}% faster)` +
      `  stars now [${level.data.stars.join(", ")}], from the runs [${three}, ${two}]  (${spent().toFixed(1)} s)`,
  )
  const replays = JSON.parse(readFileSync(REPLAYS, "utf8")) as Replays
  replays[String(level.index)] = {
    physics: PHYSICS_VERSION,
    finish: encodeTape(calm.tape),
    three: encodeTape(fast.tape),
    finishSeconds: Math.round(calmS * 100) / 100,
    threeSeconds: Math.round(fastS * 100) / 100,
  }
  const sorted = Object.fromEntries(Object.entries(replays).sort(([a], [b]) => Number(a) - Number(b)))
  writeFileSync(REPLAYS, `${JSON.stringify(sorted, null, 1)}\n`)
  if (rewrite) {
    const path = join(HERE, "src", "levels", `${level.worldData.id}.json`)
    const world = JSON.parse(readFileSync(path, "utf8"))
    world.levels[level.slot].stars = [three, two]
    writeFileSync(path, formatWorld(world))
  }
}

if (import.meta.main) main()
