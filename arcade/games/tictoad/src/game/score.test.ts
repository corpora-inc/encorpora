// The score, held to what can be told without hearing it: what
// arcade/parts/music/scores.test.ts asks of the scores beside it.

import assert from "node:assert/strict"
import { readdirSync } from "node:fs"
import { test } from "node:test"

import { Conductor, type Event, type Note } from "../../../../parts/music/conductor.ts"
import { ladder } from "../../../../parts/music/harmony.ts"
import { rehearse, Workshop } from "../../../../parts/music/index.ts"
import type { ScoreSpec } from "../../../../parts/music/score.ts"
import { SCORE } from "./score.ts"

const s: ScoreSpec = SCORE
const notes = (events: readonly Event[]) => events.filter((e): e is Note => "voice" in e)
const states = Object.keys(s.states)
const looping = states.filter((x) => s.states[x]?.next === undefined)

test("every note and every sound of the hand is in tune", () => {
  for (const state of states) {
    const c = new Conductor(s, 2)
    c.set({ intensity: 0.8, danger: 0.8, progress: 0.8 })
    c.start(0, state)
    const near = (n: Note, at: number) => {
      const f = c.at(at)
      const cents = 1200 * Math.log2((n.freq as number) / f.tonic)
      const { period } = f.scale
      return [...ladder(f, "scale"), ...f.tones.map((x) => x.cents)].some((r) => Math.abs(((((cents - r) % period) + period * 1.5) % period) - period / 2) < 0.02)
    }
    for (let i = 0; i < 60; i++) {
      const now = 1 + i * 0.37
      for (const n of notes(c.advance(now + 0.24))) if (n.freq !== null && n.kind === "music") assert.ok([0, 0.06, -0.06].some((d) => near(n, n.time + d)), `${state}: ${n.layer}`)
      const names = Object.keys(s.sounds)
      const name = names[i % names.length] as string
      for (const n of notes(c.sound(name, now, { degree: i % 9, weight: 0.6 }))) if (n.freq !== null && s.sounds[name]?.on !== "drum") assert.ok(near(n, n.time), `${state}: ${name}`)
    }
  }
})

test("ten minutes of play: no bar three times running, few heard before, no hole", () => {
  const c = new Conductor(s, 4)
  c.start(0, "play")
  const events: Event[] = []
  for (let now = 0; now < 600; now += 0.5) {
    c.set({ intensity: 0.5 + 0.4 * Math.sin(now / 20), progress: now / 600 })
    events.push(...c.advance(now + 0.5))
  }
  const music = notes(events)
  const bars = events.filter((e) => e.kind === "bar")
  const texts = bars.slice(0, -1).map((b, i) => music.filter((n) => n.time >= b.time - 1e-6 && n.time < (bars[i + 1] as { time: number }).time - 1e-6).map((n) => `${n.layer}@${Math.round((n.time - b.time) / b.step)}/${Math.round(n.freq ?? 0)}`).sort().join(" "))
  for (let i = 2; i < texts.length; i++) assert.ok(texts[i] !== texts[i - 1] || texts[i] !== texts[i - 2], `bar ${i}`)
  assert.ok(new Set(texts).size / texts.length > 0.95)
})

test("quiet play is not silence, a problem is calmer than play, every layer is heard", () => {
  const had = new Set<string>()
  const count = (state: string, intensity: number, danger: number) => {
    const c = new Conductor(s, 8)
    c.set({ intensity, danger, progress: 0 })
    c.start(0, state)
    let end = 0
    const all = notes(c.advance(120))
    for (const n of all) {
      had.add(n.layer)
      if (looping.includes(state)) assert.ok(n.time - end < 2.5, `${state}: nothing at ${end.toFixed(1)}`)
      end = Math.max(end, n.time + n.seconds)
    }
    return all.length
  }
  for (const state of states) for (const [i, d] of [[0.05, 0], [1, 1]] as const) count(state, i, d)
  assert.ok(count("problem", 0.6, 0) < count("play", 0.6, 0) * 0.75)
  assert.deepEqual(Object.keys(s.layers).filter((l) => !had.has(l)), [])
})

test("its instruments are sound, and fit in memory", () => {
  const shop = new Workshop(s.voices)
  for (const _ of rehearse(s, 1, "title", shop)) void _
  shop.work(Number.POSITIVE_INFINITY)
  assert.ok(shop.size < 28e6, `${(shop.size / 1e6).toFixed(1)} MB`)
})

test("no other score has its tonic, or its system in its meter", async () => {
  const dir = new URL("../../../../parts/music/scores/", import.meta.url)
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))) {
    const { SCORE: other } = (await import(new URL(file, dir).href)) as { SCORE: ScoreSpec }
    if (other.id === s.id) continue
    assert.notEqual(other.tonic, s.tonic, file)
    assert.ok(other.scale.name !== s.scale.name || other.meter.groups.join() !== s.meter.groups.join(), file)
  }
})
