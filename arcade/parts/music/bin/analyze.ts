// A render, judged in numbers: for whoever cannot hear it, or wants to know
// why it sounds as it does.

import { fft, fingerprint, loudness, type Recording, silentShare } from "../../../check/src/sound.ts"
import { Rng } from "../../rng/index.ts"
import type { Event, Note } from "../conductor.ts"
import type { Action } from "../offline.ts"
import type { ScoreSpec } from "../score.ts"
import { roughness } from "../tuning.ts"

export type Heard = { readonly name: string; readonly off: number; readonly late: number }
export type Take = {
  readonly recording: Recording
  readonly events: readonly Event[]
  readonly landings: readonly { readonly asked: number; readonly state: string; readonly at: number }[]
  readonly heard: readonly Heard[]
}

const mean = (list: readonly number[]) => (list.length === 0 ? 0 : list.reduce((a, b) => a + b, 0) / list.length)
const round = (x: number, places = 1) => Number(x.toFixed(places))

const BANDS = [
  ["bass", 40, 160],
  ["low", 160, 500],
  ["middle", 500, 2000],
  ["high", 2000, 6000],
  ["air", 6000, 16000],
] as const

export function analyze(score: ScoreSpec, take: Take) {
  const { recording, events } = take
  const { rate, left, right } = recording
  const seconds = left.length / rate
  const part = (from: number, to: number): Recording => ({ ...recording, left: left.subarray(Math.floor(from * rate), Math.floor(to * rate)), right: right.subarray(Math.floor(from * rate), Math.floor(to * rate)) })

  // Loudness: the whole, and how it moves from three seconds to the next.
  const lufs = loudness(recording)
  const short: number[] = []
  for (let t = 0; t + 3 <= seconds; t += 3) short.push(loudness(part(t, t + 3)) ?? -70)
  const sorted = [...short].sort((a, b) => a - b)
  const at = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? -70

  // What is lost when left and right come out of one speaker.
  const mono = Float32Array.from(left, (x, i) => (x + (right[i] as number)) / 2)
  const monoLufs = loudness({ ...recording, left: mono, right: mono })

  // Where the energy is.
  const SIZE = 8192
  const power = new Float64Array(SIZE / 2)
  for (let i = 0; i + SIZE <= mono.length; i += SIZE * 2) {
    const re = Float64Array.from({ length: SIZE }, (_, j) => (mono[i + j] as number) * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / SIZE)))
    const im = new Float64Array(SIZE)
    fft(re, im)
    for (let k = 0; k < SIZE / 2; k++) power[k] = (power[k] as number) + (re[k] as number) ** 2 + (im[k] as number) ** 2
  }
  const bandDb: Record<string, number> = {}
  const all = power.reduce((a, b) => a + b, 1e-20)
  for (const [name, lo, hi] of BANDS) {
    let sum = 0
    for (let k = Math.floor((lo * SIZE) / rate); k < Math.min(SIZE / 2, (hi * SIZE) / rate); k++) sum += power[k] as number
    bandDb[name] = round(10 * Math.log10(sum / all + 1e-12))
  }

  // Bars as they were written: how often one comes back exactly, and how often three running are the same.
  const bars = events.filter((e) => e.kind === "bar")
  const music = events.filter((e): e is Note => e.kind === "music")
  const texts = bars.map((b, i) => {
    const end = bars[i + 1]?.time ?? Number.POSITIVE_INFINITY
    return music
      .filter((n) => n.time >= b.time - 0.001 && n.time < end - 0.001)
      .map((n) => `${n.layer}@${Math.round((n.time - b.time) / b.step)}/${n.freq === null ? "" : Math.round(1200 * Math.log2(n.freq))}`)
      .sort()
      .join(" ")
  })
  const full = texts.filter((t) => t !== "")
  const again = full.length - new Set(full).size
  let run = 1
  let longest = 1
  for (let i = 1; i < texts.length; i++) {
    run = texts[i] !== "" && texts[i] === texts[i - 1] ? run + 1 : 1
    longest = Math.max(longest, run)
  }

  // How smooth it sounds, beside the same notes on a piano's twelve.
  const rough: number[] = []
  const piano: number[] = []
  for (let t = 1; t < seconds; t += 0.5) {
    const now = music.filter((n) => n.freq !== null && n.time <= t && n.time + n.seconds > t && n.gain > 0.01).map((n) => n.freq as number)
    if (now.length < 2) continue
    rough.push(roughness(now))
    piano.push(roughness(now.map((f) => score.tonic * 2 ** (Math.round(12 * Math.log2(f / score.tonic)) / 12))))
  }

  const landed = take.landings.map((l) => ({ ...l, onBar: bars.some((b) => Math.abs(b.time - l.at) < 0.002), wait: round(l.at - l.asked, 2) }))
  const byLayer: Record<string, number> = {}
  for (const n of music) byLayer[n.layer] = (byLayer[n.layer] ?? 0) + 1
  const states = events.filter((e) => e.kind === "state")
  const { silent } = silentShare(recording, [{ from: recording.startedAt + 300, to: recording.startedAt + seconds * 1000 }])
  return {
    seconds: round(seconds),
    peakDb: round(20 * Math.log10(recording.peak + 1e-9), 2),
    clipped: recording.clipped,
    lufs: lufs === null ? null : round(lufs),
    quiet: round(at(0.1)),
    loud: round(at(0.95)),
    monoLoss: lufs === null || monoLufs === null ? 0 : round(lufs - monoLufs),
    silent: round(silent, 3),
    bands: bandDb,
    byState: states.map((s, i) => {
      const end = states[i + 1]?.time ?? seconds
      return { state: s.state, from: round(s.time), lufs: end - s.time < 1 ? null : round(loudness(part(s.time, Math.min(seconds, end))) ?? -70) }
    }),
    bars: bars.length,
    barsHeardBefore: again,
    longestSame: longest,
    notesASecond: round(music.length / seconds),
    byLayer,
    roughness: round(mean(rough), 3),
    roughnessOnAPiano: round(mean(piano), 3),
    landings: landed,
    sounds: take.heard.length,
    soundsOutOfKey: take.heard.filter((h) => h.off > 1).length,
    latestSoundMs: round(Math.max(0, ...take.heard.map((h) => h.late))),
  }
}
export type Analysis = ReturnType<typeof analyze> & { readonly fingerprint: ReturnType<typeof fingerprint> }
export const withFingerprint = (a: ReturnType<typeof analyze>, r: Recording): Analysis => ({ ...a, fingerprint: fingerprint(r) })

/** A child playing: sounds in bursts at no fixed time, the play rising and falling. */
export function played(score: ScoreSpec, seconds: number, seed: number): Action[] {
  const rng = new Rng(seed + 77)
  const out: Action[] = []
  const names = Object.keys(score.sounds)
  let degree = 2
  for (let t = 2; t < seconds - 1; t += rng.chance(0.3) ? rng.range(0.12, 0.35) : rng.range(0.6, 2.6)) {
    degree = Math.max(0, Math.min(9, degree + rng.between(-2, 2)))
    out.push({ at: t, sound: rng.pick(names), degree, weight: rng.range(0.2, 0.9), pan: rng.range(-0.4, 0.4) })
  }
  for (let t = 0; t < seconds; t += 2) out.push({ at: t, set: { intensity: 0.5 - 0.45 * Math.cos((t / 75) * 2 * Math.PI), danger: Math.max(0, Math.sin((t / 75) * 2 * Math.PI)), progress: t / seconds } })
  return out
}
/** Every state in turn, and every cue, with a child playing. */
export function tour(score: ScoreSpec, seconds: number, seed: number): { readonly state: string; readonly actions: Action[] } {
  const states = Object.keys(score.states)
  const looping = states.filter((s) => score.states[s]?.next === undefined)
  const cues = Object.keys(score.cues)
  const out = played(score, seconds, seed)
  const stops = looping.length + cues.length
  const each = seconds / stops
  for (const [i, s] of looping.entries()) if (i > 0) out.push({ at: i * each + 0.37, to: s })
  for (const [i, c] of cues.entries()) {
    const t = (looping.length + i) * each
    out.push({ at: t + 0.21, to: looping[1] as string }, { at: t + each * 0.45, cue: c })
  }
  return { state: looping[0] as string, actions: out }
}
