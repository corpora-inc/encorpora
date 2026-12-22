// The child's notes against the engine's clock, with no sound: the live tick
// is every 50 ms or later, 240 ms ahead (parts/music/index.ts), and so is this.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Event, Note } from "../../../../parts/music/conductor.ts"
import { ALL, type BedScore } from "../../../../parts/music/scores/beatbloom.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { fakeArcade } from "../../../../parts/seam/fake.ts"
import { BEDS, bedOf, firstPot, newPot, type Pot, put, ROWS } from "../core/bed.ts"
import { gust, WINDS, windOf } from "../core/winds.ts"
import { NEAR, SEEDS, Sequencer } from "./sequencer.ts"
import { bandOf } from "./sound.ts"

const AHEAD = 0.24
const isNote = (e: Event): e is Note => "voice" in e
const mine = (list: readonly Event[]) => list.filter(isNote).filter((n) => n.kind === "music" && /^(tune|drums):/.test(n.layer))

/** A band that is ticked as a page ticks it: late, unevenly, never early. */
function band(bed: number, pot: Pot, state = "play") {
  const seq = new Sequencer(ALL[bed] as BedScore, 5)
  seq.growing = pot
  seq.start(0.06, state)
  const all: Event[] = []
  const rng = new Rng(bed + 3)
  let now = 0
  let next = 0
  const run = (to: number, each: (events: readonly Event[]) => void = () => {}) => {
    while (next <= to) {
      now = next
      seq.resync(now)
      const out = seq.advance(now + AHEAD)
      for (const n of out) if (isNote(n)) assert.ok(n.time >= now - 1e-9, `${n.layer} is handed out ${(now - n.time).toFixed(3)} s late`)
      all.push(...out)
      each(out)
      next = now + 0.05 + rng.next() * 0.08
    }
    now = to
  }
  const bars = () => all.filter((e) => e.kind === "bar")
  const tap = (what: "plant" | "pull", kind: "tune" | "drums", col: number, row: number, at = now) => {
    put(pot[kind], col, row, what === "plant")
    seq.touched = { what, kind, col, row }
    const out = seq.sound(what === "pull" ? "pull" : kind === "tune" ? (SEEDS[pot.seed] as string) : "low", at, { degree: row, weight: 0.75 })
    all.push(...out)
    return out
  }
  return { seq, all, run, bars, tap }
}
const filled = (bed: number): Pot => {
  const pot = newPot(1, bed)
  for (let c = 0; c < 8; c++) {
    put(pot.tune, c, (c * 2) % ROWS, true)
    put(pot.tune, c, (c * 3 + 1) % ROWS, true)
    put(pot.drums, c, c % 3, true)
  }
  return pot
}

test("every flower sounds once each time the light passes, exactly on its column, in every bed and at every water", () => {
  for (const [bed, { cols, id }] of BEDS.entries())
    for (const state of ["play", "slow", "quick"]) {
      const pot = filled(bed)
      const b = band(bed, pot, state)
      b.run(40)
      const bars = b.bars().slice(0, -1)
      assert.ok(bars.length > 8)
      const want = bars.flatMap((bar) => {
        assert.ok(bar.kind === "bar")
        return Array.from({ length: cols }, (_, c) => bar.time + c * bar.step).flatMap((time, c) => [...[0, 1, 2, 3, 4].filter((r) => ((pot.tune[c] as number) >> r) & 1).map((r) => `tune:${c}:${r}@${time.toFixed(9)}`), ...[0, 1, 2].filter((r) => ((pot.drums[c] as number) >> r) & 1).map((r) => `drums:${c}:${r}@${time.toFixed(9)}`)])
      })
      const end = bars.at(-1)?.time ?? 0
      const last = end + cols * ((bars.at(-1) as { step: number }).step) - 1e-6
      const got = mine(b.all).filter((n) => n.time < last).map((n) => `${n.layer}@${n.time.toFixed(9)}`)
      assert.deepEqual(got.sort(), want.sort(), `${id}, ${state}`)
    }
})

test("every flower and every petal is in its bed's own tuning, by ratio", () => {
  // Written out here a second time, from the ratios and not from the score.
  const ratios = [[1, 9 / 8, 5 / 4, 3 / 2, 7 / 4], [1, 8 / 7, 21 / 16, 3 / 2, 12 / 7], [1, 9 / 8, 5 / 4, 3 / 2, 15 / 8], [0, 150, 294, 498, 702, 792, 996].map((c) => 2 ** (c / 1200)), [1, 7 / 6, 8 / 6, 9 / 6, 10 / 6, 11 / 6]]
  for (const [bed, scale] of ratios.entries())
    for (const w of WINDS)
      for (const seed of [0, 1, 2]) {
        const pot = { ...filled(bed), seed, wind: w.id }
        const b = band(bed, pot)
        b.run(12)
        const { tonic } = ALL[bed] as BedScore
        let petals = 0
        for (const n of b.all.filter(isNote)) {
          const [kind, , row] = n.layer.split(":")
          if (kind === "tune") assert.ok(Math.abs((n.freq as number) / (tonic * 2 * (scale[Number(row)] as number)) - 1) < 1e-6, `${bed} ${n.layer}`)
          if (kind !== "wind") continue
          petals++
          const up = Math.log2((n.freq as number) / tonic)
          assert.ok(scale.some((r) => Math.abs(up - Math.log2(r) - Math.round(up - Math.log2(r))) < 1e-6), `${w.id} in ${bed}`)
        }
        assert.equal(petals > 0, w.id !== "still", w.id)
      }
})

test("what is planted sounds now, and the same note comes back with the light", () => {
  for (let bed = 0; bed < BEDS.length; bed++) {
    const b = band(bed, newPot(1, bed))
    b.run(5.03)
    const first = b.tap("plant", "tune", 3, 2).filter(isNote)[0] as Note
    assert.ok(first.time - 5.03 <= 0.0121 && first.time >= 5.03)
    b.run(12)
    const loop = mine(b.all)
    assert.ok(loop.length >= 2)
    for (const n of loop) assert.ok(Math.abs((n.freq as number) - (first.freq as number)) < 1e-6 && n.voice === first.voice)
  }
})

test("planted anywhere ahead of the light, however near, it is never missed and never stumbles", () => {
  const { cols } = bedOf(0)
  for (let i = 0; i < 120; i++) {
    const at = 6 + i * 0.023
    const b = band(0, newPot(1))
    b.run(at)
    const bar = b.bars().findLast((x) => x.time <= at) as { time: number; step: number }
    // The column the light comes to next, or the one after.
    const col = Math.ceil((at - bar.time) / bar.step) + (i % 2)
    if (col >= cols) continue
    const due = bar.time + col * bar.step
    const now = b.tap("plant", "tune", col, 1).filter(isNote)[0] as Note
    b.run(at + 1.6)
    const heard = [now, ...mine(b.all)].map((n) => n.time)
    const near = heard.filter((t) => Math.abs(t - due) < 1e-6)
    if (due - at > NEAR) assert.equal(near.length, 1, `planted ${(due - at).toFixed(3)} s before the light: heard ${near.length} times with it`)
    const gaps = heard.sort((a, z) => a - z).slice(1).map((t, k) => t - (heard[k] as number))
    assert.ok(gaps.every((d) => d > NEAR - 0.013), `${Math.min(...gaps).toFixed(3)} s between two of one flower`)
  }
})

test("a bed planted full is no louder at any moment than one flower", () => {
  const power = (tune: number) => {
    const pot = newPot(1)
    pot.tune.fill(tune)
    const b = band(0, pot)
    b.run(3)
    return mine(b.all).filter((n) => n.layer.startsWith("tune:1:")).reduce((sum, n) => sum + n.gain ** 2, 0)
  }
  assert.ok(Math.abs(power(0b11111) / power(1) - 1) < 1e-9)
})

test("pulled, it is taken back out of the time already handed out", () => {
  const b = band(0, firstPot(1))
  b.run(5)
  const out = b.tap("pull", "tune", 4, 2)
  assert.deepEqual(out.filter((e) => e.kind === "release").map((e) => (e.kind === "release" ? [e.layer, e.time] : [])), [["tune:4:2", 5]])
  const before = mine(b.all).length
  b.run(12)
  assert.ok(mine(b.all).slice(before).every((n) => n.layer !== "tune:4:2"))
})

test("a page that froze: the tune goes on where it was, with nothing in a burst", () => {
  const b = band(0, filled(0))
  b.run(5)
  const n = b.all.length
  b.seq.resync(9)
  const out = b.seq.advance(9 + AHEAD)
  assert.ok(mine(out).every((x) => x.time >= 9))
  assert.ok(mine(out).length <= 6, `${mine(out).length} at once, of ${n}`)
})

test("the water changes on the round, and the flowers keep to it", () => {
  const pot = filled(0)
  const b = band(0, pot)
  b.run(5)
  b.seq.to("quick")
  b.run(14)
  const steps = b.bars().map((x) => (x as { step: number }).step)
  assert.ok(Math.abs((steps[0] as number) / (steps.at(-1) as number) - 4 / 3) < 1e-9)
  const bars = b.bars()
  for (let i = 1; i < bars.length; i++) assert.ok(Math.abs((bars[i]?.time as number) - (bars[i - 1]?.time as number) - 8 * (steps[i - 1] as number)) < 1e-9, "no round is cut")
})

test("on the title and under a problem the bed is still", () => {
  for (const state of ["title", "problem"]) {
    const b = band(0, filled(0), state)
    b.run(12)
    assert.equal(b.all.filter(isNote).filter((n) => /^(tune|drums):|^wind$/.test(n.layer)).length, 0, state)
  }
})

test("a wind plays in the round it says, and no petal is off its place", () => {
  for (const w of WINDS) {
    const pot = { ...firstPot(1), wind: w.id }
    const b = band(0, pot)
    b.run(24)
    const bars = b.bars().slice(0, -2) as { time: number; step: number }[]
    const want = bars.flatMap((bar, turn) => gust(windOf(w.id), pot.tune, 8, turn).map((p) => (bar.time + p.at * bar.step).toFixed(6)))
    const end = (bars.at(-1) as { time: number; step: number }).time + 8 * (bars.at(-1) as { step: number }).step - 1e-6
    assert.deepEqual(b.all.filter(isNote).filter((n) => n.layer === "wind" && n.time < end).map((n) => n.time.toFixed(6)).sort(), want.sort(), w.id)
  }
})

test("the band the game makes has our conductor in it, and says where the light is", () => {
  const { arcade } = fakeArcade()
  const { band: live, seq } = bandOf(arcade, ALL[0] as BedScore, 3)
  assert.equal(Reflect.get(live, "conductor"), seq)
  // What `Music` asks of a conductor and this one changes: if the engine calls these something else, nothing would be heard.
  for (const name of ["start", "advance", "resync", "where", "sound"]) assert.equal(typeof Reflect.get(Object.getPrototypeOf(Object.getPrototypeOf(seq)), name), "function", name)
  seq.start(0, "play")
  seq.advance(3)
  seq.where(1)
  const at = seq.light()
  assert.ok(at && Math.abs(at.col - 1 / at.step) < 1e-9 && at.turn === 0)
  seq.where(2.7)
  assert.equal(seq.light()?.turn, 1)
})

/** Enough of an AudioContext for the engine's player to write to. Its clock moves only when told. */
function context() {
  const started: { at: number; hz: number }[] = []
  const param = (): object => new Proxy({ value: 0 } as Record<string, unknown>, { get: (o, k) => (k === "value" ? o["value"] : (v: number) => {
    if (k === "setValueAtTime") o["value"] = v
  }) })
  const node = (more: object = {}): object => {
    const params = new Map<string, object>()
    return new Proxy(more, {
      get: (o, k: string) => {
        if (k in o) return (o as Record<string, unknown>)[k]
        if (k === "connect") return (to: unknown) => to
        if (/^(disconnect|start|stop)$/.test(k)) return () => {}
        if (!params.has(k)) params.set(k, param())
        return params.get(k)
      },
      set: () => true,
    })
  }
  const ctx: Record<string, unknown> = { currentTime: 0, sampleRate: 48_000, state: "running", destination: node(), addEventListener: () => {}, removeEventListener: () => {}, createBuffer: (n: number, length: number, rate: number) => ({ duration: length / rate, length, numberOfChannels: n, copyToChannel: () => {}, getChannelData: () => new Float32Array(length) }) }
  const audio = new Proxy(ctx, { get: (o, k: string) => (k in o ? o[k] : k === "createBufferSource" ? () => node({ start: (at: number) => started.push({ at, hz: 0 }) }) : () => node()) })
  return { audio: audio as unknown as AudioContext, started, to: (t: number) => (ctx["currentTime"] = t) }
}

test("through the engine's own live player: a flower planted is written to the context at once", () => {
  const { audio, started, to } = context()
  const { arcade, state } = fakeArcade({ settings: { sound: true } })
  const { band: live, seq } = bandOf({ ...arcade, settings: state.settings, on: arcade.on, audio: () => audio } as typeof arcade, ALL[0] as BedScore, 3)
  const pot = newPot(1)
  seq.growing = pot
  live.start("play")
  const tick = Reflect.get(live, "tick") as () => void
  const run = (from: number, till: number) => {
    for (let t = from; t < till; t += 0.05) {
      to(t)
      tick.call(live)
    }
  }
  // It may wait for its instruments first, as long as it likes in this clock.
  for (let i = 0; i < 400 && live.beat() === null; i++) run(0, 0.05)
  assert.ok(live.beat(), "it plays")
  run(0, 6)
  put(pot.tune, 3, 2, true)
  seq.touched = { what: "plant", kind: "tune", col: 3, row: 2 }
  const before = started.length
  live.sound("one", { degree: 2 })
  assert.ok(started.length > before, "nothing was written")
  const late = (started[before] as { at: number }).at - audio.currentTime
  assert.ok(late >= 0 && late < 0.015, `${late}`)
  assert.ok(live.beat())
  const light = seq.light()
  assert.ok(light && light.col >= 0 && light.col < 8)
  run(6, 12)
  live.stop()
})
