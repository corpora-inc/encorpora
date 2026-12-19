#!/usr/bin/env node
// How long each level takes, three ways, through the real physics:
//
//   * solver: the quickest recorded finish (src/levels/replays.json);
//   * pilot:  the simple player behind the title screen: sharp, never late;
//   * steady: a child who plays well: the pilot's choices a sixth of a second
//             late, letting go a little early or late each swing. Five
//             seeds, the middle one.
//   * learner: a child still learning: the pilot's choices, but a quarter of
//             a second late and with a different idea each swing of when to
//             let go; falls and all (back to the last pad). Five seeds, the
//             middle one.
//   * rhythm: no timing at all: holds 0.65 s, lets go 0.35 s, over and over.
//
//     node tools/durations.ts

import { fileURLToPath } from "node:url"

import { LEVELS } from "../src/levels.ts"
import replays from "../src/levels/replays.json" with { type: "json" }
import { learner, pilot, steady } from "../src/sim/pilot.ts"
import { Sim, TICK_HZ } from "../src/sim/sim.ts"
import { replay, type Tape } from "../src/sim/tape.ts"
import { buildWorld, type LevelData } from "../src/sim/world.ts"

const LIMIT_S = 300

export type Durations = { solver: number | null; drops: number | null; pilot: number | null; steady: number | null; steadyFalls: number; learner: number | null; learnerFalls: number; rhythm: number | null; rhythmFalls: number; length: number }

function play(level: LevelData, press: (sim: Sim, tick: number) => boolean): { seconds: number | null; falls: number } {
  const sim = new Sim(buildWorld(level), { respawn: true })
  for (let i = 0; i < LIMIT_S * TICK_HZ; i++) {
    sim.step(press(sim, i))
    if (sim.mode === "done") return { seconds: i / TICK_HZ, falls: sim.falls }
  }
  return { seconds: null, falls: sim.falls }
}

/** Holds 0.65 s, lets go 0.35 s. */
export const rhythm = (_sim: Sim, tick: number) => tick % 120 < 78

export function durations(index: number): Durations {
  const level = (LEVELS[index] as (typeof LEVELS)[number]).data
  const tapes = (replays as Record<string, { finish: Tape; drops: Tape | null }>)[String(index)]
  const solver = tapes ? replay(level, tapes.finish) : null
  const drops = tapes?.drops ? replay(level, tapes.drops) : null
  const p = play(level, (sim) => pilot(sim))
  const r = play(level, rhythm)
  const middle = (who: (seed: number) => (sim: Sim, tick: number) => boolean) =>
    [1, 2, 3, 4, 5].map((seed) => play(level, who(seed))).sort((a, b) => (a.seconds ?? 1e9) - (b.seconds ?? 1e9))[2] as { seconds: number | null; falls: number }
  const st = middle(steady)
  const l = middle(learner)
  return {
    solver: solver?.finished ? solver.seconds : null,
    drops: drops?.finished ? drops.seconds : null,
    pilot: p.seconds,
    steady: st.seconds,
    steadyFalls: st.falls,
    learner: l.seconds,
    learnerFalls: l.falls,
    rhythm: r.seconds,
    rhythmFalls: r.falls,
    length: level.finish[0],
  }
}

function main(): void {
  const s = (n: number | null) => (n === null ? "   -  " : `${n.toFixed(1).padStart(5)}s`)
  console.log("level                    length  solver  drops   pilot   steady (falls)  learner (falls)  rhythm (falls)")
  for (const level of LEVELS) {
    const d = durations(level.index)
    console.log(`${String(level.number).padStart(2)} ${level.data.name.padEnd(18)} ${`${Math.round(d.length)} m`.padStart(7)}  ${s(d.solver)}  ${s(d.drops)}  ${s(d.pilot)}  ${s(d.steady)} (${String(d.steadyFalls).padStart(2)})   ${s(d.learner)} (${String(d.learnerFalls).padStart(2)})    ${s(d.rhythm)} (${d.rhythmFalls})`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
