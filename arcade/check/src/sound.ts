// What a recording sounds like, in numbers: laid out on one timeline, written
// as a WAV, measured for loudness, clipping and silence, and reduced to a
// fingerprint two games can be compared by. Pure: no browser and no files.

import type { Block, Taken } from "./recorder.ts"

/** Two channels, -1 to 1, at one rate. Sample 0 is at `startedAt`. */
export type Recording = {
  readonly rate: number
  readonly startedAt: number
  readonly left: Float32Array
  readonly right: Float32Array
  readonly peak: number
  readonly clipped: number
  readonly lost: number
}

/** A stretch of time, in milliseconds as Date.now(). */
export type Span = { readonly from: number; readonly to: number }

/** Quieter than this over a tenth of a second is silence. */
const SILENT_DB = -60
export const MEL_BANDS = 26

const toDb = (power: number) => (power > 0 ? 10 * Math.log10(power) : Number.NEGATIVE_INFINITY)
const round = (value: number, places = 2) => (Number.isFinite(value) ? Number(value.toFixed(places)) : value < 0 ? -120 : 0)
const mean = (values: readonly number[]) => (values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length)
const deviation = (values: readonly number[]) => {
  const middle = mean(values)
  return Math.sqrt(mean(values.map((value) => (value - middle) ** 2)))
}

/** Lay every block out where it sounded, all contexts mixed, silence where nothing was sent. */
export function assemble(takes: readonly Taken[], span: Span): Recording {
  const blocks = takes.flatMap((take) => take.blocks)
  const rate = blocks[0]?.rate ?? 48_000
  const length = Math.max(1, Math.round(((span.to - span.from) / 1000) * rate))
  const left = new Float32Array(length)
  const right = new Float32Array(length)
  const add = (block: Block) => {
    if (block.data === null) return
    const bytes = Buffer.from(block.data, "base64")
    const start = Math.round(((block.at - span.from) / 1000) * rate)
    // A second context at a rate of its own is stretched to the first's, by the nearest sample.
    const step = block.rate / rate
    const count = Math.floor(block.frames / step)
    for (let i = 0; i < count; i++) {
      const at = start + i
      if (at < 0 || at >= length) continue
      const from = Math.floor(i * step) * 4
      left[at] = (left[at] ?? 0) + bytes.readInt16LE(from) / 32768
      right[at] = (right[at] ?? 0) + bytes.readInt16LE(from + 2) / 32768
    }
  }
  for (const block of blocks) add(block)
  const total = (of: (take: Taken) => number) => takes.reduce((sum, take) => sum + of(take), 0)
  const peak = takes.reduce((most, take) => Math.max(most, take.peak), 0)
  return { rate, startedAt: span.from, left, right, peak, clipped: total((take) => take.clipped), lost: total((take) => take.lost) }
}

/** The recording as a 16-bit stereo WAV. */
export function wav(recording: Recording): Buffer {
  const { left, right, rate } = recording
  const out = Buffer.alloc(44 + left.length * 4)
  out.write("RIFF", 0)
  out.writeUInt32LE(36 + left.length * 4, 4)
  out.write("WAVEfmt ", 8)
  out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20)
  out.writeUInt16LE(2, 22)
  out.writeUInt32LE(rate, 24)
  out.writeUInt32LE(rate * 4, 28)
  out.writeUInt16LE(4, 32)
  out.writeUInt16LE(16, 34)
  out.write("data", 36)
  out.writeUInt32LE(left.length * 4, 40)
  const pcm = (value: number) => Math.round(Math.max(-1, Math.min(1, value)) * 32767)
  for (let i = 0; i < left.length; i++) {
    out.writeInt16LE(pcm(left[i] ?? 0), 44 + i * 4)
    out.writeInt16LE(pcm(right[i] ?? 0), 46 + i * 4)
  }
  return out
}

// ─── Loudness: ITU-R BS.1770, gated ──────────────────────────────────────────

type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number }

/** The two K-weighting filters at any rate: a shelf for the head, then a high pass. */
function kWeighting(rate: number): readonly [Biquad, Biquad] {
  const shelf = (() => {
    const k = Math.tan((Math.PI * 1681.974450955533) / rate)
    const q = 0.7071752369554196
    const high = 10 ** (3.999843853973347 / 20)
    const band = high ** 0.4996667741545416
    const a0 = 1 + k / q + k * k
    return {
      b0: (high + (band * k) / q + k * k) / a0,
      b1: (2 * (k * k - high)) / a0,
      b2: (high - (band * k) / q + k * k) / a0,
      a1: (2 * (k * k - 1)) / a0,
      a2: (1 - k / q + k * k) / a0,
    }
  })()
  const pass = (() => {
    const k = Math.tan((Math.PI * 38.13547087602444) / rate)
    const q = 0.5003270373238773
    const a0 = 1 + k / q + k * k
    return { b0: 1, b1: -2, b2: 1, a1: (2 * (k * k - 1)) / a0, a2: (1 - k / q + k * k) / a0 }
  })()
  return [shelf, pass]
}

function filtered(samples: Float32Array, stages: readonly Biquad[]): Float32Array {
  const out = Float32Array.from(samples)
  for (const { b0, b1, b2, a1, a2 } of stages) {
    let x1 = 0
    let x2 = 0
    let y1 = 0
    let y2 = 0
    for (let i = 0; i < out.length; i++) {
      const x = out[i] ?? 0
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
      x2 = x1
      x1 = x
      y2 = y1
      y1 = y
      out[i] = y
    }
  }
  return out
}

/**
 * Integrated loudness in LUFS: K-weighted, over 400 ms blocks a quarter apart,
 * leaving out blocks under -70 and then those 10 below the rest, so the quiet
 * between sounds does not count. Null when nothing is loud enough to measure.
 */
export function loudness(recording: Recording): number | null {
  const stages = kWeighting(recording.rate)
  const left = filtered(recording.left, stages)
  const right = filtered(recording.right, stages)
  const size = Math.round(recording.rate * 0.4)
  const hop = Math.round(recording.rate * 0.1)
  const powers: number[] = []
  for (let at = 0; at + size <= left.length; at += hop) {
    let sum = 0
    for (let i = at; i < at + size; i++) sum += (left[i] ?? 0) ** 2 + (right[i] ?? 0) ** 2
    powers.push(sum / size)
  }
  const level = (power: number) => -0.691 + toDb(power)
  const loud = powers.filter((power) => level(power) > -70)
  if (loud.length === 0) return null
  const gate = level(mean(loud)) - 10
  const kept = loud.filter((power) => level(power) > gate)
  return level(mean(kept.length > 0 ? kept : loud))
}

/** The share of `spans` in which nothing sounds, by tenths of a second. */
export function silentShare(recording: Recording, spans: readonly Span[]): { silent: number; seconds: number } {
  const size = Math.round(recording.rate * 0.1)
  let silent = 0
  let all = 0
  for (const span of spans) {
    const from = Math.max(0, Math.round(((span.from - recording.startedAt) / 1000) * recording.rate))
    const to = Math.min(recording.left.length, Math.round(((span.to - recording.startedAt) / 1000) * recording.rate))
    for (let at = from; at + size <= to; at += size) {
      let sum = 0
      for (let i = at; i < at + size; i++) sum += ((recording.left[i] ?? 0) ** 2 + (recording.right[i] ?? 0) ** 2) / 2
      all++
      if (toDb(sum / size) < SILENT_DB) silent++
    }
  }
  return { silent: all === 0 ? 1 : silent / all, seconds: all / 10 }
}

// ─── The fingerprint ─────────────────────────────────────────────────────────

/** In place: the FFT of `re` + i`im`, a power of two long. */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      const r = re[i] as number
      re[i] = re[j] as number
      re[j] = r
      const m = im[i] as number
      im[i] = im[j] as number
      im[j] = m
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1
    const angle = (-2 * Math.PI) / size
    for (let k = 0; k < half; k++) {
      const wr = Math.cos(angle * k)
      const wi = Math.sin(angle * k)
      for (let i = k; i < n; i += size) {
        const j = i + half
        const r = (re[j] as number) * wr - (im[j] as number) * wi
        const m = (re[j] as number) * wi + (im[j] as number) * wr
        re[j] = (re[i] as number) - r
        im[j] = (im[i] as number) - m
        re[i] = (re[i] as number) + r
        im[i] = (im[i] as number) + m
      }
    }
  }
}

const mel = (hz: number) => 2595 * Math.log10(1 + hz / 700)
const hz = (value: number) => 700 * (10 ** (value / 2595) - 1)

/**
 * A soundscape in a few dozen numbers, over the moments something sounds:
 *
 * - `bands`: the average level of 26 mel bands, 60 Hz to 12 kHz, in decibels
 *   from their own mean, so a louder copy of the same sound is the same.
 * - `movement`: how much each third band's level varies, in decibels.
 * - `tone`: how bright (the spectral centroid, its spread, the 85% rolloff, in
 *   octaves over 100 Hz) and how noisy (spectral flatness, 0 to 1).
 * - `rhythm`: onsets a second, the strongest beat between 40 and 200 a minute,
 *   how strong that beat is (0 to 1), and the share of time something sounds.
 * - `pitches`: the share of tonal energy in each of the twelve pitch classes,
 *   C first.
 */
export type Fingerprint = {
  readonly version: 1
  readonly bands: readonly number[]
  readonly movement: readonly number[]
  readonly tone: readonly [centroid: number, spread: number, rolloff: number, flatness: number]
  readonly rhythm: readonly [onsets: number, tempo: number, beat: number, active: number]
  readonly pitches: readonly number[]
}

export function fingerprint(recording: Recording): Fingerprint | null {
  const { rate, left, right } = recording
  const SIZE = 4096
  const HOP = 1024
  const window = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE))
  const bins = SIZE / 2
  const binHz = rate / SIZE
  const edges = Array.from({ length: MEL_BANDS + 2 }, (_, i) => hz(mel(60) + ((mel(12_000) - mel(60)) * i) / (MEL_BANDS + 1)))
  const weights: { band: number; bin: number; weight: number }[] = []
  for (let band = 0; band < MEL_BANDS; band++) {
    const [low, middle, high] = [edges[band] as number, edges[band + 1] as number, edges[band + 2] as number]
    let any = false
    for (let bin = 1; bin < bins; bin++) {
      const f = bin * binHz
      const weight = f <= low || f >= high ? 0 : f <= middle ? (f - low) / (middle - low) : (high - f) / (high - middle)
      if (weight > 0) {
        weights.push({ band, bin, weight })
        any = true
      }
    }
    if (!any) weights.push({ band, bin: Math.max(1, Math.round(middle / binHz)), weight: 1 })
  }

  const levels: number[][] = Array.from({ length: MEL_BANDS }, () => [])
  const centroids: number[] = []
  const rolloffs: number[] = []
  const flatnesses: number[] = []
  const chroma = new Array<number>(12).fill(0)
  const flux: number[] = []
  let before: number[] | null = null
  let active = 0
  let frames = 0
  const re = new Float64Array(SIZE)
  const im = new Float64Array(SIZE)
  for (let at = 0; at + SIZE <= left.length; at += HOP) {
    frames++
    let sum = 0
    for (let i = 0; i < SIZE; i++) {
      const value = ((left[at + i] ?? 0) + (right[at + i] ?? 0)) / 2
      sum += value * value
      re[i] = value * (window[i] as number)
      im[i] = 0
    }
    if (toDb(sum / SIZE) < SILENT_DB) {
      flux.push(0)
      before = null
      continue
    }
    active++
    fft(re, im)
    const power = new Float64Array(bins)
    let total = 0
    for (let bin = 1; bin < bins; bin++) {
      const value = ((re[bin] as number) ** 2 + (im[bin] as number) ** 2) / SIZE
      power[bin] = value
      total += value
    }
    const bands = new Array<number>(MEL_BANDS).fill(0)
    for (const { band, bin, weight } of weights) bands[band] = (bands[band] as number) + weight * (power[bin] as number)
    const decibels = bands.map((value) => Math.max(-90, toDb(value)))
    for (const [band, value] of decibels.entries()) levels[band]?.push(value)
    // An onset is energy that was not there a moment ago.
    flux.push(decibels.reduce((rise, value, band) => rise + Math.max(0, value - (before?.[band] ?? -90)), 0) / MEL_BANDS)
    before = decibels

    let weighted = 0
    let logs = 0
    let counted = 0
    let running = 0
    let rolloff = 0
    let strongest = 0
    for (let bin = 1; bin < bins; bin++) {
      const value = power[bin] as number
      weighted += value * bin * binHz
      if (bin * binHz < 12_000) {
        logs += Math.log(value + 1e-14)
        counted++
      }
      running += value
      if (rolloff === 0 && running >= total * 0.85) rolloff = bin * binHz
      if (value > strongest) strongest = value
    }
    centroids.push(Math.log2(Math.max(100, weighted / total) / 100))
    rolloffs.push(Math.log2(Math.max(100, rolloff) / 100))
    flatnesses.push(Math.min(1, Math.exp(logs / counted) / (total / counted)))
    // Peaks only: a pitch is a bin above its neighbours, not the skirt of one.
    for (let bin = 3; bin * binHz < 4_000; bin++) {
      const value = power[bin] as number
      if (value < strongest * 0.03 || value < (power[bin - 1] as number) || value < (power[bin + 1] as number) || bin * binHz < 80) continue
      const [a, b, c] = [Math.log(power[bin - 1] as number + 1e-20), Math.log(value + 1e-20), Math.log(power[bin + 1] as number + 1e-20)]
      const bend = a - 2 * b + c === 0 ? 0 : (0.5 * (a - c)) / (a - 2 * b + c)
      const pitch = 12 * Math.log2(((bin + bend) * binHz) / 440) + 9
      const key = ((Math.round(pitch) % 12) + 12) % 12
      chroma[key] = (chroma[key] as number) + Math.sqrt(value)
    }
  }
  if (active < 10) return null

  const perSecond = rate / HOP
  const threshold = Math.max(3, mean(flux) + deviation(flux))
  let onsets = 0
  let lastOnset = Number.NEGATIVE_INFINITY
  flux.forEach((value, i) => {
    if (value < threshold || value < (flux[i - 1] ?? 0) || value < (flux[i + 1] ?? 0) || i - lastOnset < perSecond * 0.06) return
    onsets++
    lastOnset = i
  })
  const middle = mean(flux)
  const centred = flux.map((value) => value - middle)
  const energy = centred.reduce((sum, value) => sum + value * value, 0)
  let tempo = 0
  let beat = 0
  for (let lag = Math.floor((perSecond * 60) / 200); lag <= Math.ceil((perSecond * 60) / 40); lag++) {
    let sum = 0
    for (let i = lag; i < centred.length; i++) sum += (centred[i] as number) * (centred[i - lag] as number)
    const strength = energy > 0 ? sum / energy : 0
    if (strength > beat) {
      beat = strength
      tempo = (perSecond * 60) / lag
    }
  }

  const averages = levels.map(mean)
  const centre = mean(averages)
  const moves = levels.map(deviation)
  const pitched = chroma.reduce((sum, value) => sum + value, 0)
  return {
    version: 1,
    bands: averages.map((value) => round(value - centre)),
    movement: Array.from({ length: Math.ceil(MEL_BANDS / 3) }, (_, i) => round(mean(moves.slice(i * 3, i * 3 + 3)))),
    tone: [round(mean(centroids), 3), round(deviation(centroids), 3), round(mean(rolloffs), 3), round(mean(flatnesses), 4)],
    rhythm: [round((onsets * perSecond) / frames, 3), round(tempo, 1), round(Math.min(1, beat), 3), round(active / frames, 3)],
    pitches: chroma.map((value) => round(pitched > 0 ? value / pitched : 1 / 12, 4)),
  }
}

export type Distance = { readonly total: number; readonly bands: number; readonly movement: number; readonly tone: number; readonly rhythm: number; readonly pitches: number }

const rms = (a: readonly number[], b: readonly number[]) => Math.sqrt(mean(a.map((value, i) => (value - (b[i] ?? 0)) ** 2)))

/**
 * How far apart two soundscapes are. Each part is scaled so that about 1 is
 * plainly different; the total is their weighted mean square, so 0 is the same
 * and two games with nothing in common come to about 1.
 */
export function distance(a: Fingerprint, b: Fingerprint): Distance {
  const bands = rms(a.bands, b.bands) / 10
  const movement = rms(a.movement, b.movement) / 8
  const tone = Math.hypot((a.tone[0] - b.tone[0]) / 1.5, (a.tone[1] - b.tone[1]) / 1, (a.tone[2] - b.tone[2]) / 1.5, (a.tone[3] - b.tone[3]) / 0.2) / 2
  // A tempo counts for as much as its beat is felt, and double time is near.
  const octave = Math.abs(Math.log2(Math.max(1, a.rhythm[1]) / Math.max(1, b.rhythm[1])))
  const beats = Math.min(1, Math.min(octave, Math.abs(octave - 1)) * 4) * Math.min(1, Math.min(a.rhythm[2], b.rhythm[2]) * 3)
  const rhythm = Math.hypot((a.rhythm[0] - b.rhythm[0]) / 2.5, beats, (a.rhythm[3] - b.rhythm[3]) / 0.5) / Math.sqrt(3)
  // Hellinger: 0 the same scale, 1 not one pitch shared.
  const shared = a.pitches.reduce((sum, value, i) => sum + Math.sqrt(value * (b.pitches[i] ?? 0)), 0)
  const pitches = Math.sqrt(Math.max(0, 1 - shared)) / 0.5
  const total = Math.sqrt(0.35 * bands ** 2 + 0.1 * movement ** 2 + 0.2 * tone ** 2 + 0.15 * rhythm ** 2 + 0.2 * pitches ** 2)
  return { total: round(total, 3), bands: round(bands, 3), movement: round(movement, 3), tone: round(tone, 3), rhythm: round(rhythm, 3), pitches: round(pitches, 3) }
}

export type SoundReport = {
  readonly game: string
  /** Seconds recorded, and of those, seconds a round was open with sound on and nothing paused. */
  readonly seconds: number
  readonly playSeconds: number
  /** The highest sample, in decibels below full scale. */
  readonly peakDb: number
  readonly clippedSamples: number
  /** ITU-R BS.1770 integrated loudness, or null when nothing was loud enough to measure. */
  readonly lufs: number | null
  /** The share of play in which nothing sounded, by tenths of a second. */
  readonly silentShare: number
  /** Seconds of sound the recorder missed while the main thread was busy. */
  readonly lostSeconds: number
  readonly fingerprint: Fingerprint | null
}

export function soundReport(game: string, recording: Recording, play: readonly Span[]): SoundReport {
  const { silent, seconds } = silentShare(recording, play)
  const loud = loudness(recording)
  return {
    game,
    seconds: round(recording.left.length / recording.rate, 1),
    playSeconds: round(seconds, 1),
    peakDb: round(2 * toDb(recording.peak), 1),
    clippedSamples: recording.clipped,
    lufs: loud === null ? null : round(loud, 1),
    silentShare: round(silent, 3),
    lostSeconds: round(recording.lost / recording.rate, 2),
    fingerprint: fingerprint(recording),
  }
}
