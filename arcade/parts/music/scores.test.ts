// Every score there is, held to what can be told without hearing it. A new
// file in `scores/` is tested by being there.

import assert from "node:assert/strict"
import { readdirSync } from "node:fs"
import { test } from "node:test"

import { Conductor, type Event, type Note } from "./conductor.ts"
import { type Field, field, ladder } from "./harmony.ts"
import { rehearse, Workshop } from "./index.ts"
import { chords } from "./notation.ts"
import { samba } from "./book/grooves.ts"
import { meter, type ScoreSpec } from "./score.ts"
import { overtone, ptolemyEven } from "./world.ts"

const notes = (events: readonly Event[]) => events.filter((e): e is Note => "voice" in e)
const cents = (freq: number, f: Field) => 1200 * Math.log2(freq / f.tonic)
/** How far a pitch is from the nearest of some rungs, in any octave. */
const off = (c: number, rungs: readonly number[], period: number) => Math.min(...rungs.map((r) => Math.abs(((((c - r) % period) + period * 1.5) % period) - period / 2)))

/** Each with the file it is from: what one file holds may share a tonic and a scale. */
const all: { readonly file: string; readonly s: ScoreSpec }[] = []
for (const file of readdirSync(new URL("./scores/", import.meta.url)).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts")).sort()) {
  // A file may hold several (`ALL`): an orchard, a world, each with its own home and pace.
  const { SCORE, ALL = [SCORE] } = (await import(`./scores/${file}`)) as { SCORE: ScoreSpec; ALL?: readonly ScoreSpec[] }
  for (const [i, s] of ALL.entries()) test(`scores/${file}${ALL.length > 1 ? `, ${i + 1} of ${ALL.length}` : ""}`, async (t) => {
    all.push({ file, s })
    const looping = Object.keys(s.states).filter((x) => s.states[x]?.next === undefined)
    const play = Object.keys(s.states)[1] as string

    await t.test("the second state is the play, and goes on", () => assert.ok(looping.includes(play), `${play} leads elsewhere`))

    await t.test("in tune, in every state, and so is what the hand does", () => {
      for (const state of Object.keys(s.states)) {
        const c = new Conductor(s, 2)
        c.set({ intensity: 0.8, danger: 0.8, progress: 0.8 })
        c.start(0, state)
        const names = Object.keys(s.sounds)
        for (let i = 0; i < 60; i++) {
          const now = 1 + i * 0.37
          for (const n of notes(c.advance(now + 0.24))) {
            if (n.freq === null || n.kind !== "music") continue
            const ok = [0, 0.06, -0.06].some((d) => {
              const f = c.at(n.time + d)
              return off(cents(n.freq as number, f), [...ladder(f, "scale"), ...f.tones.map((x) => x.cents)], f.scale.period) < 0.02
            })
            assert.ok(ok, `${state}: ${n.layer} at ${n.time.toFixed(2)}`)
          }
          const name = names[i % names.length] as string
          const spec = s.sounds[name] as ScoreSpec["sounds"][string]
          const made = notes(c.sound(name, now, { degree: i % 9, weight: (i % 10) / 10 }))
          if (made[0]) assert.ok((made[0].time - now) * 1000 <= 20.1, `${name} is late`)
          if (spec.on === "drum") continue
          for (const n of made) if (n.freq !== null) assert.ok(off(cents(n.freq, c.at(n.time)), ladder(c.at(n.time), spec.on), c.at(n.time).scale.period) < 0.02, `${state}: ${name}`)
        }
      }
    })

    await t.test("every cue is in tune, in every state", () => {
      for (const state of looping)
        for (const [name, cue] of Object.entries(s.cues)) {
          const c = new Conductor(s, 5)
          c.start(0, state)
          c.advance(4)
          const own = cue.chord === undefined ? undefined : chords(cue.chord)[0]?.[0]
          for (const n of notes(c.cue(name, 4.1))) {
            if (n.freq === null) continue
            const f = c.at(n.time)
            const tones = own ? field(f.tonic, f.scale, own, s.pure).tones : f.tones
            // One with a chord of its own keeps to the key it began in.
            const keys = [f, c.at(4.1)]
            const ok = keys.some((k) => off(cents(n.freq as number, k), [...k.scale.cents, ...ladder(k, "scale"), ...tones.map((x) => x.cents)], k.scale.period) < 0.02)
            assert.ok(ok, `${state}: ${name} at ${n.time.toFixed(2)}`)
          }
        }
    })

    await t.test("no bar three times running in five minutes, few heard before, and no hole in it", () => {
      const c = new Conductor(s, 4)
      c.start(0, play)
      const events: Event[] = []
      for (let now = 0; now < 300; now += 0.5) {
        c.set({ intensity: 0.5 + 0.4 * Math.sin(now / 20), progress: now / 300 })
        events.push(...c.advance(now + 0.5))
      }
      const steady = new Set(Object.entries(s.layers).flatMap(([n, l]) => (l.part === "figure" && l.steady ? [n] : [])))
      const music = notes(events)
      const bars = events.filter((e) => e.kind === "bar")
      const texts = bars.slice(0, -1).map((b, i) =>
        music
          .filter((n) => !steady.has(n.layer) && n.time >= b.time - 1e-6 && n.time < (bars[i + 1] as { time: number }).time - 1e-6)
          .map((n) => `${n.layer}@${Math.round((n.time - b.time) / b.step)}/${Math.round(n.freq ?? 0)}`)
          .sort()
          .join(" "),
      )
      for (let i = 2; i < texts.length; i++) assert.ok(texts[i] === "" || texts[i] !== texts[i - 1] || texts[i] !== texts[i - 2], `bar ${i}`)
      const sounded = texts.filter((x) => x !== "")
      const again = 1 - new Set(sounded).size / sounded.length
      assert.ok(again < 0.05, `${(again * 100).toFixed(0)}% of its bars had been heard before`)
      let end = 0
      for (const n of music) {
        assert.ok(n.time - end < 2.5, `${(n.time - end).toFixed(1)} s of nothing at ${end.toFixed(1)}`)
        end = Math.max(end, n.time + n.seconds)
      }
    })

    await t.test("quiet play is not silence, and a problem is calmer than play", () => {
      for (const state of looping) {
        const c = new Conductor(s, 8)
        c.set({ intensity: 0.05, danger: 0, progress: 0 })
        c.start(0, state)
        let end = 0
        for (const n of notes(c.advance(120))) {
          assert.ok(n.time - end < 3, `${state}: ${(n.time - end).toFixed(1)} s of nothing at ${end.toFixed(1)}`)
          end = Math.max(end, n.time + n.seconds)
        }
        assert.ok(end > 100, `${state} falls silent`)
      }
      const busy = (state: string) => {
        const c = new Conductor(s, 8)
        c.set({ intensity: 0.6 })
        c.start(0, state)
        return notes(c.advance(90)).length
      }
      assert.ok(busy(s.problem ?? "problem") < busy(play) * 0.75, "a problem on the screen, and the music as busy as play")
    })

    await t.test("every layer is heard somewhere", () => {
      const had = new Set<string>()
      for (const levels of [{ intensity: 1, danger: 1, progress: 1 }, { intensity: 0.1, danger: 0, progress: 0 }])
        for (const state of Object.keys(s.states)) {
          const c = new Conductor(s, 3)
          c.set(levels)
          c.start(0, state)
          for (const n of notes(c.advance(150))) had.add(n.layer)
          for (const [slot, names] of Object.entries(s.choices ?? {}))
            for (const name of names.slice(1)) {
              const other = new Conductor(s, 3)
              other.set(levels)
              other.choose(slot, name)
              other.start(0, state)
              for (const n of notes(other.advance(60))) had.add(n.layer)
            }
        }
      assert.deepEqual(Object.keys(s.layers).filter((l) => !had.has(l)), [])
    })

    await t.test("its instruments are sound, and fit in memory", () => {
      const shop = new Workshop(s.voices)
      for (const _ of rehearse(s, 1, Object.keys(s.states)[0] as string, shop)) void _
      shop.work(Number.POSITIVE_INFINITY)
      assert.ok(shop.size < 28e6, `${(shop.size / 1e6).toFixed(1)} MB`)
      for (const [name, p] of Object.entries(s.voices)) {
        const freq = p.zone === 0 ? null : p.tune
        shop.want(name, freq)
        shop.work(Number.POSITIVE_INFINITY)
        for (const c of shop.get(name, freq, 0)?.channels ?? []) assert.ok(c.every(Number.isFinite), name)
      }
    })
  })
}

/** The bar's groups from wherever they come out first in order: 3+2+3+2 and 2+3+2+3 are one bar, entered at another beat. */
const bar = (s: ScoreSpec) => {
  const { groups } = s.meter
  return groups.map((_, i) => [...groups.slice(i), ...groups.slice(0, i)].join("+")).sort()[0]
}
/** The steps of two scales, each within some cents of the other's: a scale by another name is the same scale. */
const sameScale = (a: ScoreSpec["scale"], b: ScoreSpec["scale"]) =>
  a.cents.length === b.cents.length && Math.abs(a.period - b.period) < 5 && a.cents.every((c, i) => Math.abs(c - (b.cents[i] as number)) < 5)
const grooves = (s: ScoreSpec) => new Set(Object.values(s.layers).flatMap((l) => (l.part === "groove" ? [l.groove.id] : [])))

/**
 * What makes two scores near twins, or null. One tuning in one bar: whatever
 * the tune and the tempo, a child hears the same place. Or one home note,
 * within ten cents and in any octave, under the same groove or the same bar.
 */
function twins(a: ScoreSpec, b: ScoreSpec): string | null {
  const said = `${a.id} and ${b.id}`
  if (a.id === b.id) return `${said} have one id`
  if (sameScale(a.scale, b.scale) && bar(a) === bar(b)) return `${said} share a tuning (${a.scale.name}) and a bar of ${a.meter.groups.join("+")}: give one another of either`
  const apart = Math.abs(((((1200 * Math.log2(a.tonic / b.tonic) + 600) % 1200) + 1200) % 1200) - 600)
  if (apart < 10 && (bar(a) === bar(b) || [...grooves(a)].some((g) => grooves(b).has(g)))) return `${said} are at home ${apart.toFixed(1)} cents apart (${a.tonic} and ${b.tonic} Hz) with one bar or groove: move one`
  return null
}

test("no two scores are near twins", () => {
  for (const [i, { file, s: a }] of all.entries()) for (const { file: other, s: b } of all.slice(i + 1)) if (file !== other) assert.equal(twins(a, b), null)
})

test("twins are caught whatever they are called, and cousins are let be", () => {
  const base = all[0]?.s as ScoreSpec
  const like = (id: string, over: Partial<ScoreSpec>): ScoreSpec => ({ ...base, id, layers: {}, ...over })
  // The pair that once got by: one tuning, one bar of ten, two tempos, home notes 5 cents apart.
  const pond = like("pond", { tonic: 161.8, bpm: 64, scale: ptolemyEven, meter: meter(3, 2, 3, 2) })
  const owl = like("owl", { tonic: 161.3, bpm: 74, scale: { ...ptolemyEven, name: "Another name" }, meter: meter(2, 3, 2, 3) })
  assert.match(twins(pond, owl) ?? "", /share a tuning/)
  assert.match(twins(pond, { ...owl, scale: overtone }) ?? "", /5\.4 cents apart/)
  assert.match(twins(pond, { ...owl, scale: overtone, tonic: 322.6 }) ?? "", /cents apart/, "an octave up is the same home")
  assert.equal(twins(pond, { ...owl, tonic: 190, scale: overtone }), null, "the same bar only")
  assert.equal(twins(pond, { ...owl, meter: meter(4, 4) }), null, "the same tuning only, or the same home only")
  const drums = { part: "groove", in: "play", groove: samba, kit: {}, fills: false, level: 0 } as const
  assert.match(twins({ ...pond, layers: { drums } }, { ...owl, scale: overtone, meter: meter(4, 4), layers: { drums } }) ?? "", /groove/)
})
