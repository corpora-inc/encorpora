// A run as the button's story: ticks held, ticks let go, held, let go...
// Replaying it through the same physics gives the same run, which is how
// the levels are proven (tools/solve.ts finds the runs, levels.test.ts replays them).

import { Sim, TICK_HZ } from "./sim.ts"
import { buildWorld, type LevelData } from "./world.ts"

/** Run lengths, starting with ticks held. */
export type Tape = readonly number[]

/** Whether the button is held at tick `i` of the tape (after it ends: not held). */
export function holdAt(tape: Tape, i: number): boolean {
  let t = 0
  for (let k = 0; k < tape.length; k++) {
    t += tape[k] as number
    if (i < t) return k % 2 === 0
  }
  return false
}

export type Replay = { readonly sim: Sim; readonly finished: boolean; readonly falls: number; readonly drops: number; readonly berries: number; readonly seconds: number }

/** Play a tape on a level from its start; then let go until the level ends or `extra` seconds pass. */
export function replay(level: LevelData, tape: Tape, extra = 6): Replay {
  const sim = new Sim(buildWorld(level), { respawn: true })
  let total = 0
  for (const n of tape) total += n
  const end = total + extra * TICK_HZ
  let k = 0
  let left = tape[0] ?? 0
  for (let i = 0; i < end && sim.mode !== "done"; i++) {
    while (left <= 0 && k < tape.length) {
      k += 1
      left = tape[k] ?? 0
    }
    const hold = k < tape.length && k % 2 === 0
    sim.step(hold)
    left -= 1
  }
  let drops = 0
  for (const d of sim.world.drops) if (d.taken) drops++
  return { sim, finished: sim.mode === "done", falls: sim.falls, drops, berries: sim.berriesTaken, seconds: sim.seconds }
}
