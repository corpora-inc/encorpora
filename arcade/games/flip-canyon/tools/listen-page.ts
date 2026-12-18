// Runs in a browser page (tools/listen.ts puts it there): the game's own Sound,
// driven by level 1 held on gas, rendered into an OfflineAudioContext, and
// measured. Frame by frame it does what the game does: Sound.frame for the
// beds and Sound.event for every one-shot.

import { Sound } from "../src/game/sound.ts"
import { LEVELS, trackOf } from "../src/levels.ts"
import { createSim, GAS, step, TICK_HZ } from "../src/sim/sim.ts"
import { VEHICLES } from "../src/sim/vehicles.ts"

const SECONDS = 10
const RATE = 44100
const FPS = 60

type Moment = { t: number; kind: string }

export type Listened = {
  seconds: number
  sampleRate: number
  peak: number
  peakDb: number
  clipped: number
  dc: number
  rmsDb: number
  /** Every 0.1 s, over a quarter second: the run's speed, whether both wheels were down, and the engine's cycle found in the audio (Hz). */
  windows: { t: number; speed: number; grounded: boolean; pitch: number | null; rmsDb: number }[]
  /** Measured pitch against speed, over the windows on the ground (in the air the wheels spin free, as an engine revs). */
  pitchSpeedCorrelation: number
  /** Each one-shot: loudness just after it against the 0.15 s before, overall and in 500 Hz to 4 kHz, above the engine. */
  stingers: { t: number; kind: string; riseDb: number; bandRiseDb: number }[]
  samples: Float32Array
}

/** An RBJ biquad over a whole signal: "low" or "band" (constant peak gain). */
function biquad(x: Float32Array, rate: number, kind: "low" | "band", f: number, q: number): Float32Array {
  const w = (2 * Math.PI * f) / rate
  const alpha = Math.sin(w) / (2 * q)
  const cos = Math.cos(w)
  let b0: number
  let b1: number
  let b2: number
  if (kind === "low") {
    b0 = (1 - cos) / 2
    b1 = 1 - cos
    b2 = (1 - cos) / 2
  } else {
    b0 = alpha
    b1 = 0
    b2 = -alpha
  }
  const a0 = 1 + alpha
  const a1 = -2 * cos
  const a2 = 1 - alpha
  const y = new Float32Array(x.length)
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < x.length; i++) {
    const x0 = x[i] as number
    const y0 = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
    y[i] = y0
    x2 = x1
    x1 = x0
    y2 = y1
    y1 = y0
  }
  return y
}

/**
 * The engine's cycle in a stretch of low-passed audio. The engine is a note,
 * the same an octave down, and a putt two octaves down, so its waveform
 * repeats once per putt: a quarter of the note's frequency, 8 to 70 Hz. The
 * shortest lag in that range whose autocorrelation is within a tenth of the
 * best, so a subharmonic never wins. Null if nothing periodic.
 */
function pitchOf(x: Float32Array, rate: number): number | null {
  const minLag = Math.floor(rate / 70)
  const maxLag = Math.floor(rate / 8)
  let energy = 0
  for (let i = 0; i < x.length; i++) energy += (x[i] as number) * (x[i] as number)
  if (energy < 1e-7) return null
  const r: number[] = []
  let best = 0
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0
    for (let i = 0; i + lag < x.length; i++) sum += (x[i] as number) * (x[i + lag] as number)
    const v = sum / energy
    r.push(v)
    if (v > best) best = v
  }
  if (best < 0.3) return null
  for (let k = 1; k + 1 < r.length; k++) {
    const v = r[k] as number
    if (v >= 0.9 * best && v >= (r[k - 1] as number) && v >= (r[k + 1] as number)) return rate / (minLag + k)
  }
  return null
}

const rms = (x: Float32Array, from: number, to: number) => {
  let sum = 0
  const a = Math.max(0, from)
  const b = Math.min(x.length, to)
  for (let i = a; i < b; i++) sum += (x[i] as number) * (x[i] as number)
  return Math.sqrt(sum / Math.max(1, b - a))
}
const db = (v: number) => 20 * Math.log10(Math.max(v, 1e-9))

function correlation(a: number[], b: number[]): number {
  const n = a.length
  const ma = a.reduce((s, v) => s + v, 0) / n
  const mb = b.reduce((s, v) => s + v, 0) / n
  let sab = 0
  let saa = 0
  let sbb = 0
  for (let i = 0; i < n; i++) {
    const da = (a[i] as number) - ma
    const dbb = (b[i] as number) - mb
    sab += da * dbb
    saa += da * da
    sbb += dbb * dbb
  }
  return sab / Math.sqrt(saa * sbb)
}

export async function listen(): Promise<Listened> {
  const ctx = new OfflineAudioContext(2, SECONDS * RATE, RATE)
  const sound = new Sound(() => ctx as unknown as AudioContext, () => true)
  const level = LEVELS[0]
  if (!level) throw new Error("no level 1")
  const sim = createSim(trackOf(level), VEHICLES[0] as (typeof VEHICLES)[number])
  const moments: Moment[] = []
  const speeds: { t: number; speed: number; grounded: boolean }[] = []
  const frames = SECONDS * FPS
  // Each frame: suspend the render there, step the run to that moment, drive the sound.
  for (let f = 0; f < frames; f++) {
    const at = f / FPS
    ctx.suspend(at).then(
      () => {
        const target = Math.round(at * TICK_HZ)
        while (sim.tick < target && sim.status !== "finished") {
          step(sim, GAS)
          for (const event of sim.events) {
            sound.event(event)
            if (event.kind !== "land" || event.air > 0.25) moments.push({ t: at, kind: event.kind })
          }
          sim.events.length = 0
        }
        sound.frame(sim, GAS)
        const ch = sim.chassis
        speeds.push({ t: at, speed: Math.sqrt(ch.vx * ch.vx + ch.vy * ch.vy), grounded: (sim.touching & 3) === 3 })
        void ctx.resume()
      },
      (error: unknown) => console.error("[listen] could not suspend the render", error),
    )
  }
  const buffer = await ctx.startRendering()
  const left = buffer.getChannelData(0)
  const right = buffer.getChannelData(1)
  const mono = new Float32Array(left.length)
  let peak = 0
  let clipped = 0
  let sum = 0
  for (let i = 0; i < left.length; i++) {
    const l = left[i] as number
    const r = right[i] as number
    mono[i] = (l + r) / 2
    peak = Math.max(peak, Math.abs(l), Math.abs(r))
    if (Math.abs(l) >= 1 || Math.abs(r) >= 1) clipped++
    sum += l + r
  }
  const low = biquad(biquad(mono, RATE, "low", 300, 0.7), RATE, "low", 300, 0.7)
  const band = biquad(biquad(mono, RATE, "band", 1400, 0.5), RATE, "band", 1400, 0.5)
  const windows: Listened["windows"] = []
  const hop = Math.round(RATE * 0.1)
  // Windows a quarter second long (two of the slowest cycles), every 0.1 s.
  const long = Math.round(RATE * 0.25)
  for (let i = 0; i + long <= mono.length; i += hop) {
    const t = i / RATE
    const inside = speeds.filter((s) => s.t >= t && s.t < t + 0.25)
    const speed = inside.reduce((sum, s) => sum + s.speed, 0) / Math.max(1, inside.length)
    const grounded = inside.length > 0 && inside.every((s) => s.grounded)
    windows.push({ t, speed, grounded, pitch: pitchOf(low.subarray(i, i + long), RATE), rmsDb: db(rms(mono, i, i + hop)) })
  }
  const pitched = windows.filter((w) => w.pitch !== null && w.grounded && w.t > 0.5)
  const span = Math.round(RATE * 0.15)
  const stingers = moments.map((m) => {
    const i = Math.round(m.t * RATE)
    return {
      t: m.t,
      kind: m.kind,
      riseDb: db(rms(mono, i, i + span)) - db(rms(mono, i - span, i)),
      bandRiseDb: db(rms(band, i, i + span)) - db(rms(band, i - span, i)),
    }
  })
  return {
    seconds: SECONDS,
    sampleRate: RATE,
    peak,
    peakDb: db(peak),
    clipped,
    dc: sum / (2 * left.length),
    rmsDb: db(rms(mono, 0, mono.length)),
    windows,
    pitchSpeedCorrelation: correlation(
      pitched.map((w) => w.speed),
      pitched.map((w) => w.pitch as number),
    ),
    stingers,
    samples: mono,
  }
}
