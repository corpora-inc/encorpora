// The live half, on a stand-in for the browser's audio: what is asked of the
// context, and when.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Conductor, type Event } from "./conductor.ts"
import { Music, Player, rehearse, Workshop } from "./index.ts"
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
  const hear = (on: boolean) => {
    sound = on
  }
  return { ...fake, music, run, hear }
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

/** A gain as the standard has it: what was asked of it, and its value at any moment. */
function automation() {
  type Asked = { kind: "set" | "ramp" | "target"; v: number; t: number; tau: number }
  let asked: Asked[] = []
  const add = (kind: Asked["kind"]) => (v: number, t: number, tau = 0) => {
    asked.push({ kind, v, t, tau })
    asked.sort((a, b) => a.t - b.t)
  }
  return {
    value: 1,
    setValueAtTime: add("set"),
    linearRampToValueAtTime: add("ramp"),
    setTargetAtTime: add("target"),
    cancelScheduledValues(t: number) {
      asked = asked.filter((a) => a.t < t)
    },
    at(t: number): number {
      let v = 1
      let from = 0
      let toward: Asked | null = null
      const drift = (to: number) => (toward ? toward.v + (v - toward.v) * Math.exp(-(to - from) / toward.tau) : v)
      for (const a of asked) {
        if (a.kind === "ramp") {
          if (a.t > t) return v + ((a.v - v) * (t - from)) / (a.t - from)
          v = a.v
        } else {
          if (a.t > t) break
          v = a.kind === "set" ? a.v : drift(a.t)
        }
        toward = a.kind === "target" ? a : null
        from = a.t
      }
      return drift(t)
    },
  }
}

test("a slow voice let go while it is still coming up turns there, with no step in it", () => {
  const { ctx } = fakeContext()
  const shop = new Workshop(tidepool.voices)
  const player = new Player(ctx, tidepool as unknown as ScoreSpec, shop)
  shop.want("choir", 220)
  shop.work(Number.POSITIVE_INFINITY)
  const gains: ReturnType<typeof automation>[] = []
  const plain = ctx.createGain.bind(ctx)
  ctx.createGain = () => {
    const g = automation()
    gains.push(g)
    return Object.assign(plain(), { gain: g }) as unknown as GainNode
  }
  const note = { kind: "music", time: 1, seconds: 4, voice: "choir", layer: "choir", freq: 220, gain: 0.5, touch: 0.6, pan: 0 } as const
  // The choir takes 1.3 s to rise: let go in the middle of it, after it, and twice.
  for (const lets of [[1.6], [2.8], [1.6, 1.7]]) {
    gains.length = 0
    player.play([note])
    const g = gains[0] as ReturnType<typeof automation>
    for (const at of lets) player.release("choir", at, at === 1.6 && lets.length === 2 ? 2 : 0.5)
    const first = lets[0] as number
    assert.ok(g.at(first) > 0.15, `at ${first} it is at ${g.at(first)}`)
    for (let t = 1.01; t < 4; t += 0.001) assert.ok(Math.abs(g.at(t) - g.at(t - 0.001)) < 0.01, `a step at ${t.toFixed(3)}, let go at ${lets}`)
    assert.ok(g.at(3.6) < 0.01)
    player.release(null, 6, 0.1)
  }
})

test("with sound off no instrument is made; with sound on again it begins", () => {
  const p = playing()
  p.hear(false)
  const waiting = p.music.report.left
  for (let i = 0; i < 100; i++) tick(p.music)
  assert.equal(p.music.report.bytes, 0)
  assert.equal(p.music.report.left, waiting)
  p.hear(true)
  for (let i = 0; i < 400 && p.music.beat() === null; i++) tick(p.music)
  assert.ok(p.music.beat())
  assert.ok(p.music.report.bytes > 0)
  p.music.stop()
})

test("a change asked for as the host holds the game is made as it comes back, not a bar later", () => {
  const p = playing()
  p.run(0, 6.1)
  p.music.to("problem")
  p.turn("suspended")
  p.turn("running")
  p.run(6.1, 6.6)
  assert.equal(p.music.beat()?.state, "problem")
  p.music.stop()
})

test("after time is up nothing begins the music again", () => {
  const fake = fakeContext()
  const told: Record<string, () => void> = {}
  const on = (name: string, fn: () => void) => {
    told[name] = fn
    return () => {}
  }
  const arcade = { audio: () => fake.ctx, settings: { sound: true }, on } as unknown as Parameters<typeof Music.of>[0]
  const music = Music.of(arcade, tidepool, { seed: 1 })
  music.start("play")
  told["time-up"]?.()
  assert.equal(music.to("title"), null)
  music.start("title")
  for (let i = 0; i < 300; i++) tick(music)
  assert.equal(music.beat(), null)
  assert.equal((music as unknown as { timer: unknown }).timer, null)
})

test("a game with no music, only sounds and cues, hears them once they are made; what is not a number does no harm", async () => {
  const fake = fakeContext()
  const music = new Music({ context: () => fake.ctx, enabled: () => true }, tidepool, { seed: 1 })
  music.sound("tap", { degree: Number.NaN, weight: Number.NaN, pan: Number.NaN })
  for (let i = 0; i < 100 && music.report.left > 0; i++) await new Promise((done) => setTimeout(done, 10))
  assert.equal(music.report.left, 0)
  fake.to(1)
  music.sound("tap", { degree: Number.NaN })
  assert.equal(fake.started.length, 1)
  music.cue("gift")
  for (let i = 0; i < 100 && music.report.left > 0; i++) await new Promise((done) => setTimeout(done, 10))
  fake.to(3)
  const n = fake.started.length
  music.cue("gift")
  assert.ok(fake.started.length > n + 3)
})

test("a great chord does not pass the most notes there may be", () => {
  const { ctx } = fakeContext()
  const shop = new Workshop(tidepool.voices)
  const player = new Player(ctx, tidepool as unknown as ScoreSpec, shop)
  shop.want("tine", 440)
  shop.work(Number.POSITIVE_INFINITY)
  const chord = (time: number, n: number) => player.play(Array.from({ length: n }, () => ({ kind: "music", time, seconds: 2, voice: "tine", layer: "x", freq: 440, gain: 0.2, touch: 0.5, pan: 0 }) as const))
  chord(0, 48)
  chord(1, 12)
  assert.equal(player.stolen, 12)
  const staying = [...(player as unknown as { live: Set<{ leaving: boolean }> }).live].filter((v) => !v.leaving)
  assert.equal(staying.length, 48)
})

test("a recording that has been played is held once, by the context, and plays again from there", () => {
  const { ctx, started } = fakeContext()
  const shop = new Workshop(tidepool.voices)
  const player = new Player(ctx, tidepool as unknown as ScoreSpec, shop)
  shop.want("tine", 440)
  shop.work(Number.POSITIVE_INFINITY)
  const bytes = shop.size
  const note = { kind: "music", time: 0, seconds: 1, voice: "tine", layer: "x", freq: 440, gain: 0.2, touch: 0.5, pan: 0 } as const
  player.play([note])
  assert.deepEqual(shop.get("tine", 440, 0)?.channels, [])
  assert.equal(shop.size, bytes)
  // Its neighbor plays from it as well.
  player.play([note, { ...note, freq: 560 }])
  assert.equal(started.length, 3)
  assert.equal(player.missed, 0)
})

test("a game may conduct: what a child plays goes out with each bar; and the bar says where it is, to the step", () => {
  /** One flower, on the fourth step of every bar. */
  class Child extends Conductor {
    override advance(until: number): Event[] {
      const out = super.advance(until)
      const mine = out.flatMap((e): Event[] => (e.kind === "bar" ? [{ kind: "music", time: e.time + 3 * e.step, seconds: 0.2, voice: "tock", layer: "child", freq: 230 * 1.5, gain: 0.3, touch: 0.6, pan: 0 }] : []))
      return [...out, ...mine]
    }
  }
  const fake = fakeContext()
  const child = new Child(tidepool as unknown as ScoreSpec, 1)
  const music = new Music({ context: () => fake.ctx, enabled: () => true }, tidepool, { conductor: child })
  music.start("play")
  for (let i = 0; i < 400 && music.beat() === null; i++) tick(music)
  const steps: number[] = []
  for (let t = 0; t < 8; t += 0.05) {
    fake.to(t)
    tick(music)
    const b = music.beat()
    if (b) {
      assert.equal(b.steps, 12)
      steps.push(b.step)
    }
  }
  const mine = fake.started.filter((s) => Math.abs(s.rate - 1.5) < 1e-9)
  assert.ok(mine.length >= 3, `${mine.length}`)
  const bar = (mine[1] as Started).at - (mine[0] as Started).at
  assert.ok(Math.abs(bar - (60 / 69 / 4) * 12) < 0.15, `a bar apart, and it is ${bar}`)
  assert.ok(Math.max(...steps) > 11 && Math.min(...steps) < 0.5)
  music.stop()
  assert.throws(() => new Music({ context: () => fake.ctx, enabled: () => true }, stones, { conductor: child }), /low-water.*stone-garden/)
})

/** A player with its instrument made, and when each of its notes was last told to stop. */
function hands() {
  const fake = fakeContext()
  const stops: number[] = []
  const plain = fake.ctx.createBufferSource.bind(fake.ctx)
  fake.ctx.createBufferSource = () => {
    const i = stops.push(Number.POSITIVE_INFINITY) - 1
    const stop = (at = 0) => {
      stops[i] = at
    }
    return Object.assign(plain(), { stop })
  }
  const shop = new Workshop(tidepool.voices)
  const player = new Player(fake.ctx, tidepool as unknown as ScoreSpec, shop)
  shop.want("choir", 220)
  shop.work(Number.POSITIVE_INFINITY)
  const note = (kind: "music" | "cue", time: number, seconds: number) => player.play([{ kind, time, seconds, voice: "choir", layer: "choir", freq: 220, gain: 0.3, touch: 0.6, pan: 0 }])
  return { ...fake, player, note, stops }
}

test("a cue written ahead does not hide the band's sounding notes from a stop", () => {
  const h = hands()
  h.note("music", 0, 3)
  h.to(1)
  // The last note of a win begins after the band's note would have ended.
  h.note("cue", 12, 1)
  h.player.release(null, 1, 0.1)
  assert.ok((h.stops[0] as number) <= 1.11, `the band rings on until ${h.stops[0]}`)
  assert.ok((h.stops[1] as number) > 12, "the cue is not cut")
})

test("notes that will have ended make no room, and are not let go for one that comes later", () => {
  const h = hands()
  for (let i = 0; i < 48; i++) h.note("music", 0, 1)
  h.note("music", 12, 1)
  assert.equal(h.player.stolen, 0)
  h.note("music", 0.5, 1)
  assert.equal(h.player.stolen, 1, "one more at once is one too many")
})

test("notes written for later take no room now", () => {
  const h = hands()
  h.note("music", 0, 3)
  for (let i = 0; i < 47; i++) h.note("cue", 12, 1)
  h.note("music", 0.5, 1)
  assert.equal(h.player.stolen, 0, "two sound at once")
})

/** Ducks asked for, each with when; and the level the music is sent to at a moment. */
function ducks(asks: readonly { now: number; time: number; to: number; seconds: number }[]) {
  const h = hands()
  let plan: { to: number; at: number }[] = []
  Object.assign(h.player.mix.duck.gain, {
    cancelScheduledValues: (t: number) => {
      plan = plan.filter((x) => x.at < t)
    },
    setTargetAtTime: (to: number, at: number) => plan.push({ to, at }),
  })
  for (const { now, ...duck } of asks) {
    h.to(now)
    h.player.play([{ kind: "duck", ...duck }])
  }
  return (t: number) => plan.filter((x) => x.at <= t).at(-1)?.to ?? 1
}

test("a short duck inside a long one does not bring the music back early", () => {
  const at = ducks([{ now: 1, time: 1, to: 0.3, seconds: 3 }, { now: 1.5, time: 1.5, to: 0.7, seconds: 0.25 }])
  assert.deepEqual([1.2, 1.6, 2, 3.9, 4.1].map(at), [0.3, 0.3, 0.3, 0.3, 1])
})

test("a deep duck ends when it should, however many light ones follow it", () => {
  const taps = Array.from({ length: 20 }, (_, i) => ({ now: 0.2 * i, time: 0.2 * i, to: 0.7, seconds: 0.25 }))
  const at = ducks([{ now: 0, time: 0, to: 0.3, seconds: 1 }, ...taps])
  assert.deepEqual([0.5, 1.1, 3, 4.1].map(at), [0.3, 0.7, 0.7, 1])
})

test("a duck written for a later beat waits for it, though a hand's sound comes first", () => {
  const at = ducks([{ now: 0, time: 1, to: 0.3, seconds: 3 }, { now: 0.1, time: 0.1, to: 0.7, seconds: 0.25 }])
  assert.deepEqual([0.05, 0.2, 0.5, 1.5, 4.1].map(at), [1, 0.7, 1, 0.3, 1])
})

test("a duck written for later does not hurry the music that is coming back", () => {
  const h = hands()
  const asked: { to: number; at: number }[] = []
  Object.assign(h.player.mix.duck.gain, { setTargetAtTime: (to: number, at: number) => asked.push({ to, at }) })
  h.player.play([{ kind: "duck", time: 0, to: 0.3, seconds: 1 }])
  h.to(1.1)
  asked.length = 0
  h.player.play([{ kind: "duck", time: 3, to: 0.5, seconds: 1 }])
  assert.deepEqual(asked, [{ to: 0.5, at: 3 }, { to: 1, at: 4 }], "nothing is asked of now")
})
