// The desk against a pretend AudioContext that keeps the graph and what was
// scheduled: what is loud, what is silent, and that nothing repeats.

import assert from "node:assert/strict"
import { test } from "node:test"

import { bed, bell, type Beat, Desk, type DeskSpec, drum, limiterCurve, midi, pad, plucked, scale, Sparse, talker, Tune, type TuneSpec, Vary } from "./index.ts"

type Param = { value: number; sets: [string, number, number][] }
type FakeNode = { kind: string; to: (FakeNode | Param)[]; [more: string]: unknown }

function fakeContext() {
  const nodes: FakeNode[] = []
  const param = (): Param & Record<string, unknown> => {
    const p: Param & Record<string, unknown> = { value: 0, sets: [] }
    for (const how of ["setValueAtTime", "exponentialRampToValueAtTime", "setTargetAtTime"]) p[how] = (v: number, t: number) => p.sets.push([how, v, t])
    p["cancelScheduledValues"] = () => {}
    return p
  }
  const node = (kind: string, more: object = {}) => {
    const n: FakeNode = { kind, to: [], ...more }
    n["connect"] = (to: FakeNode) => {
      n.to.push(to)
      return to
    }
    nodes.push(n)
    return n
  }
  const source = (kind: string) => () => node(kind, { frequency: param(), start: (t: number) => t, stop: (t: number) => t })
  const ctx = {
    currentTime: 1,
    sampleRate: 100,
    state: "running",
    destination: node("destination"),
    createGain: () => node("gain", { gain: param() }),
    createDynamicsCompressor: () => node("compressor", { threshold: param(), ratio: param() }),
    createWaveShaper: () => node("shaper"),
    createBiquadFilter: () => node("filter", { frequency: param(), Q: param() }),
    createDelay: () => node("delay", { delayTime: param() }),
    createOscillator: source("osc"),
    createBufferSource: source("noise"),
    createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
  }
  const of = (kind: string) => nodes.filter((n) => n.kind === kind)
  const freqs = () => of("osc").map((n) => Math.round((n["frequency"] as Param).sets[0]?.[1] ?? 0))
  return { ctx: ctx as unknown as AudioContext & { currentTime: number }, nodes, of, freqs, set: ctx }
}
const spec: DeskSpec<"music"> = { level: 0.6, squeeze: { threshold: -15, ratio: 4 }, room: { kind: "echo", time: 0.2, back: 0.3, dull: 2000 }, wet: 0.3, buses: { music: { level: 0.4, send: 0.5 } } }
function desk(on = true) {
  const fake = fakeContext()
  const state = { on, made: 0 }
  const context = () => {
    state.made += 1
    return fake.ctx
  }
  const d = new Desk<"music">({ context, enabled: () => state.on }, spec)
  return { ...fake, d, state }
}

test("with sound off, or no Web Audio, nothing is made and nothing breaks", () => {
  const { d, state, nodes } = desk(false)
  const before = nodes.length
  d.tone({ freq: 440, length: 1, level: 0.2, wave: "sine", attack: 0.01 })
  d.setBus("music", 1)
  d.duck("music", 0.3, 1)
  assert.equal(d.now, null)
  assert.equal(d.running, false)
  assert.deepEqual([state.made, nodes.length], [0, before])
  const none = new Desk({ context: () => null, enabled: () => true }, { ...spec, buses: {} })
  none.hiss({ from: 100, to: 200, length: 1, level: 1, attack: 0.1, filter: "bandpass", q: 1 })
})

test("everything heard goes through the squeeze and the limiter, and only that way", () => {
  const { d, of, nodes } = desk()
  d.tone({ freq: 440, length: 1, level: 0.2, wave: "sine", attack: 0.01 }, { room: true })
  d.hiss({ from: 100, to: 200, length: 1, level: 1, attack: 0.1, filter: "bandpass", q: 1 }, { bus: "music" })
  const out = of("destination")[0] as FakeNode
  assert.deepEqual(nodes.filter((n) => n.to.includes(out)).map((n) => n.kind), ["shaper"])
  const reaches = (n: FakeNode, seen = new Set<FakeNode>()): boolean => n === out || (!seen.has(n) && (seen.add(n), n.to.some((t) => "kind" in t && reaches(t, seen))))
  for (const n of [...of("osc"), ...of("noise")]) assert.ok(reaches(n), n.kind)
})

test("the limiter leaves ordinary sound exactly alone, and nothing passes full", () => {
  const curve = limiterCurve()
  for (let i = 0; i < curve.length; i++) {
    const x = ((i / (curve.length - 1)) * 2 - 1) * 4
    const y = curve[i] as number
    assert.ok(Math.abs(y) <= 1)
    if (Math.abs(x) < 0.88) assert.ok(Math.abs(x - y) < 1e-6)
    if (i > 0) assert.ok(y >= (curve[i - 1] as number))
  }
})

test("a note begins and ends at nothing, so it never clicks", () => {
  const { d, of } = desk()
  d.tone({ freq: 440, length: 0.5, level: 0.2, wave: "sine", attack: 0.01, at: 0.25, bend: 0.5, bendOver: 0.8 })
  const env = (of("osc")[0] as FakeNode).to[0] as unknown as { gain: Param }
  assert.deepEqual(env.gain.sets.map(([, v, t]) => [v, Number(t.toFixed(3))]), [[0.0001, 1.25], [0.2, 1.26], [0.0001, 1.75]])
  const pitch = (of("osc")[0] as FakeNode)["frequency"] as Param
  assert.deepEqual(pitch.sets.map(([, v, t]) => [v, Number(t.toFixed(3))]), [[440, 1.25], [220, 1.65]])
})

test("a maker without a character is refused", () => {
  const { d } = desk()
  const one = { ratio: 1, level: 1, wave: "sine", length: 1 } as const
  assert.throws(() => plucked(d, { partials: [one], attack: 0.01, room: true }), /character/)
  assert.throws(() => bell(d, { partials: [one, { ...one, ratio: 2 }, { ...one, ratio: 3 }], room: true }), /organ/)
  assert.throws(() => pad(d, { partials: [one, one], attack: 0.01, soften: 3, room: true }), /pluck/)
  assert.throws(() => new Desk({ context: () => null, enabled: () => true }, { ...spec, room: { kind: "echo", time: 1, back: 1, dull: 100 } }), /never ends/)
})

test("an instrument plays its partials: shares of the note, or lengths of their own", () => {
  const { d, of, freqs } = desk()
  const pluck = plucked(d, { attack: 0.006, room: true, partials: [{ ratio: 1, level: 1, wave: "triangle", length: 1 }, { ratio: 5.1, level: 0.25, wave: "sine", length: { seconds: 0.04 } }] })
  pluck(200, { level: 0.2, length: 0.7 })
  assert.deepEqual(freqs(), [200, 1020])
  const ends = of("osc").map((n) => Number((((n.to[0] as unknown as { gain: Param }).gain.sets[2] as [string, number, number])[2] - 1).toFixed(3)))
  assert.deepEqual(ends, [0.7, 0.04])
})

test("no two hits or words are quite alike", () => {
  const { d, freqs } = desk()
  const hit = drum(d, { body: { freq: 120, drop: 0.5, length: 0.1, level: 0.3, wave: "sine" }, stick: { from: 900, to: 300, length: 0.05, level: 0.1, q: 1 }, wander: 0.2, room: false })
  for (let i = 0; i < 12; i++) hit()
  assert.ok(new Set(freqs()).size > 6)
  const say = talker(d, { pitch: 700, wave: "sine", bend: 1.3, length: 0.08, syllables: 3, pace: 1.35, lilt: 0.09, wander: 0.06 })
  say(0.1)
  const last = freqs().slice(-3) as [number, number, number]
  assert.equal(last[0], last[2])
  assert.ok(last[1] > last[0])
})

test("a bed is silent until told, then one source however often it is told", () => {
  const { d, of } = desk()
  const wind = bed(d, { filter: "lowpass", freq: 500, q: 1 })
  wind(0)
  assert.equal(of("noise").length, 0)
  for (let i = 0; i < 5; i++) wind(0.1, 800)
  assert.equal(of("noise").length, 1)
})

test("a scale climbs octaves and goes below its root", () => {
  const s = scale(220, [0, 2, 4, 7, 9])
  assert.deepEqual([0, 5, -5, 10].map((n) => Math.round(s(n))), [220, 440, 110, 880])
  for (let i = -8; i < 12; i++) assert.ok(s(i) < s(i + 1))
  assert.equal(Math.round(midi(60)), 262)
})

test("never the same take twice running, and every take is used", () => {
  const v = new Vary()
  const seen = new Set<number>()
  let last = -1
  for (let i = 0; i < 300; i++) {
    const n = v.of(4)
    assert.notEqual(n, last)
    assert.ok(n >= 0 && n < 4)
    seen.add(n)
    last = n
  }
  assert.equal(seen.size, 4)
  assert.equal(v.of(1), 0)
  let was = 0
  for (let i = 0; i < 300; i++) {
    const f = v.about(1000, 0.06)
    assert.ok(f >= 940 && f <= 1060)
    assert.ok(Math.abs(f - was) > 15, "a child hears the difference")
    was = f
  }
})

test("a crowd is thinned to a patter", () => {
  const { d, set } = desk()
  const sparse = new Sparse(d)
  let n = 0
  for (let i = 0; i < 100; i++) {
    set.currentTime = 1 + i * 0.01
    if (sparse.ok("land", 0.1)) n += 1
  }
  assert.ok(n >= 9 && n <= 11, String(n))
})

function tune(more: { swing?: number; rush?: number } = {}) {
  const { d, set } = desk()
  void d.now
  const beats: (Beat & { when: number })[] = []
  const music: TuneSpec = { tempo: 240, stepsInBar: 4, swing: 0, rush: 0.5, play: (b) => beats.push({ ...b, when: set.currentTime + b.at }), ...more }
  const t = new Tune(d, music)
  const run = (seconds: number) => {
    for (const end = set.currentTime + seconds; set.currentTime < end; set.currentTime += 1 / 60) t.tick()
  }
  return { t, beats, run, set }
}

test("the tune keeps time on the audio clock, counts its bars, and swings", () => {
  const { t, beats, run } = tune({ swing: 0.3 })
  run(1)
  assert.equal(beats.length, 0, "not before it is started")
  t.start()
  run(4)
  assert.ok(Math.abs(beats.length - 16) <= 1, String(beats.length))
  assert.deepEqual([beats[5]?.bar, beats[5]?.inBar], [1, 1])
  assert.ok(Math.abs((beats[2]?.when ?? 0) - (beats[0]?.when ?? 0) - 0.5) < 1e-6)
  assert.ok(Math.abs((beats[1]?.when ?? 0) - (beats[0]?.when ?? 0) - 0.325) < 1e-6)
})

test("tension quickens it, and after a pause it goes on from here, with no burst", () => {
  const { t, beats, run, set } = tune()
  t.start()
  run(2)
  const calm = beats.length
  t.tension = 1
  run(2)
  assert.ok(beats.length - calm > calm * 1.3)
  const before = beats.length
  set.currentTime += 60
  t.tick()
  assert.ok(beats.length - before <= 2)
  set.state = "suspended"
  run(1)
  assert.ok(beats.length - before <= 2, "held by the kit, it writes nothing")
})
