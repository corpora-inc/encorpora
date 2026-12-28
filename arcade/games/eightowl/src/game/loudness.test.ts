// How loud the table is with one owl, two and three. The acceptance check
// listens only at a first table, so the score is mixed here as the game's own
// player mixes it (arcade/parts/music/index.ts, mix.ts), with no browser: the
// same recordings, envelopes, room and filters, without the limiter, which at
// these levels has nothing to do.

import assert from "node:assert/strict"
import { test } from "node:test"

import { fft, loudness } from "../../../../check/src/sound.ts"
import { db } from "../../../../parts/music/compose.ts"
import { Conductor } from "../../../../parts/music/conductor.ts"
import { Workshop } from "../../../../parts/music/index.ts"
import { room } from "../../../../parts/music/mix.ts"
import type { ScoreSpec } from "../../../../parts/music/score.ts"
import { SCORE } from "../../../../parts/music/scores/eightowl.ts"
import { made, RATE } from "../../../../parts/music/voices.ts"
import { feelOf } from "./sound.ts"

const score: ScoreSpec = SCORE
type Biquad = readonly [b0: number, b1: number, b2: number, a1: number, a2: number]
/** The browser's own filters (the audio cookbook's). */
function biquad(type: "lowpass" | "highpass" | "peaking", hertz: number, q: number, gain = 0): Biquad {
  const w = (2 * Math.PI * Math.min(hertz, RATE * 0.49)) / RATE
  const cos = Math.cos(w)
  // For a pass filter the browser's Q is in decibels.
  const a = Math.sin(w) / (2 * (type === "peaking" ? q : db(q)))
  const big = 10 ** (gain / 40)
  const [b0, b1, b2, a0, a1, a2] = type === "peaking" ? [1 + a * big, -2 * cos, 1 - a * big, 1 + a / big, -2 * cos, 1 - a / big] : type === "lowpass" ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2, 1 + a, -2 * cos, 1 - a] : [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2, 1 + a, -2 * cos, 1 - a]
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0]
}
function filter(x: Float32Array, [b0, b1, b2, a1, a2]: Biquad): void {
  let [x1, x2, y1, y2] = [0, 0, 0, 0]
  for (let i = 0; i < x.length; i++) {
    const v = x[i] as number
    const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1
    x1 = v
    y2 = y1
    y1 = y
    x[i] = y
  }
}
function convolved(x: Float32Array, by: Float32Array): Float32Array {
  const n = 2 ** Math.ceil(Math.log2(x.length + by.length))
  const [re, im, kr, ki] = [new Float64Array(n), new Float64Array(n), new Float64Array(n), new Float64Array(n)]
  re.set(x)
  kr.set(by)
  fft(re, im)
  fft(kr, ki)
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [re[i] as number, im[i] as number, kr[i] as number, ki[i] as number]
    re[i] = a * c - b * d
    // Turned round for the way back.
    im[i] = -(a * d + b * c)
  }
  fft(re, im)
  return Float32Array.from({ length: x.length }, (_, i) => (re[i] as number) / n)
}

const shop = new Workshop(score.voices)
const hall = made(room(score.space, RATE) as never)
/** `seconds` of play with so many at the table, in LUFS, and the highest it goes. */
export function tableLoudness(players: number, seconds: number, seed: number): { readonly lufs: number; readonly peak: number } {
  const c = new Conductor(score, seed)
  c.set(feelOf(players, 5))
  c.start(0.02, "play")
  const notes = c.advance(seconds).flatMap((e) => ("voice" in e ? [e] : []))
  for (const n of notes) shop.want(n.voice, n.freq)
  shop.work(Number.POSITIVE_INFINITY)
  const size = Math.ceil(seconds * RATE)
  const dry = [new Float32Array(size), new Float32Array(size)]
  const wet = [new Float32Array(size), new Float32Array(size)]
  const takes = new Map<string, number>()
  for (const n of notes) {
    const p = score.voices[n.voice]
    const take = takes.get(n.voice) ?? 0
    takes.set(n.voice, take + 1)
    const found = shop.get(n.voice, n.freq, take)
    assert.ok(p && found)
    const speed = (n.freq ?? found.hz) / found.hz
    const { attack = 0.002, release = 0.2 } = p
    const source = found.channels.map((x) => x as Float32Array)
    const long = (source[0] as Float32Array).length
    const natural = p.loop ? Number.POSITIVE_INFINITY : long / RATE / speed
    const held = p.ring ? natural : Math.min(natural, Math.max(attack, n.seconds))
    const count = Math.min(size - Math.floor(n.time * RATE), Math.floor((held + (p.ring ? 0 : release * 1.4)) * RATE))
    if (count <= 0) continue
    const angle = ((Math.max(-0.6, Math.min(0.6, n.pan)) + 1) / 2) * (Math.PI / 2)
    const bright = p.bright !== undefined && n.freq !== null ? biquad("lowpass", Math.min(15_000, Math.max(500, n.freq * p.bright * 2 ** ((n.touch - 1) * 2.5))), 0.4) : null
    const heard = source.map((x) => {
      const out = new Float32Array(count)
      for (let i = 0; i < count; i++) {
        const at = p.loop ? (i * speed) % (long - 1) : i * speed
        const k = Math.floor(at)
        if (k + 1 >= long) break
        const t = i / RATE
        out[i] = ((x[k] as number) + ((x[k + 1] as number) - (x[k] as number)) * (at - k)) * n.gain * Math.min(1, t / attack) * (t > held ? Math.exp((-(t - held) * 5) / release) : 1)
      }
      if (bright) filter(out, bright)
      return out
    })
    const from = Math.floor(n.time * RATE)
    const [l, r] = [heard[0] as Float32Array, (heard[1] ?? heard[0]) as Float32Array]
    // As the browser's panner has it: one channel shared at equal power; of two, the far one folded into the near. Not panned, all of it goes to both.
    const pan = Math.max(-0.6, Math.min(0.6, n.pan))
    const turn = ((pan <= 0 ? pan + 1 : pan) * Math.PI) / 2
    const [near, far] = [Math.cos(turn), Math.sin(turn)]
    const [toLeft, toRight] = pan === 0 ? [[1, 0], [0, 1]] : heard.length === 1 ? [[Math.cos(angle), 0], [0, Math.sin(angle)]] : pan < 0 ? [[1, near], [0, far]] : [[near, 0], [far, 1]]
    for (const [side, [ofL, ofR]] of ([toLeft, toRight] as [number, number][]).entries())
      for (let i = 0; i < count; i++) {
        const v = (l[i] as number) * ofL + (r[i] as number) * ofR
        ;(dry[side] as Float32Array)[from + i] = ((dry[side] as Float32Array)[from + i] as number) + v
        if (p.room) (wet[side] as Float32Array)[from + i] = ((wet[side] as Float32Array)[from + i] as number) + v * p.room
      }
  }
  let peak = 0
  const [left, right] = [0, 1].map((side) => {
    const x = dry[side] as Float32Array
    filter(x, biquad("peaking", 1900, 0.7, -2.5))
    const back = convolved(wet[side] as Float32Array, hall[side] as Float32Array)
    for (let i = 0; i < size; i++) x[i] = ((x[i] as number) + (back[i] as number) * db(score.space.level)) * db(score.trim)
    filter(x, biquad("highpass", 42, 0.6))
    for (const v of x) peak = Math.max(peak, Math.abs(v))
    return x
  }) as [Float32Array, Float32Array]
  return { lufs: loudness({ rate: RATE, startedAt: 0, left, right, peak, clipped: 0, lost: 0 }) ?? Number.NEGATIVE_INFINITY, peak }
}

/** A browser's render of 90 seconds (arcade/parts/music/bin/render.ts, 2026-12-23) read -27.4, -26.2 and -25.0 LUFS for two, three and four; this mix, of the same score, -28.4, -27.1 and -25.7. It reads low by this much. */
const LOW = 0.8
/** Where the arcade holds a score in play (arcade/parts/music/bin/hear.ts). */
const [QUIETEST, LOUDEST] = [-26, -16]
test("with two, three and four at the table the music is as loud as a score may be, and no table is much louder than another", () => {
  const heard = [2, 3, 4].map((players) => tableLoudness(players, 40, 1)).map(({ lufs, peak }) => ({ lufs: lufs + LOW, peak }))
  console.log(`loudness with 2, 3 and 4 players: ${heard.map((x) => `${x.lufs.toFixed(1)} LUFS, peak ${(20 * Math.log10(x.peak)).toFixed(1)} dB`).join("; ")}`)
  for (const [i, { lufs, peak }] of heard.entries()) {
    assert.ok(lufs >= QUIETEST && lufs <= LOUDEST, `${i + 2} players: ${lufs}`)
    assert.ok(peak < 1, `${i + 2} players: over full`)
  }
  const all = heard.map((x) => x.lufs)
  assert.ok(Math.max(...all) - Math.min(...all) <= 4, String(all))
})
