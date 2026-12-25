// A run is its inputs. Because the simulation is deterministic, a list of
// (how many ticks, which input) pairs replays the run exactly: that is how
// ghosts are kept (a few hundred bytes) and how every level is proven.
//
// Text form: each pair is count*4 + input in base 36, joined by ".".

import type { Track } from "./track.ts"
import type { Vehicle } from "./vehicles.ts"
import { createSim, type Sim, type SimOptions, step } from "./sim.ts"

/** Bump when the physics changes in a way that would replay old tapes differently. */
export const PHYSICS_VERSION = 8

export type Tape = readonly number[]

export function encodeTape(tape: Tape): string {
  const parts: string[] = []
  for (let i = 0; i + 1 < tape.length; i += 2) parts.push(((tape[i] as number) * 4 + (tape[i + 1] as number)).toString(36))
  return parts.join(".")
}

export function decodeTape(text: string): Tape | null {
  if (text === "") return []
  const tape: number[] = []
  for (const part of text.split(".")) {
    const value = Number.parseInt(part, 36)
    if (!Number.isFinite(value) || value < 4 || !/^[0-9a-z]+$/.test(part)) return null
    tape.push(Math.floor(value / 4), value % 4)
  }
  return tape
}

export class Recorder {
  private readonly pairs: number[] = []

  push(input: number): void {
    const n = this.pairs.length
    if (n >= 2 && this.pairs[n - 1] === input) this.pairs[n - 2] = (this.pairs[n - 2] as number) + 1
    else this.pairs.push(1, input)
  }

  get tape(): Tape {
    return this.pairs.slice()
  }

  get ticks(): number {
    let sum = 0
    for (let i = 0; i < this.pairs.length; i += 2) sum += this.pairs[i] as number
    return sum
  }
}

/** Reads a tape tick by tick; zero after its end. */
export class TapePlayer {
  private pair = 0
  private used = 0
  private readonly tape: Tape

  constructor(tape: Tape) {
    this.tape = tape
  }

  next(): number {
    while (this.pair < this.tape.length && this.used >= (this.tape[this.pair] as number)) {
      this.pair += 2
      this.used = 0
    }
    if (this.pair >= this.tape.length) return 0
    this.used += 1
    return this.tape[this.pair + 1] as number
  }
}

export type RunResult = { readonly status: Sim["status"]; readonly ticks: number; readonly sim: Sim }

/** Play a tape from the start until it finishes or crashes for good, or runs out. */
export function runTape(track: Track, vehicle: Vehicle, tape: Tape, options: SimOptions = {}, extraTicks = 240): RunResult {
  const sim = createSim(track, vehicle, options)
  const player = new TapePlayer(tape)
  let length = 0
  for (let i = 0; i < tape.length; i += 2) length += tape[i] as number
  const limit = length + extraTicks
  for (let i = 0; i < limit; i++) {
    const input = player.next()
    step(sim, input)
    sim.events.length = 0
    if (sim.status === "finished") break
    if (sim.status === "crashed" && sim.checkpoint < 0) break
  }
  return { status: sim.status, ticks: sim.status === "finished" ? sim.finishTick : sim.tick, sim }
}
