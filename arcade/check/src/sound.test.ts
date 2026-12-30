import assert from "node:assert/strict"
import { test } from "node:test"

import type { Taken } from "./recorder.ts"
import { assemble, distance, fft, fingerprint, loudness, type Recording, silentShare, soundReport, wav } from "./sound.ts"

const RATE = 48_000

function recording(seconds: number, sample: (t: number) => number): Recording {
  const left = Float32Array.from({ length: seconds * RATE }, (_, i) => sample(i / RATE))
  return { rate: RATE, startedAt: 0, left, right: left, peak: left.reduce((most, value) => Math.max(most, Math.abs(value)), 0), clipped: 0, lost: 0 }
}
const sine = (hz: number, level = 0.1) => (t: number) => level * Math.sin(2 * Math.PI * hz * t)
/** Plucks at `hz`, `bpm` of them a minute. */
const plucks = (hz: readonly number[], bpm: number) => (t: number) => {
  const beat = 60 / bpm
  const i = Math.floor(t / beat)
  const into = t - i * beat
  return 0.3 * Math.exp(-into * 12) * Math.sin(2 * Math.PI * (hz[i % hz.length] as number) * t)
}

test("the FFT puts a sine in its own bin", () => {
  const re = Float64Array.from({ length: 64 }, (_, i) => Math.cos((2 * Math.PI * 5 * i) / 64))
  const im = new Float64Array(64)
  fft(re, im)
  const power = Array.from(re, (value, i) => Math.hypot(value, im[i] as number))
  assert.ok(Math.abs((power[5] as number) - 32) < 1e-9)
  assert.ok(power.every((value, i) => i === 5 || i === 59 || value < 1e-9))
})

test("loudness meets the standard's own figure: a full-scale 997 Hz sine in one channel is -3.01 LUFS", () => {
  const one = recording(5, sine(997, 1))
  const measured = loudness({ ...one, right: new Float32Array(one.left.length) })
  assert.ok(measured !== null && Math.abs(measured - -3.01) < 0.1, `${measured}`)
  assert.equal(loudness(recording(5, () => 0)), null)
})

test("the quiet between sounds does not make a game quieter", () => {
  const steady = loudness(recording(10, sine(500))) as number
  const broken = loudness(recording(10, (t) => (t % 5 < 2 ? sine(500)(t) : 0))) as number
  assert.ok(Math.abs(steady - broken) < 1, `${steady} and ${broken}`)
})

test("silence is counted only while a round is open", () => {
  const half = recording(10, (t) => (t < 5 ? sine(500)(t) : 0))
  assert.deepEqual(silentShare(half, [{ from: 0, to: 10_000 }]), { silent: 0.5, seconds: 10 })
  assert.equal(silentShare(half, [{ from: 1_000, to: 4_000 }]).silent, 0)
  assert.equal(silentShare(half, []).silent, 1)
})

test("blocks land where they sounded, and a gap stays silent", () => {
  const pcm = Buffer.alloc(480 * 4)
  for (let i = 0; i < 480; i++) {
    pcm.writeInt16LE(16_384, i * 4)
    pcm.writeInt16LE(-16_384, i * 4 + 2)
  }
  const block = (at: number) => ({ context: 0, run: 0, rate: RATE, at, frames: 480, data: pcm.toString("base64") })
  const take = (at: number, peak: number): Taken => ({ blocks: [block(at)], peak, clipped: 1, lost: 0 })
  const heard = assemble([take(1_000, 0.5), take(1_050, 0.9)], { from: 1_000, to: 1_100 })
  assert.equal(heard.left.length, 4_800)
  assert.equal(heard.left[0], 0.5)
  assert.equal(heard.right[2_400], -0.5)
  assert.equal(heard.left[1_000], 0)
  assert.equal(heard.peak, 0.9)
  assert.equal(heard.clipped, 2)
  const file = wav(heard)
  assert.equal(file.toString("latin1", 0, 4), "RIFF")
  assert.equal(file.readUInt32LE(40), 4_800 * 4)
  assert.equal(file.length, 44 + 4_800 * 4)
})

test("the fingerprint hears the tempo, the pitches and how bright it is", () => {
  const slow = fingerprint(recording(20, plucks([261.63, 329.63, 392], 100)))
  assert.ok(slow)
  // C, E and G, and nothing else to speak of.
  const [c, e, g] = [slow.pitches[0], slow.pitches[4], slow.pitches[7]] as [number, number, number]
  assert.ok(c + e + g > 0.8, `${slow.pitches}`)
  assert.ok(Math.abs(slow.rhythm[0] - 100 / 60) < 0.25, `${slow.rhythm}`)
  assert.ok([50, 100, 200].some((tempo) => Math.abs(slow.rhythm[1] - tempo) < 4) || Math.abs(slow.rhythm[1] - 100 / 3) < 4, `${slow.rhythm}`)
  assert.equal(fingerprint(recording(5, () => 0)), null)
})

test("the same music is near itself, louder or later, and far from other music", () => {
  const tune = plucks([261.63, 329.63, 392], 100)
  const a = fingerprint(recording(20, tune))
  const louder = fingerprint(recording(20, (t) => 2 * tune(t)))
  const later = fingerprint(recording(20, (t) => tune(t + 3.7)))
  const other = fingerprint(recording(20, plucks([1_480, 1_864.7, 2_217.5], 170)))
  assert.ok(a && louder && later && other)
  assert.equal(distance(a, a).total, 0)
  assert.ok(distance(a, louder).total < 0.15, JSON.stringify(distance(a, louder)))
  assert.ok(distance(a, later).total < 0.15, JSON.stringify(distance(a, later)))
  assert.ok(distance(a, other).total > 0.5, JSON.stringify(distance(a, other)))
  assert.equal(distance(a, other).total, distance(other, a).total)
})

test("a report says how loud, how clipped and how silent", () => {
  const report = soundReport("g", recording(4, sine(997, 0.5)), [{ from: 0, to: 4_000 }])
  assert.equal(report.peakDb, -6)
  assert.equal(report.silentShare, 0)
  assert.equal(report.playSeconds, 4)
  assert.ok(report.lufs !== null && Math.abs(report.lufs - -6) < 0.2, `${report.lufs}`)
})
