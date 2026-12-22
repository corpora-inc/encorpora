// The live half, on a stand-in for the browser's audio: what is asked of the
// context, and when.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Music, rehearse, Workshop } from "./index.ts"
import type { ScoreSpec } from "./score.ts"
import { SCORE as chase } from "./scores/chase.ts"
import { SCORE as stones } from "./scores/stones.ts"
import { SCORE as tidepool } from "./scores/tidepool.ts"

type Started = { at: number; rate: number }

/** Enough of an AudioContext to count on. Its clock moves only when told. */
function fakeContext() {
  const started: Started[] = []
  const heard: (() => void)[] = []
  const param = (value = 0) => {
    const p: Record<string, unknown> = { value }
    for (const m of ["setValueAtTime", "linearRampToValueAtTime", "exponentialRampToValueAtTime", "setTargetAtTime", "cancelScheduledValues"])
      p[m] = (v: number, t?: number) => {
        assert.ok(Number.isFinite(v) && (t === undefined || Number.isFinite(t)), `${m}(${v}, ${t})`)
        if (m === "setValueAtTime") p["value"] = v
        return p
      }
    return p
  }
  const node = (more: object = {}) => {
    const n: Record<string, unknown> = { connect: (x: unknown) => x, disconnect: () => {}, gain: param(1), frequency: param(), Q: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), delayTime: param(), pan: param(), ...more }
    return n
  }
  const ctx = {
    currentTime: 0,
    sampleRate: 48_000,
    state: "running",
    destination: node(),
    addEventListener: (_: string, fn: () => void) => heard.push(fn),
    removeEventListener: (_: string, fn: () => void) => heard.splice(heard.indexOf(fn), 1),
    createBuffer: (channels: number, length: number, rate: number) => ({ duration: length / rate, length, numberOfChannels: channels, copyToChannel: () => {} }),
    createBufferSource: () => {
      const s = node({ playbackRate: param(1), stop: () => {}, start: (at: number) => started.push({ at, rate: (s["playbackRate"] as { value: number }).value }) })
      return s
    },
    createOscillator: () => node({ start: () => {}, stop: () => {} }),
    ...Object.fromEntries(["Gain", "BiquadFilter", "DynamicsCompressor", "WaveShaper", "Convolver", "Delay", "StereoPanner"].map((k) => [`create${k}`, () => node()])),
  }
  return {
    ctx: ctx as unknown as AudioContext,
    started,
    turn(state: string) {
      ctx.state = state
      for (const fn of heard) fn()
    },
    to(t: number) {
      ctx.currentTime = t
    },
  }
}
const tick = (m: object) => (m as { tick: () => void }).tick()

function playing() {
  const fake = fakeContext()
  let sound = true
  const music = new Music({ context: () => fake.ctx, enabled: () => sound }, tidepool, { seed: 1 })
  music.start("play")
  const run = (from: number, to: number) => {
    for (let t = from; t < to; t += 0.05) {
      fake.to(t)
      tick(music)
    }
  }
  return { ...fake, music, run, off: () => (sound = false) }
}

test("held: nothing more is written, whatever the game asks; then it goes on with no burst", () => {
  const p = playing()
  p.run(0, 12)
  assert.ok(p.started.length > 20, `${p.started.length}`)
  const before = p.started.length
  p.turn("suspended")
  for (let i = 0; i < 40; i++) {
    tick(p.music)
    p.music.sound("place", { degree: i })
    p.music.cue("clear")
  }
  assert.equal(p.started.length, before, "silent while held")
  assert.equal(p.music.beat(), null)
  p.turn("running")
  tick(p.music)
  assert.ok(p.started.length - before < 12, `${p.started.length - before} at once`)
  p.music.stop()
})

test("no sound: no context is made, and the state is still remembered", () => {
  let asked = 0
  const context = () => {
    asked++
    return null
  }
  const music = new Music({ context, enabled: () => false }, tidepool, { seed: 1 })
  music.start("title")
  music.cue("win")
  music.sound("place")
  assert.equal(music.to("rising"), null)
  tick(music)
  assert.equal(asked, 0)
  music.stop()
})

test("a state asked for while held is where it goes when it goes on", () => {
  const p = playing()
  p.run(0, 6)
  p.turn("suspended")
  p.music.to("rising")
  p.turn("running")
  p.run(6, 14)
  assert.equal(p.music.beat()?.state, "rising")
  p.music.stop()
})

test("after stop nothing more is written", () => {
  const p = playing()
  p.run(0, 6)
  p.music.stop()
  const n = p.started.length
  p.run(6, 10)
  assert.equal(p.started.length, n)
})

test("it waits a moment for the instruments of its first bars, and then not one note is missing", () => {
  const p = playing()
  for (let i = 0; i < 400 && p.music.beat() === null; i++) tick(p.music)
  assert.ok(p.music.beat())
  p.run(0, 3)
  assert.ok(p.started.length > 5)
  assert.equal(p.music.report.missed, 0)
  p.music.stop()
})

test("sounds work with no music, and after it stops, each in its place in time", () => {
  const fake = fakeContext()
  const music = new Music({ context: () => fake.ctx, enabled: () => true }, chase, { seed: 1 })
  // Made at once here; in a game the title gives them time.
  const { shop } = music as unknown as { shop: Workshop }
  for (const _ of rehearse(chase as unknown as ScoreSpec, 1, "title", shop)) void _
  shop.work(Number.POSITIVE_INFINITY)
  for (const t of [5, 60, 61.3]) {
    fake.to(t)
    fake.started.length = 0
    music.sound("jump", { degree: 2 })
    assert.ok(fake.started.length >= 3, `${fake.started.length}`)
    const times = fake.started.map((s) => s.at)
    assert.ok(Math.min(...times) >= t && Math.max(...times) < t + 0.4 && Math.max(...times) > t + 0.02, times.join(" "))
  }
})

test("let go, it holds nothing and answers nothing, and another can take its place", () => {
  const p = playing()
  p.run(0, 6)
  assert.ok(p.music.report.bytes > 0)
  p.music.dispose()
  assert.equal(p.music.report.bytes, 0)
  const n = p.started.length
  p.music.start("play")
  p.music.to("rising")
  p.music.cue("win")
  p.music.sound("place")
  p.run(6, 9)
  p.turn("suspended")
  p.turn("running")
  p.music.dispose()
  assert.equal(p.started.length, n)
  assert.equal(p.music.beat(), null)
  const next = new Music({ context: () => p.ctx, enabled: () => true }, tidepool, { seed: 2 })
  next.start("play")
  for (let i = 0; i < 400 && next.beat() === null; i++) tick(next)
  assert.ok(next.beat())
  next.stop()
})

test("a slow device: a note with no instrument yet takes a neighbor's at the right pitch, or waits", () => {
  const shop = new Workshop(tidepool.voices)
  assert.equal(shop.get("harp", 220, 0), null)
  shop.work(Number.POSITIVE_INFINITY)
  const near = shop.get("harp", 290, 0)
  assert.ok(near && Math.abs(near.hz - 220) < 12)
})

test("a note that is needed now has its instrument made next, though it was already in line", () => {
  const shop = new Workshop(tidepool.voices)
  for (const _ of rehearse(tidepool as unknown as ScoreSpec, 1, "title", shop)) void _
  assert.ok(shop.left > 30)
  const makes = (voice: string, freq: number | null) => {
    shop.get(voice, freq, 0)
    const left = shop.left
    while (!shop.has(voice, freq)) shop.work(0)
    return left - shop.left
  }
  // One in work may be finished on the way; no more than that.
  assert.ok(makes("whale", 311) <= 1)
  assert.ok(makes("tock", null) <= 1)
})

test("what a score keeps in memory is bounded, and rehearsal finds what play asks for", () => {
  for (const s of [tidepool, chase, stones] as unknown as ScoreSpec[]) {
    const shop = new Workshop(s.voices)
    for (const _ of rehearse(s, 1, Object.keys(s.states)[0] as string, shop)) void _
    shop.work(Number.POSITIVE_INFINITY)
    assert.ok(shop.size < 24e6, `${s.id}: ${(shop.size / 1e6).toFixed(1)} MB`)
  }
})
