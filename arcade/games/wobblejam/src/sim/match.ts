// A match: the round's state and one input source per critter.
//
// Every critter is driven the same way: once a tick its source is asked for
// an Input, with the state to read. The child's thumb is a source
// (`HeldInput`, fed by the screen). A bot is a source (bots.ts). A tape is a
// source (`TapeInput`, a recorded round played back). A player in another
// room would be one more: a source that hands over the inputs the network
// brought for this tick. The model cannot tell them apart, which is the
// point: see the README's "Playing with others, later".

import { IDLE, type Input, sanitize, type State, step, type Event, serialise, restore } from "./sim.ts"

export interface InputSource {
  /** This critter's input for the coming tick. Reads the state; never writes it. */
  next(state: Readonly<State>, id: number): Input
  /** What the source remembers, as plain data (a bot's grudges), for a saved match. */
  save(): unknown
}

/** The child's input: whatever the screen last set. */
export class HeldInput implements InputSource {
  input: Input = IDLE
  set(input: Input): void {
    this.input = input
  }
  next(): Input {
    return this.input
  }
  save(): unknown {
    return null
  }
}

/** Inputs as a list of runs: [ticks, x*64, y*64, charge] repeated. Small enough to keep or send. */
export type Tape = number[]

export class TapeRecorder {
  readonly tapes: Tape[]
  private readonly last: (Input | null)[]
  constructor(n: number) {
    this.tapes = Array.from({ length: n }, () => [])
    this.last = Array.from({ length: n }, () => null)
  }
  record(inputs: readonly Input[]): void {
    inputs.forEach((raw, i) => {
      const input = sanitize(raw)
      const tape = this.tapes[i] as Tape
      const last = this.last[i]
      if (last && last.x === input.x && last.y === input.y && last.charge === input.charge) {
        tape[tape.length - 4] = (tape[tape.length - 4] as number) + 1
      } else {
        tape.push(1, Math.round(input.x * 64), Math.round(input.y * 64), input.charge ? 1 : 0)
        this.last[i] = input
      }
    })
  }
}

export class TapeInput implements InputSource {
  private at = 0
  private left = 0
  private current: Input = IDLE
  private readonly tape: Tape
  constructor(tape: Tape) {
    this.tape = tape
  }
  next(): Input {
    if (this.left === 0 && this.at < this.tape.length) {
      const t = this.tape
      this.left = t[this.at] as number
      this.current = { x: (t[this.at + 1] as number) / 64, y: (t[this.at + 2] as number) / 64, charge: t[this.at + 3] === 1 }
      this.at += 4
    }
    if (this.left > 0) this.left -= 1
    else this.current = IDLE
    return this.current
  }
  save(): unknown {
    return { at: this.at, left: this.left }
  }
}

export class Match {
  state: State
  readonly sources: InputSource[]
  recorder: TapeRecorder | null = null
  constructor(state: State, sources: InputSource[]) {
    if (sources.length !== state.cs.length) throw new Error(`a match needs one input source per critter (${state.cs.length}), got ${sources.length}`)
    this.state = state
    this.sources = sources
  }
  /** One tick: ask every source, then step. */
  tick(): Event[] {
    const inputs = this.sources.map((s, id) => s.next(this.state, id))
    this.recorder?.record(inputs)
    return step(this.state, inputs)
  }
  record(): void {
    this.recorder = new TapeRecorder(this.state.cs.length)
  }
  /** The round and every source's memory, as text. */
  save(): string {
    return JSON.stringify({ state: JSON.parse(serialise(this.state)), sources: this.sources.map((s) => s.save()) })
  }
  static stateFrom(text: string): { state: State; sources: unknown[] } {
    const parsed = JSON.parse(text) as { state: unknown; sources: unknown[] }
    return { state: restore(JSON.stringify(parsed.state)), sources: parsed.sources }
  }
}
