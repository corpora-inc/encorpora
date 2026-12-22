import assert from "node:assert/strict"
import { test } from "node:test"

import { Conductor, type Event, type Note } from "./conductor.ts"
import { ladder } from "./harmony.ts"
import { defineScore, type ScoreSpec } from "./score.ts"
import { SCORE as chase } from "./scores/chase.ts"
import { SCORE as dragonjar } from "./scores/dragonjar.ts"
import { SCORE as stones } from "./scores/stones.ts"
import { SCORE as tidepool } from "./scores/tidepool.ts"

const SCORES = [tidepool, chase, stones] as unknown as ScoreSpec[]
const looping = (s: ScoreSpec) => Object.entries(s.states).flatMap(([name, x]) => (x.next === undefined ? [name] : []))
const notes = (events: readonly Event[]) => events.filter((e): e is Note => "voice" in e)
/** As a game drives it: a little at a time. */
function run(c: Conductor, from: number, to: number, at: (t: number) => void = () => {}): Event[] {
  const out: Event[] = []
  for (let t = from; t < to; t += 0.05) {
    at(t)
    out.push(...c.advance(t + 0.24))
  }
  return out
}

test("the same seed is the same music, note for note; another seed is not", () => {
  for (const s of SCORES) {
    const play = (seed: number) => {
      const c = new Conductor(s, seed)
      c.start(0, looping(s)[1] as string)
      return run(c, 0, 90, (t) => c.set({ intensity: t / 90 }))
    }
    assert.deepEqual(play(5), play(5))
    assert.notDeepEqual(play(5), play(6))
  }
})

test("how often the clock is read changes nothing", () => {
  const s = tidepool as unknown as ScoreSpec
  const a = new Conductor(s, 3)
  const b = new Conductor(s, 3)
  a.start(0, "play")
  b.start(0, "play")
  const slow = [...a.advance(20), ...a.advance(60)]
  const fast = run(b, 0, 60).filter((e) => e.time < 60)
  assert.deepEqual(notes(fast).map((n) => [n.time, n.freq]), notes(slow).map((n) => [n.time, n.freq]))
})

test("a change of state lands on a bar, or on a beat for one that cannot wait, and never in the past", () => {
  for (const s of SCORES)
    for (const [i, name] of Object.keys(s.states).entries())
      for (const asked of [3.1, 7.77, 12.346]) {
        const from = looping(s).find((x) => x !== name) as string
        const c = new Conductor(s, 40 + i)
        c.start(0, from)
        let lands = 0
        let done = false
        const events = run(c, 0, 30, (t) => {
          if (!done && t >= asked) {
            done = true
            lands = c.to(name)
          }
        })
        const change = events.find((e) => e.kind === "state" && e.state === name) as { time: number }
        assert.ok(Math.abs(change.time - lands) < 1e-6, `${s.id} ${name}: said ${lands}, landed ${change.time}`)
        assert.ok(lands > asked, "in time to be played")
        const bars = events.filter((e) => e.kind === "bar")
        // The new state starts a bar of its own, and where it cut in is a beat of the old one.
        assert.ok(bars.some((b) => Math.abs(b.time - lands) < 1e-6 && b.state === name))
        const before = bars.filter((b) => b.time < lands - 1e-6).at(-1) as { time: number; step: number }
        const into = (lands - before.time) / before.step
        const beats = [0]
        for (const g of s.meter.groups) beats.push((beats.at(-1) as number) + g)
        assert.ok(beats.some((b) => Math.abs(b - into) < 1e-4), `${s.id} ${name} landed ${into} steps in`)
        if ((s.states[name]?.land ?? "bar") === "bar") assert.ok(Math.abs(into - s.meter.steps) < 1e-4)
        // Soon: no child waits more than two bars for the music to notice.
        assert.ok(lands - asked < before.step * s.meter.steps * 2 + 0.3)
      }
})

test("asked at any moment, even just before a bar line, it says when the change really comes", () => {
  const base = tidepool as unknown as ScoreSpec
  const long = (60 / base.bpm / 4) * 12
  for (const land of ["beat", "bar", "phrase"] as const) {
    const s: ScoreSpec = { ...base, rush: 0, states: { ...base.states, cove: { ...(base.states["cove"] as ScoreSpec["states"][string]), land } } }
    for (let asked = 3 * long - 0.4; asked < 3 * long + 0.1; asked += 0.013) {
      const c = new Conductor(s, 1)
      c.start(0, "play")
      let lands = -1
      const events = run(c, 0, asked + 12, (t) => {
        if (lands < 0 && t >= asked) lands = c.to("cove")
      })
      const change = events.find((e) => e.kind === "state" && e.state === "cove") as { time: number }
      assert.ok(Math.abs(change.time - lands) < 1e-6, `${land}, asked at ${asked.toFixed(3)}: said ${lands.toFixed(3)}, came ${change.time.toFixed(3)}`)
    }
  }
})

test("a change called off leaves nothing behind: no pickup, no cut bar", () => {
  const s = dragonjar as unknown as ScoreSpec
  for (const other of ["rising", "danger"]) {
    const play = (ask: boolean) => {
      const c = new Conductor(s, 1)
      c.start(0, "calm")
      return run(c, 0, 12, (t) => {
        if (!ask || t < 3 || t > 6) return
        for (let i = 0; i < 3; i++) {
          c.to(other)
          c.to("calm")
        }
      })
    }
    assert.deepEqual(play(true), play(false), other)
  }
})

test("asked for again and again, a pickup is played once", () => {
  const s = dragonjar as unknown as ScoreSpec
  const c = new Conductor(s, 1)
  c.start(0, "calm")
  c.advance(3)
  for (let i = 0; i < 6; i++) {
    c.to("rising")
    c.to("calm")
  }
  const at = c.to("rising")
  assert.equal(c.to("rising"), at, "the same change, the same time")
  const lead = notes(c.advance(at + 0.1)).filter((n) => n.layer === "pickup")
  assert.ok(lead.length > 0)
  assert.equal(new Set(lead.map((n) => n.time)).size, lead.length)
})

test("nothing of the old state sounds after the landing", () => {
  const c = new Conductor(chase as unknown as ScoreSpec, 1)
  c.start(0, "run")
  c.set({ intensity: 1 })
  run(c, 0, 10)
  const at = c.to("danger")
  const after = notes(run(c, 10, 20)).filter((n) => n.time > at + 0.001 && n.kind === "music")
  const allowed = new Set(Object.entries(chase.layers).flatMap(([name, l]) => (l.in.split(" ").includes("danger") ? [name] : [])))
  assert.ok(after.length > 50)
  for (const n of after) assert.ok(allowed.has(n.layer), n.layer)
})

test("a state played once gives way to the next, and play goes on from where it was", () => {
  const c = new Conductor(tidepool as unknown as ScoreSpec, 1)
  c.start(0, "play")
  const first = run(c, 0, 50)
  c.cue("win", 50)
  const states = run(c, 50, 90).filter((e) => e.kind === "state").map((e) => e.state)
  assert.deepEqual(states, ["win", "play"])
  const sections = (events: Event[]) => events.filter((e) => e.kind === "bar" && e.state === "play").map((e) => (e as { section: string }).section)
  assert.equal(sections(first)[0], "shallows")
  assert.notEqual(c.where(90).bar, 0)
})

test("what the hand does is in the harmony sounding then, and at once", () => {
  for (const s of SCORES)
    for (const state of looping(s)) {
      const c = new Conductor(s, 9)
      c.start(0, state)
      let n = 0
      run(c, 0, 40, (t) => {
        if (t < 1) return
        n++
        const names = Object.keys(s.sounds)
        const name = names[n % names.length] as string
        const spec = s.sounds[name] as (typeof s.sounds)[string]
        const now = t + 0.013
        const made = notes(c.sound(name, now, { degree: n % 9, weight: (n % 10) / 10 }))
        const first = made[0]
        if (!first) return
        assert.ok(first.time >= now && first.time - now <= 0.0201, `${name} came ${(first.time - now) * 1000} ms late`)
        if (spec.on === "drum") return
        for (const x of made) {
          if (x.freq === null) continue
          const f = c.at(x.time)
          const rungs = ladder(f, spec.on)
          const cents = 1200 * Math.log2(x.freq / f.tonic)
          const off = Math.min(...rungs.map((r) => Math.abs(((((cents - r) % f.scale.period) + f.scale.period * 1.5) % f.scale.period) - f.scale.period / 2)))
          assert.ok(off < 0.01, `${s.id} ${state} ${name} is ${off} cents out`)
        }
      })
    }
})

test("a cue and a sound of the hand slide where the score says so, from the note before", () => {
  const base = tidepool as unknown as ScoreSpec
  const s: ScoreSpec = {
    ...base,
    cues: { up: { on: "now", chord: "0o", parts: [{ voice: "harp", phrase: "c0:1 c1~:4", level: -10 }] } },
    sounds: { bend: { phrase: "0:1 2~:4", voice: "harp", on: "chord", level: -10 } },
  }
  const c = new Conductor(s, 1)
  c.start(0, "play")
  c.advance(4)
  for (const made of [notes(c.cue("up", 2)), notes(c.sound("bend", 2))]) {
    assert.equal(made.length, 2)
    assert.equal(made[0]?.from, undefined)
    assert.equal(made[1]?.from, made[0]?.freq)
  }
})

test("the music is in tune with itself: every note is a step of the scale or a tone of the chord", () => {
  for (const s of SCORES)
    for (const state of looping(s)) {
      const c = new Conductor(s, 2)
      c.start(0, state)
      c.set({ intensity: 0.8, danger: 0.8 })
      for (const n of notes(c.advance(60))) {
        if (n.freq === null || n.kind !== "music") continue
        // A hand may be some milliseconds early or late at a change of chord.
        const near = [n.time, n.time + 0.05, n.time - 0.05].some((t) => {
          const f = c.at(t)
          const cents = 1200 * Math.log2((n.freq as number) / f.tonic)
          return [...ladder(f, "scale"), ...f.tones.map((x) => x.cents)].some((r) => Math.abs(((((cents - r) % f.scale.period) + f.scale.period * 1.5) % f.scale.period) - f.scale.period / 2) < 0.02)
        })
        assert.ok(near, `${s.id} ${state} ${n.layer} at ${n.time.toFixed(2)}`)
      }
    }
})

test("over ten minutes no bar comes three times running, and few come back at all", () => {
  for (const s of SCORES) {
    const c = new Conductor(s, 4)
    c.start(0, looping(s)[1] as string)
    const events = run(c, 0, 600, (t) => c.set({ intensity: 0.5 + 0.4 * Math.sin(t / 20) }))
    const bars = events.filter((e) => e.kind === "bar")
    const steady = new Set(Object.entries(s.layers).flatMap(([n, l]) => (l.part === "figure" && l.steady ? [n] : [])))
    const texts = bars.slice(0, -1).map((b, i) =>
      notes(events)
        .filter((n) => n.kind === "music" && !steady.has(n.layer) && n.time >= b.time - 1e-6 && n.time < (bars[i + 1] as { time: number }).time - 1e-6)
        .map((n) => `${n.layer}@${Math.round((n.time - b.time) / b.step)}/${Math.round(n.freq ?? 0)}`)
        .sort()
        .join(" "),
    )
    for (let i = 2; i < texts.length; i++) assert.ok(texts[i] === "" || texts[i] !== texts[i - 1] || texts[i] !== texts[i - 2], `${s.id} bar ${i}`)
    const sounded = texts.filter((t) => t !== "")
    const again = sounded.length - new Set(sounded).size
    assert.ok(again / sounded.length < 0.05, `${s.id}: ${again} of ${sounded.length} bars had been heard before`)
  }
})

test("every layer has its moment", () => {
  for (const s of SCORES) {
    const had = new Set<string>()
    for (const state of Object.keys(s.states)) {
      const c = new Conductor(s, 3)
      c.set({ intensity: 1, danger: 1, progress: 1 })
      c.start(0, state)
      for (const n of notes(c.advance(150))) had.add(n.layer)
    }
    assert.deepEqual(Object.keys(s.layers).filter((l) => !had.has(l)), [], s.id)
  }
})

test("the longest silence in play is a breath", () => {
  for (const s of SCORES) {
    const c = new Conductor(s, 8)
    c.start(0, looping(s)[1] as string)
    c.set({ intensity: 0.1 })
    let end = 0
    for (const n of notes(c.advance(300))) {
      assert.ok(n.time - end < 2.5, `${s.id}: ${(n.time - end).toFixed(1)} s of nothing at ${end.toFixed(1)}`)
      end = Math.max(end, n.time + n.seconds)
    }
  }
})

test("a clock that jumps brings no burst of what was missed", () => {
  const c = new Conductor(chase as unknown as ScoreSpec, 1)
  c.start(0, "run")
  const usual = Math.max(...Array.from({ length: 40 }, (_, i) => notes(c.advance(1 + i * 0.05 + 0.24)).length))
  c.resync(300)
  const after = notes(c.advance(300.24))
  assert.ok(after.length <= usual * 5, `${after.length} at once`)
  for (const n of after) assert.ok(n.time >= 299.9)
})

test("a hand on the tempo is felt at the next bar, whole, in every state, and changes no note", () => {
  const s = { ...(stones as unknown as ScoreSpec), rush: 0 }
  const bars = (pace: (c: Conductor) => void) => {
    const c = new Conductor(s, 1)
    c.start(0, "think")
    const events = run(c, 0, 40, (t) => {
      if (Math.abs(t - 6) < 0.01) pace(c)
    })
    return { bars: events.filter((e) => e.kind === "bar"), notes: notes(events).filter((n) => n.kind === "music").map((n) => `${n.layer} ${n.freq?.toFixed(3)}`) }
  }
  const plain = bars(() => {})
  const quick = bars((c) => c.pace(4 / 3))
  const step = (plain.bars[0] as { step: number }).step
  const steps = quick.bars.map((b) => step / b.step)
  assert.ok(steps.every((x) => Math.abs(x - 1) < 1e-9 || Math.abs(x - 4 / 3) < 1e-9), steps.join(" "))
  assert.ok(Math.abs((steps[2] as number) - 4 / 3) < 1e-9, "by the bar after it was asked")
  assert.deepEqual(quick.notes.slice(0, 60), plain.notes.slice(0, 60))
  bars((c) => c.pace(Number.NaN))
  // Another state keeps it, under its own tempo.
  const c = new Conductor(s, 1)
  c.pace(1.25)
  c.start(0, "tight")
  assert.ok(Math.abs((c.advance(1).find((e) => e.kind === "bar") as { step: number }).step - step / 1.25 / (7 / 8)) < 1e-9)
})

test("a game chooses between grounds by name; the first plays until it does", () => {
  const base = tidepool as unknown as ScoreSpec
  const { bass, marimba } = base.layers as Record<string, ScoreSpec["layers"][string]>
  const open = (l: typeof bass, only: string) => ({ ...(l as ScoreSpec["layers"][string]), only, over: {}, arc: "7" }) as ScoreSpec["layers"][string]
  const s = defineScore({ ...base, choices: { ground: ["still", "rolling"] }, layers: { bass: open(bass, "ground:still"), marimba: open(marimba, "ground:rolling") } })
  const c = new Conductor(s, 1)
  c.start(0, "play")
  const heard = (events: Event[]) => [...new Set(notes(events).map((n) => n.layer))]
  assert.deepEqual(heard(c.advance(5)), ["bass"])
  c.choose("ground", "rolling")
  c.advance(8)
  assert.deepEqual(heard(c.advance(16)), ["marimba"])
  assert.throws(() => c.choose("ground", "lava"), /no choice "ground:lava"/)
  assert.throws(() => defineScore({ ...base, layers: { bass: open(bass, "ground:still") } }), /not one of the score's choices/)
})

test("asking for the state it is in calls off a change", () => {
  const c = new Conductor(stones as unknown as ScoreSpec, 1)
  c.start(0, "think")
  c.advance(5)
  c.to("tight")
  assert.equal(c.going, "tight")
  c.to("think")
  assert.equal(c.going, "think")
  assert.ok(c.advance(30).every((e) => e.kind !== "state" || e.state === "think"))
})

test("a score with a mistake is refused, and told where", () => {
  const with_ = (over: object) => () => defineScore({ ...(tidepool as unknown as ScoreSpec), ...over })
  assert.throws(with_({ motifs: { ...tidepool.motifs, call: "0:5 | 1:12" } }), /motif call: bar line/)
  assert.throws(with_({ states: { ...tidepool.states, title: { form: "shallows nowhere" } } }), /state title: no section "nowhere"/)
  assert.throws(with_({ layers: { x: { part: "line", voice: "tine", in: "play", plan: "hum", level: 0 } } }), /no motif "hum"/)
  assert.throws(with_({ layers: { x: { part: "line", voice: "tuba", in: "play", plan: "call", level: 0 } } }), /no voice "tuba"/)
  assert.throws(with_({ sounds: { x: { phrase: "0", voice: "tine", on: "chord", level: 0, lean: 40 } } }), /more than 20 ms/)
})
