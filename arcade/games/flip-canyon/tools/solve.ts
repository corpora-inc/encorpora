#!/usr/bin/env node
// Prove levels finishable, and set the star times from what a child can do.
//
//     node tools/solve.ts            every level: print what its runs say
//     node tools/solve.ts 5 9        these levels only
//     node tools/solve.ts --write    also keep the proofs and the star times
//
// Two drivers play each level through the real physics (src/sim/driver.ts):
// one only holds gas, with the flip gates standing open; the other flips where a flip fits, its timing up to
// 90 ms off. Three stars is a time the flipping driver makes in one try of
// three or better. From level 4, two stars is a little under the gas-only
// time, so a flip or two earns it; before that, holding gas earns it.
//
// Every run is seeded, so the same commit always gives the same times.

import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { LEVELS, type LevelRef, trackOf } from "../src/levels.ts"
import { type Drive, drive } from "../src/sim/driver.ts"
import { TICK_HZ } from "../src/sim/sim.ts"
import { encodeTape, PHYSICS_VERSION } from "../src/sim/tape.ts"
import { VEHICLES, type Vehicle } from "../src/sim/vehicles.ts"
import { formatWorld } from "./format-levels.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const REPLAYS = join(HERE, "src", "levels", "replays.json")
const scout = VEHICLES[0] as Vehicle

/** Levels at the start where holding gas earns two stars. */
export const GENTLE = 3

const up = (s: number) => Math.ceil(s * 2) / 2
const down = (s: number) => Math.floor(s * 2) / 2

/** Three- and two-star seconds, from the gas-only time and the flipping driver's, fastest first. */
export function starTimes(number: number, gas: number, flips: readonly number[]): [number, number] {
  const usual = flips[Math.min(3, flips.length - 1)] as number
  // Two seconds or more between them, so that two stars is a place to stop on the way.
  const three = Math.min(up(usual + 0.3), number <= GENTLE ? down(gas - 0.6) : down(gas - 0.05) - 2)
  const two = number <= GENTLE ? Math.max(three + 3, Math.ceil(gas * 1.25)) : down(gas - 0.05)
  return [three, two]
}

function solve(level: LevelRef): { gas: Drive; best: Drive; stars: [number, number] } {
  const track = trackOf(level)
  const gas = drive(track, scout, { flips: false, openGates: true })
  if (!gas) throw new Error(`level ${level.number}: holding gas does not finish`)
  const runs: Drive[] = []
  const goal = level.number <= GENTLE ? down(gas.ticks / TICK_HZ - 0.6) : down(gas.ticks / TICK_HZ - 0.05) - 2
  // Eight tries; more, letting some jumps go by, only where none beats the gas-only driver by enough.
  for (let seed = 0; seed < 8 || (seed < 60 && (runs.length === 0 || Math.min(...runs.map((r) => r.ticks)) / TICK_HZ > goal)); seed++) {
    const run = drive(track, scout, { flips: true, error: seed === 0 ? 0 : 0.06, skip: seed < 8 ? 0 : 0.5, seed })
    if (run) runs.push(run)
  }
  runs.sort((a, b) => a.ticks - b.ticks)
  const best = runs[0]
  if (!best) throw new Error(`level ${level.number}: no flipping run finishes`)
  const stars = starTimes(level.number, gas.ticks / TICK_HZ, runs.map((r) => r.ticks / TICK_HZ))
  console.log(`level ${String(level.number).padStart(2)} ${level.data.name.padEnd(17)} gas ${(gas.ticks / TICK_HZ).toFixed(1)} s; flips ${(best.ticks / TICK_HZ).toFixed(1)} s with ${best.flips} (${runs.length} runs); stars [${stars.join(", ")}]`)
  if (best.ticks / TICK_HZ > stars[0]) throw new Error(`level ${level.number}: no run earns three stars`)
  // The proof that it can be finished in good time: gas alone at first; past the first flip gate, a child who tries a flip in one jump in three.
  let plain: Drive | null = track.flipGates.length === 0 ? gas : null
  // The quickest of eight such children, or the first of more to finish.
  for (let seed = 1; track.flipGates.length > 0 && seed < 40 && (seed <= 8 || !plain); seed++) {
    const run = drive(track, scout, { flips: true, error: 0.12, skip: 0.67, seed })
    if (run && (!plain || run.ticks < plain.ticks)) plain = run
  }
  return { gas: plain ?? best, best, stars }
}

function main(): void {
  const write = process.argv.includes("--write")
  const wanted = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number)
  const replays = JSON.parse(readFileSync(REPLAYS, "utf8")) as Record<string, unknown>
  const stars = new Map<number, [number, number]>()
  for (const level of LEVELS) {
    if (wanted.length > 0 && !wanted.includes(level.number)) continue
    const found = solve(level)
    stars.set(level.index, found.stars)
    replays[String(level.index)] = { physics: PHYSICS_VERSION, finish: encodeTape(found.gas.tape), three: encodeTape(found.best.tape) }
  }
  if (!write) return
  writeFileSync(REPLAYS, `${JSON.stringify(replays, null, 1)}\n`)
  for (const id of new Set(LEVELS.map((l) => l.worldData.id))) {
    const path = join(HERE, "src", "levels", `${id}.json`)
    const world = JSON.parse(readFileSync(path, "utf8"))
    for (const level of LEVELS) if (level.worldData.id === id && stars.has(level.index)) world.levels[level.slot].stars = stars.get(level.index)
    writeFileSync(path, formatWorld(world))
  }
}

if (import.meta.main) main()
