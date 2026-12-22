// The action sounds, all synthesized: no audio files. Pieces land with a
// wooden "tock", deeper for bigger pieces and never quite the same twice. A
// clear plays a run of notes, one per tile, outward from the piece; the run
// starts higher with each step of the swell and turns back at the top, so it
// never hammers one note. Each friend has a call of its own. The tide comes in
// on a conch. The kit owns the AudioContext: suspended while paused, while
// sound is off, and after time is up.
//
// Everything play does is told to the score first (`score.ts`, `music.ts`), which
// plays most of it in key; what it has no name for is played here.

import type { Score, ScoreActionKind, ScoreNow } from "./score.ts"

/** A major pentatonic over three octaves. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36]
const ROOT = 330 // E4

const hz = (step: number, root = ROOT) => root * 2 ** ((SCALE[Math.max(0, Math.min(SCALE.length - 1, step))] as number) / 12)

/** The highest step a run climbs to; past it the run turns back down, and up again. */
const RUN_TOP = 12
/** A run's nth step from a start: up to the top, then to and fro below it. */
export function runStep(start: number, n: number): number {
  const span = 5
  const over = start + n - RUN_TOP
  if (over <= 0) return start + n
  const turn = over % (span * 2)
  return RUN_TOP - (turn <= span ? turn : span * 2 - turn)
}

export class Sound {
  /** The music, once there is one: told every state and action. */
  score: Score | null = null
  private told = ""
  private lastWander = 0
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private dry: GainNode | null = null
  private wet: GainNode | null = null
  private noise: AudioBuffer | null = null
  private readonly context: () => AudioContext | null
  private readonly enabled: () => boolean

  constructor(context: () => AudioContext | null, enabled: () => boolean) {
    this.context = context
    this.enabled = enabled
  }

  private ready(): AudioContext | null {
    if (!this.enabled()) return null
    if (this.ctx) return this.ctx
    const ctx = this.context()
    if (!ctx) return null
    this.ctx = ctx
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -14
    compressor.ratio.value = 4
    const master = ctx.createGain()
    master.gain.value = 0.6
    master.connect(compressor).connect(ctx.destination)
    this.master = master
    const dry = ctx.createGain()
    dry.connect(master)
    const wet = ctx.createGain()
    wet.gain.value = 0.18
    const delay = ctx.createDelay(1)
    delay.delayTime.value = 0.19
    const feedback = ctx.createGain()
    feedback.gain.value = 0.28
    const tone = ctx.createBiquadFilter()
    tone.type = "lowpass"
    tone.frequency.value = 2400
    wet.connect(delay).connect(tone).connect(feedback).connect(delay)
    tone.connect(master)
    this.dry = dry
    this.wet = wet
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 7741
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0
      data[i] = (seed / 4294967296) * 2 - 1
    }
    this.noise = buffer
    return ctx
  }

  /** A marimba-like note: sine with a quick inharmonic partial, into the echo. */
  private mallet(freq: number, when = 0, length = 0.45, level = 0.22, echo = true): void {
    const ctx = this.ready()
    if (!ctx || !this.dry || !this.wet) return
    const t = ctx.currentTime + when
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + 0.005)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    const a = ctx.createOscillator()
    a.type = "sine"
    a.frequency.value = freq
    const b = ctx.createOscillator()
    b.type = "sine"
    b.frequency.value = freq * 3.98
    const bg = ctx.createGain()
    bg.gain.setValueAtTime(0.35, t)
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.08)
    a.connect(env)
    b.connect(bg).connect(env)
    env.connect(this.dry)
    if (echo) env.connect(this.wet)
    a.start(t)
    b.start(t)
    a.stop(t + length + 0.05)
    b.stop(t + 0.12)
  }

  private hiss(from: number, to: number, length: number, level: number, q = 1, when = 0): void {
    const ctx = this.ready()
    if (!ctx || !this.master || !this.noise) return
    const t = ctx.currentTime + when
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = "bandpass"
    filter.Q.value = q
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + Math.min(0.03, length / 3))
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    src.connect(filter).connect(env).connect(this.master)
    src.start(t, Math.random() * 0.5)
    src.stop(t + length + 0.05)
  }

  private slide(from: number, to: number, length: number, level: number, type: OscillatorType = "sine", when = 0): void {
    const ctx = this.ready()
    if (!ctx || !this.dry) return
    const t = ctx.currentTime + when
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + 0.008)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(env).connect(this.dry)
    osc.start(t)
    osc.stop(t + length + 0.05)
  }

  // ─── The score's seam ──────────────────────────────────────────────────────

  /** What play is like now. The score hears of it only when it changes. */
  now(state: ScoreNow): void {
    const key = `${state.state} ${state.look} ${state.swell} ${state.full} ${state.progress}`
    if (key === this.told) return
    this.told = key
    this.score?.state(state)
  }

  /** Tell the score; whether it plays this one itself. */
  private tell(kind: ScoreActionKind, weight: number, n = 0, high = 0): boolean {
    return this.score?.action({ kind, weight, n, high }) === true
  }

  /** A little off pitch, and never as the time before: what comes often is not a stamp. */
  private wander(share: number): number {
    let w = Math.random() * 2 - 1
    if (Math.abs(w - this.lastWander) < 0.3) w = w > 0 ? w - 0.6 : w + 0.6
    this.lastWander = w
    return 1 + w * share
  }

  // ─── The actions ───────────────────────────────────────────────────────────

  pickup(cells: number): void {
    if (this.tell("pickup", 0.1, cells)) return
    const w = this.wander(0.05)
    this.slide((420 + cells * 10) * w, (640 + cells * 20) * w, 0.07, 0.07, "triangle")
    this.hiss(1800 * w, 3200, 0.06, 0.03, 2)
  }

  /** A piece lands: a wooden tock, deeper the bigger it is. */
  place(cells: number, column = 0): void {
    if (this.tell("place", 0.25, cells, column)) return
    const w = this.wander(0.045)
    const low = (190 - Math.min(9, cells) * 9) * w
    this.slide(low * 1.6, low, 0.12, 0.3 * (2 - w))
    this.mallet(low * 4.1 * this.wander(0.03), 0, 0.09, 0.1, false)
    this.hiss(900 * w, 300, 0.1, 0.06, 1.2)
  }

  back(): void {
    if (this.tell("back", 0.1)) return
    const w = this.wander(0.05)
    this.slide(520 * w, 300 * w, 0.16, 0.08, "triangle")
  }

  /** One tile of a clear, i steps out from the piece. The run climbs with the swell. */
  burst(i: number, swell: number): void {
    const step = runStep(Math.max(0, swell - 1), Math.floor(i / 2))
    if (this.tell("tile", 0.2, i, step)) return
    this.mallet(hz(step), 0, 0.5, 0.14)
  }

  /** The wash of a clear: bigger for more lines at once. */
  wash(lines: number, swell: number): void {
    if (this.tell("splash", Math.min(1, 0.3 + lines * 0.15), lines)) return
    const w = this.wander(0.12)
    this.hiss(500 * w, 2400 * w, 0.35 + lines * 0.08, 0.07 + lines * 0.02, 0.8)
    if (lines >= 2) {
      const base = Math.min(8, swell + 3)
      ;[0, 2, 4].forEach((k, n) => {
        this.mallet(hz(base + k), 0.05 + n * 0.06, 0.8, 0.12)
      })
    }
  }

  /** The tide comes in, on the fifth and the tonic of the music's key: a conch, far off and then near, and the water behind it. */
  tide(): void {
    if (this.tell("tide", 0.7)) return
    const w = this.wander(0.02)
    for (const [f, level] of [[116.67, 0.2], [155.56, 0.13], [233.34, 0.07]] as const) this.horn(f * w, 1.5, level)
    this.hiss(260, 1700 * w, 1.1, 0.16, 0.6, 0.25)
    this.hiss(1700, 420, 0.9, 0.08, 0.7, 1.2)
  }

  /** A friend wakes: a yawn, and then its own call, three notes that are only its. */
  freed(who = 0): void {
    if (this.tell("freed", 0.6, who)) return
    const size = 1.25 - (who % 6) * 0.08 - Math.floor((who % 32) / 6) * 0.06
    this.slide(420 * size, 980 * size, 0.16, 0.1)
    const start = 5 + (who % 5)
    const turn = [[0, 2, 1], [0, 1, 3], [2, 0, 2], [1, 3, 0], [3, 1, 2]][Math.floor((who % 32) / 5) % 5] as number[]
    turn.forEach((k, n) => {
      this.mallet(hz(start + k), 0.16 + n * 0.09, 0.4, 0.1)
    })
  }

  bloom(): void {
    if (this.tell("bloom", 0.4)) return
    const s = 8 + Math.floor(Math.random() * 3)
    this.mallet(hz(s), 0, 0.9, 0.12)
    this.mallet(hz(s + 2), 0.07, 0.9, 0.1)
  }

  crack(): void {
    if (this.tell("crack", 0.3)) return
    const w = this.wander(0.1)
    this.hiss(3000 * w, 1200, 0.12, 0.1, 3)
    this.slide(300 * w, 160, 0.08, 0.08, "triangle")
  }

  kelp(): void {
    if (this.tell("kelp", 0.3)) return
    const w = this.wander(0.15)
    this.hiss(1200 * w, 3400 * w, 0.22, 0.07, 1.5)
  }

  puff(): void {
    if (this.tell("puff", 0.5)) return
    const w = this.wander(0.06)
    this.slide(160 * w, 420 * w, 0.25, 0.3)
    this.hiss(400, 3600, 0.4, 0.1, 0.6)
  }

  pearl(): void {
    if (this.tell("pearl", 0.35)) return
    const s = 10 + Math.floor(Math.random() * 2)
    this.mallet(hz(s), 0, 0.6, 0.1)
    this.mallet(hz(s + 2), 0.06, 0.6, 0.08)
  }

  /** The swell rose: a shimmer that climbs with it. */
  swell(level: number): void {
    if (this.tell("swell", 0.2 + level * 0.08, level)) return
    for (let k = 0; k < 3; k++) this.mallet(hz(Math.min(13, 3 + level + k)), k * 0.045, 0.3, 0.06)
  }

  deal(): void {
    if (this.tell("deal", 0.15)) return
    const w = this.wander(0.15)
    this.hiss(400 * w, 1400 * w, 0.3, 0.05, 0.9)
  }

  win(): void {
    if (this.tell("win", 1)) return
    const run = [[0, 2, 4, 5, 7, 9], [0, 4, 2, 5, 9, 7], [2, 0, 4, 7, 5, 9], [4, 5, 2, 7, 9, 10]][Math.floor(Math.random() * 4)] as number[]
    run.forEach((s, i) => {
      this.mallet(hz(s + 2), i * 0.085, 0.9, 0.16)
    })
    this.mallet(hz(10), 0.6, 1.4, 0.16)
  }

  over(): void {
    if (this.tell("stuck", 0.5)) return
    this.mallet(hz(4), 0, 0.6, 0.12)
    this.mallet(hz(2), 0.14, 0.8, 0.1)
  }

  shell(i: number): void {
    if (this.tell("shell", 0.4, i)) return
    this.mallet(hz(7 + i * 2), 0, 0.8, 0.16)
  }

  /** A goal met, a gift, something bought. */
  good(kind: "goal" | "gift" | "treasure" = "gift"): void {
    if (this.tell(kind, 0.7)) return
    const run = kind === "goal" ? [2, 5, 7] : kind === "treasure" ? [0, 2, 5, 4, 7] : [0, 4, 7, 10]
    run.forEach((s, i) => {
      this.mallet(hz(s), i * 0.08, 0.8, 0.15)
    })
  }

  soft(): void {
    if (this.tell("miss", 0.3)) return
    this.mallet(hz(4), 0, 0.6, 0.11)
    this.mallet(hz(5), 0.14, 0.7, 0.09)
  }

  hint(): void {
    if (this.tell("hint", 0.2)) return
    this.mallet(hz(9), 0, 0.4, 0.08)
    this.mallet(hz(11), 0.08, 0.5, 0.08)
  }

  undo(): void {
    if (this.tell("undo", 0.2)) return
    const w = this.wander(0.04)
    this.hiss(1600, 500, 0.22, 0.06, 1)
    this.slide(620 * w, 330 * w, 0.2, 0.08, "triangle")
  }

  /** A button. */
  click(): void {
    if (this.tell("tap", 0.05)) return
    const w = this.wander(0.06)
    this.slide(900 * w, 1200 * w, 0.05, 0.05, "triangle")
  }

  /** The piece in hand finds another place it fits. */
  aim(): void {
    if (this.tell("aim", 0.05)) return
    const w = this.wander(0.09)
    this.slide(700 * w, 860 * w, 0.035, 0.028, "triangle")
  }

  /** A blown shell: slow to speak, a little unsteady, bending up into its note. */
  private horn(freq: number, length: number, level: number): void {
    const ctx = this.ready()
    if (!ctx || !this.dry || !this.wet) return
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    osc.type = "sawtooth"
    osc.frequency.setValueAtTime(freq * 0.84, t)
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.35)
    const lip = ctx.createOscillator()
    lip.frequency.value = 4.6
    const depth = ctx.createGain()
    depth.gain.value = freq * 0.008
    lip.connect(depth).connect(osc.frequency)
    const tone = ctx.createBiquadFilter()
    tone.type = "lowpass"
    tone.frequency.setValueAtTime(freq * 1.5, t)
    tone.frequency.linearRampToValueAtTime(freq * 4, t + 0.5)
    tone.frequency.linearRampToValueAtTime(freq * 1.6, t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + 0.28)
    env.gain.setValueAtTime(level, t + length * 0.6)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(tone).connect(env)
    env.connect(this.dry)
    env.connect(this.wet)
    osc.start(t)
    lip.start(t)
    osc.stop(t + length + 0.05)
    lip.stop(t + length + 0.05)
  }
}
