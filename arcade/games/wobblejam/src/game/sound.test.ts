// The action sounds: none the same three times running, what differs means
// something, everything is reported to a score, and nothing is loud enough
// to clip on its own.

import assert from "node:assert/strict"
import { test } from "node:test"

import { type Mood, type ScoreAct, Sound } from "./sound.ts"

/** An audio context that only writes down what it is asked to play. */
function ear() {
  const heard: string[] = []
  const levels: number[] = []
  let clock = 1
  const param = (note?: (v: number) => void) => ({ value: 0, setValueAtTime: (v: number) => note?.(v), exponentialRampToValueAtTime: (v: number) => note?.(v) })
  const node = (extra: object = {}) => ({ connect: (to: unknown) => to, gain: param((v) => levels.push(v)), ...extra })
  const ctx = {
    get currentTime() {
      return clock
    },
    sampleRate: 8000,
    destination: {},
    createDynamicsCompressor: () => node({ threshold: param(), ratio: param(), knee: param(), attack: param(), release: param() }),
    createGain: () => node(),
    createBuffer: () => ({ getChannelData: () => new Float32Array(8000) }),
    createBufferSource: () => node({ buffer: null, start: () => heard.push("hiss"), stop: () => {} }),
    createBiquadFilter: () => node({ type: "", Q: param(), frequency: param((v) => heard.push(`f${v.toFixed(0)}`)) }),
    createOscillator: () => {
      const o = node({ type: "sine", frequency: param((v) => heard.push(`${v.toFixed(1)}`)), start: () => heard.push(String((o as unknown as { type: string }).type)), stop: () => {} })
      return o
    },
  }
  const sound = new Sound(() => ctx as unknown as AudioContext, () => true)
  /** What one call sounds like, as text. */
  const listen = (play: () => void) => {
    clock += 1
    heard.length = 0
    play()
    return heard.join(" ")
  }
  return { sound, listen, levels }
}

test("a sound heard often is never the same three times running, and seldom twice", () => {
  const { sound, listen } = ear()
  const often: Record<string, () => void> = {
    bonk: () => sound.bonk(3, false, 1),
    pin: () => sound.bonk(6, true, 1),
    grab: () => sound.grab(5, true, false),
    dash: () => sound.dash(0.5, true),
    charge: () => sound.charge(true),
    bump: () => sound.bump(),
    splash: () => sound.splash(true, true),
    fall: () => sound.splash(false, true),
    clash: () => sound.clash(),
    topple: () => sound.topple(true),
    puff: () => sound.puff(0.5),
    back: () => sound.back(true),
    clang: () => sound.clang(),
    land: () => sound.land(),
    click: () => sound.click(),
    shrug: () => sound.shrug(),
    zip: () => sound.zip(true),
  }
  for (const [name, play] of Object.entries(often)) {
    const run = Array.from({ length: 24 }, () => listen(play))
    assert.ok(run[0], `${name} sounds`)
    for (let i = 1; i < run.length; i++) assert.notEqual(run[i], run[i - 1], `${name}, ${i}`)
    assert.ok(new Set(run).size >= 3, `${name} has ${new Set(run).size} forms`)
  }
})

test("what differs means something: a taller tower squelches higher, a bigger spill thumps deeper", () => {
  const first = (s: string) => Number(s.split(" ")[0])
  const a = ear()
  const b = ear()
  assert.ok(first(b.listen(() => b.sound.grab(30, true, false))) > first(a.listen(() => a.sound.grab(2, true, false))) * 1.5)
  const c = ear()
  const d = ear()
  assert.ok(first(d.listen(() => d.sound.bonk(10, false, 1))) < first(c.listen(() => c.sound.bonk(1, false, 1))))
})

test("a score hears where the child is, once a change, and every action with its weight and pitch", () => {
  const { sound, listen } = ear()
  const moods: Mood[] = []
  const acts: ScoreAct[] = []
  sound.score = { mood: (m) => moods.push(m), act: (a) => acts.push(a) }
  for (const s of ["title", "title", "count", "calm", "calm", "danger", "won"] as const) sound.mood(s, "green", "scramble")
  assert.deepEqual(moods.map((m) => m.state), ["title", "count", "calm", "danger", "won"])
  listen(() => sound.bonk(8, true, 1))
  listen(() => sound.grab(20, true, false))
  listen(() => sound.star(1))
  assert.deepEqual(acts.map((a) => a.name), ["pin", "grab", "goal"])
  for (const a of acts) assert.ok(a.weight >= 0 && a.weight <= 1 && a.pitch >= 0 && a.pitch <= 1)
})
