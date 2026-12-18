#!/usr/bin/env node
// Prove levels finishable, and find what three stars takes.
//
//     node tools/solve.ts 5                   level 5 (as a child counts them), two minutes at most
//     node tools/solve.ts 5 --budget 60       one minute at most
//     node tools/solve.ts 5 --stars           also rewrite its star times from the runs found
//
// One level per run, with a time budget, so a shared machine's build slot is
// held for minutes, not an hour. Progress is kept: a replay already in
// replays.json that still finishes is the start of the next run, which
// polishes it further. Run it again to go faster; a level that will not
// solve in a few short runs wants a simpler level, not a longer run.
//
// For each level, two beam searches through the deterministic simulation:
//
//   three   decisions every 0.1 s among gas, coast and back; each choice is
//           judged by holding gas for a while after it (does it crash? how far
//           does it get?), and the best few dozen lines go on.
//   finish  a calmer driver: decisions every 0.25 s, leaning toward plain gas,
//           as a child might drive it.
//
// The runs are written to src/levels/replays.json, and the test suite replays
// every one: a level without a passing replay cannot ship.

import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { LEVELS, type LevelRef, trackOf } from "../src/levels.ts"
import { BACK, cloneSim, createSim, GAS, type Sim, step, TICK_HZ } from "../src/sim/sim.ts"
import { decodeTape, encodeTape, PHYSICS_VERSION, runTape, type Tape } from "../src/sim/tape.ts"
import { formatWorld } from "./format-levels.ts"
import { VEHICLES, type Vehicle } from "../src/sim/vehicles.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const REPLAYS = join(HERE, "src", "levels", "replays.json")

type Node = { sim: Sim; tape: number[]; score: number; gas: number }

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

const POLISH_TRIES = 700
const FAST: Search = { every: 12, actions: [GAS, 0, BACK], width: 40, lookahead: 200, gasBias: 0, maxSeconds: 90 }
const CALM: Search = { every: 30, actions: [GAS, 0, BACK], width: 20, lookahead: 200, gasBias: 0.01, maxSeconds: 120 }

function push(tape: number[], count: number, input: number): void {
  const n = tape.length
  if (n >= 2 && tape[n - 1] === input) tape[n - 2] = (tape[n - 2] as number) + count
  else tape.push(count, input)
}

type Found = { tape: Tape; ticks: number }

/** Where holding gas (or coasting) from here gets to in `ticks`: the search's sense of what comes next. */
function rollout(from: Sim, tape: readonly number[], ticks: number, input: number, found: { best: Found | null }): number {
  const sim = cloneSim(from)
  for (let k = 0; k < ticks; k++) {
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
  return sim.chassis.x + sim.chassis.vx * 0.2
}

function search(level: LevelRef, vehicle: Vehicle, how: Search, deadline: number): Found | null {
  const track = trackOf(level)
  const root = createSim(track, vehicle)
  let beam: Node[] = [{ sim: root, tape: [], score: 0, gas: 0 }]
  const found: { best: Found | null } = { best: null }
  const maxTicks = how.maxSeconds * TICK_HZ
  for (let t = 0; t < maxTicks && beam.length > 0 && performance.now() < deadline; t += how.every) {
    // Nothing still searching can beat a finish already in hand.
    if (found.best && t >= found.best.ticks) break
    const next: Node[] = []
    for (const node of beam) {
      // The first input has to be a press: the buggy waits until there is one.
      const actions = node.sim.status === "ready" ? [GAS] : how.actions
      for (const action of actions) {
        const sim = cloneSim(node.sim)
        const tape = node.tape.slice()
        let gas = node.gas
        let dead = false
        for (let k = 0; k < how.every; k++) {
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
        const ahead = Math.max(rollout(sim, tape, how.lookahead, GAS, found), rollout(sim, tape, how.lookahead, 0, found) - 2)
        const score = (sim.status === "crashed" ? sim.chassis.x - 60 : ahead) + gas * how.gasBias
        next.push({ sim, tape, score, gas })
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
function polish(level: LevelRef, vehicle: Vehicle, start: Found, tries: number, deadline: number): Found {
  const track = trackOf(level)
  let best = start
  let flat = expand(best.tape)
  let seed = 12345 + level.index * 7919
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  for (let i = 0; i < tries && performance.now() < deadline; i++) {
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

/** A kept replay that still finishes this level, as a Found. */
function kept(level: LevelRef, vehicle: Vehicle, text: string | undefined): Found | null {
  if (text === undefined) return null
  const tape = decodeTape(text)
  if (!tape) return null
  const run = runTape(trackOf(level), vehicle, tape)
  return run.status === "finished" ? { tape, ticks: run.ticks } : null
}

function main(): void {
  const args = process.argv.slice(2)
  const rewrite = args.includes("--stars")
  const budgetAt = args.indexOf("--budget")
  const budget = budgetAt >= 0 ? Number(args[budgetAt + 1]) : 120
  const wanted = args.filter((a, i) => /^\d+$/.test(a) && args[i - 1] !== "--budget").map(Number)
  if (wanted.length !== 1) {
    console.error("solve one level at a time: node tools/solve.ts <level number> [--stars] [--budget seconds]")
    process.exit(2)
  }
  const level = LEVELS.find((l) => l.number === wanted[0])
  if (!level) throw new Error(`no level ${wanted[0]}`)
  const replays = JSON.parse(readFileSync(REPLAYS, "utf8")) as Replays
  const vehicle = VEHICLES[0] as Vehicle
  const started = performance.now()
  const end = started + budget * 1000
  const before = replays[String(level.index)]
  const keptCalm = before?.physics === PHYSICS_VERSION ? kept(level, vehicle, before.finish) : null
  const keptFast = before?.physics === PHYSICS_VERSION ? kept(level, vehicle, before.three) : null

  // The calm run: holding gas if that finishes, else what was kept, else a calm search.
  const calm = holdGas(level, vehicle) ?? keptCalm ?? search(level, vehicle, CALM, started + budget * 400)
  // The fast run: a fine search on the first visit, then polishing whatever is best so far.
  const searched = keptFast ? null : search(level, vehicle, FAST, started + budget * 600)
  const seed = [keptFast, searched, calm].filter((f): f is Found => f !== null).sort((a, b) => a.ticks - b.ticks)[0] ?? null
  const fast = seed ? polish(level, vehicle, seed, POLISH_TRIES * 10, end) : null
  const ms = performance.now() - started
  if (!fast || !calm) {
    console.log(`level ${level.number} ${level.data.name}: NOT SOLVED (${(ms / 1000).toFixed(1)} s)`)
    process.exit(1)
  }
  // Check them through the same path the tests use.
  const fastRun = runTape(trackOf(level), vehicle, fast.tape)
  const calmRun = runTape(trackOf(level), vehicle, calm.tape)
  const fastS = fastRun.ticks / TICK_HZ
  const calmS = calmRun.ticks / TICK_HZ
  // Three stars: most of the way from a plain run to the best run found. Two: a calm run with room to spare.
  const three = Math.max(Math.ceil((fastS + 0.35 * (calmS - fastS) + 0.3) * 2) / 2, Math.ceil((fastS + 0.3) * 2) / 2)
  const two = Math.ceil(Math.max(three + 3, calmS * 1.25))
  console.log(
    `level ${String(level.number).padStart(2)} ${level.data.name.padEnd(20)} fastest ${fastS.toFixed(2)} s, calm ${calmS.toFixed(2)} s` +
      `  stars now [${level.data.stars.join(", ")}], suggested [${three}, ${two}]  (${(ms / 1000).toFixed(1)} s)` +
      (fastRun.status === "finished" && calmRun.status === "finished" ? "" : "  REPLAY MISMATCH"),
  )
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

main()
