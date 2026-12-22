// The action sounds: nothing comes out the same three times running, a kind has
// its own pitch, and a chain climbs.

import assert from "node:assert/strict"
import { test } from "node:test"

import { type Listener, Score } from "./score.ts"
import { DROP_HZ, hz, Sound } from "./sound.ts"

/** An audio context that writes down every note asked of it. */
function recorder() {
  const notes: { hz: number; length: number }[] = []
  const param = (note?: { hz: number; length: number }) => ({
    value: 0,
    setValueAtTime(v: number) {
      if (note) note.hz = v
    },
    exponentialRampToValueAtTime() {},
  })
  const node = () => {
    const n: Record<string, unknown> = { gain: param(), threshold: param(), ratio: param(), delayTime: param(), frequency: param(), Q: param() }
    n["connect"] = (to: unknown) => to
    return n
  }
  const ctx = {
    currentTime: 0,
    sampleRate: 100,
    destination: {},
    createGain: node,
    createDynamicsCompressor: node,
    createDelay: node,
    createBiquadFilter: node,
    createBuffer: () => ({ getChannelData: () => new Float32Array(100) }),
    createBufferSource: () => ({ ...node(), start() {}, stop() {} }),
    createOscillator: () => {
      const note = { hz: 0, length: 0 }
      notes.push(note)
      return { ...node(), frequency: param(note), start() {}, stop(t: number) {
        note.length = t
      } }
    },
  }
  return { notes, sound: new Sound(() => ctx as unknown as AudioContext, () => true) }
}

test("the same drop, landing, press or merge never sounds the same twice within seven", () => {
  for (const play of [(s: Sound) => s.drop(1), (s: Sound) => s.click(), (s: Sound) => s.merge(3, 1), (s: Sound) => s.bumper(), (s: Sound) => s.warn(0.5)]) {
    const { notes, sound } = recorder()
    const heard: string[] = []
    for (let i = 0; i < 7; i++) {
      notes.length = 0
      play(sound)
      heard.push(JSON.stringify(notes))
    }
    assert.equal(new Set(heard).size, 7)
  }
})

test("a bigger creature is let go on a lower note, further apart than any lean", () => {
  for (let i = 1; i < DROP_HZ.length; i++) assert.ok(1200 * Math.log2((DROP_HZ[i - 1] as number) / (DROP_HZ[i] as number)) > 200)
})

test("the scale climbs", () => {
  for (let i = 1; i < 16; i++) assert.ok(hz(i) > hz(i - 1), `step ${i}`)
})

test("a score hears the states and the acts, each state once", () => {
  const score = new Score()
  const heard: string[] = []
  const listener: Listener = { state: (now, before) => heard.push(`${before}>${now}`), tension: (t) => heard.push(`t${t}`), act: (act, weight, step) => heard.push(`${act} ${weight} ${step}`) }
  score.listen(listener)
  score.enter("calm")
  score.enter("calm")
  score.feel(0.5)
  score.feel(0.51)
  score.act("merge", 3, 2)
  assert.deepEqual(heard, ["title>calm", "t0.5", "merge 1 2"])
})
