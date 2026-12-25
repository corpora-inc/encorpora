// The score, held to what the parts hold theirs to, as far as can be told
// without hearing it (arcade/parts/music/scores.test.ts reads only its own).

import assert from "node:assert/strict"
import { readdirSync } from "node:fs"
import { test } from "node:test"

import { Conductor, type Event, type Note } from "../../../parts/music/conductor.ts"
import { ladder } from "../../../parts/music/harmony.ts"
import type { ScoreSpec } from "../../../parts/music/score.ts"
import { SCORE } from "../../../parts/music/scores/flipfinch.ts"

const s = SCORE as unknown as ScoreSpec
const notes = (events: readonly Event[]) => events.filter((e): e is Note => "voice" in e)
const looping = Object.keys(s.states).filter((x) => s.states[x]?.next === undefined)
const start = (state: string, intensity: number, seed = 3) => {
  const c = new Conductor(s, seed)
  c.set({ intensity })
  c.start(0, state)
  return c
}

test("every sound of the hand is at once, and in the scale that is sounding", () => {
  for (const state of looping)
    for (const [i, [name, spec]] of Object.entries(s.sounds).entries()) {
      const c = start(state, 0.7)
      c.advance(6)
      for (const degree of [0, 3, 8]) {
        const made = notes(c.sound(name, 5 + degree + i * 0.01, { degree }))
        if (made[0]) assert.ok(made[0].time - (5 + degree + i * 0.01) <= 0.0201, name)
        if (spec.on === "drum") continue
        for (const n of made) {
          if (n.freq === null) continue
          const f = c.at(n.time)
          const cents = 1200 * Math.log2(n.freq / f.tonic)
          assert.ok(ladder(f, spec.on).some((r) => Math.abs(((((cents - r) % 1200) + 1800) % 1200) - 600) < 0.02), `${state}: ${name}`)
        }
      }
    }
})

test("it never falls silent, whatever play is doing, and never says a bar three times", () => {
  for (const state of looping)
    for (const intensity of [0.05, 0.8]) {
      const events = start(state, intensity).advance(200)
      let end = 0
      for (const n of notes(events)) {
        assert.ok(n.time - end < 2.5, `${state}: ${(n.time - end).toFixed(1)} s of nothing at ${end.toFixed(1)}`)
        end = Math.max(end, n.time + n.seconds)
      }
      assert.ok(end > 190, state)
    }
  const events = start("play", 0.6).advance(300)
  const bars = events.filter((e) => e.kind === "bar")
  const texts = bars.slice(0, -1).map((b, i) => notes(events).filter((n) => n.time >= b.time - 1e-6 && n.time < (bars[i + 1] as { time: number }).time - 1e-6).map((n) => `${n.layer}@${Math.round((n.time - b.time) / b.step)}/${Math.round(n.freq ?? 0)}`).sort().join(" "))
  for (let i = 2; i < texts.length; i++) assert.ok(texts[i] !== texts[i - 1] || texts[i] !== texts[i - 2], `bar ${i}`)
  assert.ok(new Set(texts).size / texts.length > 0.95, "bars heard before")
})

test("a problem is calmer than play, and every layer is heard somewhere", () => {
  const busy = (state: string) => notes(start(state, 0.6).advance(90)).length
  assert.ok(busy("asking") < busy("play") * 0.75)
  const had = new Set(Object.keys(s.states).flatMap((x) => notes(start(x, 1).advance(150)).map((n) => n.layer)))
  assert.deepEqual(Object.keys(s.layers).filter((l) => !had.has(l)), [])
})

test("no other game's score has its tonic, or its scale", async () => {
  const dir = new URL("../../../parts/music/scores/", import.meta.url)
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".ts") && f !== "flipfinch.ts")) {
    const { SCORE: one, ALL = [one] } = (await import(new URL(file, dir).href)) as { SCORE: ScoreSpec; ALL?: readonly ScoreSpec[] }
    for (const o of ALL) assert.ok(o.tonic !== s.tonic && o.scale.name !== s.scale.name, file)
  }
})
