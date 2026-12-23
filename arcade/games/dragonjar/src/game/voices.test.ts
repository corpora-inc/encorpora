// A long session holds no more sound at its end than near its start: every note
// the score and the hand ask for is let go. Played on the engine's own player
// with a clock of its own, as busily as a mashing child, with the pile
// trembling at the line.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Conductor } from "../../../../parts/music/conductor.ts"
import { Player, Workshop } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/dragonjar.ts"
import type { ScoreSpec } from "../../../../parts/music/score.ts"
import { MoodRing } from "./mood.ts"
import { answer, type Band } from "./music.ts"
import { Sound } from "./sound.ts"

/** A context that counts: a note's nodes live from its making until its source has ended and it is taken off. */
function counting() {
  const ending = new Set<{ at: number; onended: (() => void) | null }>()
  const state = { now: 0, sources: 0 }
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} })
  const node = (): Record<string, unknown> => {
    const n: Record<string, unknown> = {}
    for (const name of ["gain", "frequency", "Q", "pan", "threshold", "knee", "ratio", "attack", "release", "delayTime", "playbackRate"]) n[name] = param()
    n["connect"] = (to: unknown) => to
    n["disconnect"] = () => {}
    return n
  }
  const source = () => {
    const end = { at: Number.POSITIVE_INFINITY, onended: null as (() => void) | null }
    const n = node()
    Object.defineProperty(n, "onended", { set: (f: (() => void) | null) => (end.onended = f), get: () => end.onended })
    n["start"] = () => {
      ending.add(end)
    }
    n["stop"] = (at = 0) => {
      end.at = at
    }
    return n
  }
  const ctx = {
    get currentTime() {
      return state.now
    },
    sampleRate: 48_000,
    destination: {},
    createBuffer: (_: number, length: number) => ({ duration: length / 48_000, copyToChannel() {} }),
    createBufferSource: source,
    createOscillator: source,
  }
  for (const name of ["Gain", "BiquadFilter", "StereoPanner", "DynamicsCompressor", "WaveShaper", "Delay", "Convolver"]) Object.assign(ctx, { [`create${name}`]: node })
  const run = (to: number) => {
    state.now = to
    for (const end of ending) {
      if (end.at > to) continue
      ending.delete(end)
      end.onended?.()
    }
    state.sources = ending.size
  }
  return { ctx: ctx as unknown as AudioContext, run, state }
}

test("ten busy minutes leave no more notes sounding than the first", () => {
  const score = SCORE as unknown as ScoreSpec
  const { ctx, run, state } = counting()
  const shop = new Workshop(score.voices)
  // Every note finds a second of recording at once: only how notes come and go is looked at.
  shop.get = (voice, freq) => ({ key: `${voice}:${freq}`, hz: freq ?? 440, channels: [new Float32Array(48_000)] as never })
  const player = new Player(ctx, score, shop)
  const conductor = new Conductor(score, 7)
  conductor.start(0, "calm")
  const band: Band = {
    to: (s) => conductor.to(s),
    set: (l) => conductor.set(l),
    cue: (c) => player.play(conductor.cue(c, state.now + 0.003)),
    sound: (n, how = {}) => player.play(conductor.sound(n, state.now + 0.002, how)),
    stop() {},
  }
  const sound = new Sound(() => null)
  sound.score.listen(answer(band))
  const mood = new MoodRing()
  const most: number[] = []
  const DT = 0.05
  for (let frame = 0; frame * DT < 600; frame++) {
    const minute = Math.floor((frame * DT) / 60)
    run(frame * DT)
    if (frame % 9 === 0) sound.drop(frame % 5)
    if (frame % 4 === 0) sound.land(frame % 9, 6)
    if (frame % 11 === 0) sound.merge(frame % 9, 1 + (frame % 6))
    if (frame % 13 === 0) sound.match(1 + (frame % 5))
    if (frame % 300 === 0) sound.newKind()
    if (frame % 900 === 450) sound.roar("ember")
    sound.score.enter(mood.feel(DT, 1, frame % 7 < 3 ? 0.15 : 0))
    sound.score.feel({ tension: 1, intensity: 1, progress: 1 })
    player.play(conductor.advance(state.now + 0.24))
    most[minute] = Math.max(most[minute] ?? 0, state.sources)
  }
  const first = most[0] as number
  assert.ok(first > 10, `it plays: ${first}`)
  for (const [minute, n] of most.entries()) assert.ok(n <= first * 1.5, `minute ${minute + 1}: ${n} at once, ${first} in the first (${most})`)
})
