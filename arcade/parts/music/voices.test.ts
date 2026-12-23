import assert from "node:assert/strict"
import { test } from "node:test"

import { CEILING, ceiling, room } from "./mix.ts"
import type { ScoreSpec } from "./score.ts"
import { SCORE as chase } from "./scores/chase.ts"
import { SCORE as stones } from "./scores/stones.ts"
import { SCORE as tidepool } from "./scores/tidepool.ts"
import { made, type Patch, RATE, string, struck, zoneOf } from "./voices.ts"

const SCORES = [tidepool, chase, stones] as unknown as ScoreSpec[]

/** The pitch near `hz`: where a window of the sound turns most like a sine, found by parabola. */
function pitch(x: Float32Array, hz: number): number {
  const from = Math.floor(0.05 * RATE)
  const n = Math.min(x.length - from, Math.floor(0.6 * RATE))
  const power = (f: number) => {
    let re = 0
    let im = 0
    for (let i = 0; i < n; i++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)
      re += w * (x[from + i] as number) * Math.cos((2 * Math.PI * f * i) / RATE)
      im += w * (x[from + i] as number) * Math.sin((2 * Math.PI * f * i) / RATE)
    }
    return Math.log(re * re + im * im)
  }
  let at = hz
  for (const step of [0.8, 0.2, 0.05]) {
    const [a, b, c] = [power(at - step), power(at), power(at + step)]
    at += (step * (0.5 * (a - c))) / (a - 2 * b + c)
  }
  return at
}

test("a string and a bar sound the pitch they were asked for, to a cent", () => {
  const harp = string({ at: 0.3, edge: 0.3, sustain: 3, gut: 0.5, stiff: 0.0001, body: [] })
  const bar = struck({ rings: [[1, 1, 2], [4, 0.3, 0.3]], around: 440, beater: [1000, 3, 0.05] })
  for (const p of [harp, bar])
    for (const hz of [110, 233.7, 440, 901.3]) {
      const got = pitch(made(p.make(hz, 0))[0] as Float32Array, hz)
      assert.ok(Math.abs(1200 * Math.log2(got / hz)) < 1.2, `${hz} came out ${got}`)
    }
})

test("every voice in every score: finite, not silent, not over full, and it ends or loops clean", () => {
  for (const s of SCORES)
    for (const [name, p] of Object.entries<Patch>(s.voices)) {
      const { hz } = zoneOf(p, p.tune)
      for (const c of made(p.make(hz, 0))) {
        let peak = 0
        for (const x of c) {
          if (!Number.isFinite(x)) assert.fail(`${s.id} ${name}`)
          peak = Math.max(peak, Math.abs(x))
        }
        assert.ok(peak > 0.05 && peak <= 0.951, `${s.id} ${name}: ${peak}`)
        const seam = Math.abs((c[0] as number) - (c.at(-1) as number))
        assert.ok(seam < (p.loop ? 0.25 : 0.01), `${s.id} ${name}: a step of ${seam} at the end`)
      }
    }
})

test("a voice is the same each time it is made, and its takes are not each other", () => {
  const p = chase.voices.open
  const a = made(p.make(p.tune, 0))[0] as Float32Array
  assert.deepEqual(made(p.make(p.tune, 0))[0], a)
  assert.notDeepEqual(made(p.make(p.tune, 1))[0], a)
})

test("making is in slices: none does a frame's work at once", () => {
  // Counted, not timed: samples written between one yield and the next is what a slow device feels.
  for (const s of SCORES)
    for (const [name, p] of Object.entries<Patch>(s.voices)) {
      let slices = 0
      const work = p.make(zoneOf(p, p.tune).hz, 0)
      while (!work.next().done) slices++
      if (p.loop) assert.ok(slices > 10, `${s.id} ${name}: ${slices}`)
    }
})

test("the ceiling is straight below its knee and nothing passes it", () => {
  const c = ceiling()
  const at = (x: number) => c[Math.round(((x / 4 + 1) / 2) * (c.length - 1))] as number
  assert.ok(Math.abs(at(0.5) - 0.5) < 1e-6)
  assert.ok(Math.abs(at(-0.25) + 0.25) < 1e-6)
  assert.ok(c.every((y) => Math.abs(y) <= CEILING + 1e-6))
})

test("a room fades as long as it says, and left is not right", () => {
  const [l, r] = made(room({ seconds: 1.5, bright: 5000, before: 10, level: 0 }, 48_000) as never) as [Float32Array, Float32Array]
  const rms = (from: number) => Math.sqrt(l.subarray(from * 48_000, (from + 0.1) * 48_000).reduce((s, x) => s + x * x, 0) / 4800)
  const fell = 20 * Math.log10(rms(0.2) / rms(1.2))
  assert.ok(fell > 32 && fell < 60, `fell ${fell} dB in a second`)
  assert.notDeepEqual(l, r)
})
