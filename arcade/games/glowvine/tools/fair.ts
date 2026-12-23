#!/usr/bin/env node
// Does timing the swing pay? Blind tapping, blind rhythms and holding on,
// against simulated children who watch: on every level (middle time of the
// runs; `-`: did not finish in the limit) and in Endless (middle distance).
//
//     node tools/fair.ts

import { fileURLToPath } from "node:url"

import { LEVELS } from "../src/levels.ts"
import { EndlessGrower, emptyWorld } from "../src/sim/endless.ts"
import { learner, steady, tapper, young } from "../src/sim/pilot.ts"
import { Sim, TICK_HZ } from "../src/sim/sim.ts"
import { buildWorld } from "../src/sim/world.ts"

export type Player = (seed: number) => (sim: Sim) => boolean

export const CHILDREN: Readonly<Record<string, Player>> = { steady, learner, young }
/** Taps [seconds held, seconds between], from a hammering finger to a slow blind beat. */
export const BLIND: readonly (readonly [number, number])[] = [
  [0.017, 0.12],
  [0.017, 0.18],
  [0.017, 0.25],
  [0.05, 0.2],
  [0.08, 0.25],
  [0.1, 0.3],
  [0.15, 0.4],
  [0.3, 0.45],
  [0.35, 0.5],
  [0.35, 0.8],
  [0.5, 0.8],
  [0.65, 1],
]

export type Flight = { readonly seconds: number | null; readonly falls: number }

export function flyLevel(index: number, press: (sim: Sim) => boolean, limit = 240): Flight {
  const sim = new Sim(buildWorld((LEVELS[index] as (typeof LEVELS)[number]).data), { respawn: true })
  for (let i = 0; i < limit * TICK_HZ; i++) {
    sim.step(press(sim))
    if (sim.mode === "done") return { seconds: i / TICK_HZ, falls: sim.falls }
  }
  return { seconds: null, falls: sim.falls }
}

/** The moon drops a flight takes. */
export function flyDrops(index: number, press: (sim: Sim) => boolean, limit = 200): number[] {
  const sim = new Sim(buildWorld((LEVELS[index] as (typeof LEVELS)[number]).data), { respawn: true })
  for (let i = 0; i < limit * TICK_HZ && sim.mode !== "done"; i++) sim.step(press(sim))
  return sim.world.drops.filter((d) => d.taken).map((d) => d.index)
}

export function flyEndless(seed: number, press: (sim: Sim) => boolean, limit = 240): number {
  const sim = new Sim(emptyWorld(), { respawn: false, grower: new EndlessGrower(seed) })
  for (let i = 0; i < limit * TICK_HZ && sim.mode !== "fallen"; i++) sim.step(press(sim))
  return Math.floor(sim.maxX)
}

export const middle = (list: readonly number[]): number => [...list].sort((a, b) => a - b)[list.length >> 1] as number

/** The middle time over seeds; a run that never finishes counts as endless. */
export function levelTime(index: number, who: Player, seeds = 5, limit = 240): { seconds: number; falls: number } {
  const runs = Array.from({ length: seeds }, (_, k) => flyLevel(index, who(k + 1), limit))
  return { seconds: middle(runs.map((r) => r.seconds ?? Number.POSITIVE_INFINITY)), falls: middle(runs.map((r) => r.falls)) }
}

export const endlessDistance = (who: Player, seeds = 21, limit = 240): number => middle(Array.from({ length: seeds }, (_, k) => flyEndless(k + 1, who(k + 1), limit)))

function main(): void {
  const cell = (s: number, falls: number) => `${Number.isFinite(s) ? `${s.toFixed(0)}s` : "-"}/${falls}`.padStart(8)
  const rows: [string, Player][] = [...Object.entries(CHILDREN), ...BLIND.map(([on, every]): [string, Player] => [`tap ${on}/${every}`, (seed) => tapper(on, every, seed)])]
  const from = Number(process.argv[2] ?? 1)
  const LIST = LEVELS.filter((l) => l.number >= from)
  console.log(`${"seconds/falls".padEnd(16)}${LIST.map((l) => String(l.number).padStart(8)).join("")}   endless`)
  for (const [name, who] of rows) {
    console.log(`${name.padEnd(16)}${LIST.map((l) => { const t = levelTime(l.index, who); return cell(t.seconds, t.falls) }).join("")}   ${endlessDistance(who)} m`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
