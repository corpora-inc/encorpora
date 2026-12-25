// The score's fitting: every state and action of play finds its place in it.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Conductor, type Note } from "../../../parts/music/conductor.ts"
import type { ScoreSpec } from "../../../parts/music/score.ts"
import { type Look, WORLDS } from "./core/levels.ts"
import { inPlace, LOOKS } from "./places.ts"
import type { ScoreActionKind, ScoreNow } from "./game/score.ts"
import { type Band, LowWater } from "./music.ts"

function band() {
  const said: string[] = []
  const levels: { intensity: number; progress: number }[] = []
  const places: string[] = []
  const fake: Band = {
    to: (state) => said.push(`to ${state}`),
    set: (l) => levels.push(l),
    choose: (_slot, look) => places.push(look),
    cue: (name) => said.push(`cue ${name}`),
    sound: (name) => said.push(name),
  }
  return { said, levels, places, water: new LowWater(fake) }
}
const now = (state: ScoreNow["state"], full = 0.2, swell = 0): ScoreNow => ({ state, full, swell, look: "shallows", progress: 0 })
const act = (kind: ScoreActionKind, n = 1) => ({ kind, n, weight: 0.5, high: 2 })

test("a visit: title, play, a tight pool, room again, a problem and back, a win, the next pool, the cove", () => {
  const { said, water } = band()
  for (const s of [now("title"), now("calm"), now("calm", 0.6), now("swell", 0.5, 2), now("calm", 0.4), now("problem"), now("stuck"), now("calm")]) water.state(s)
  assert.deepEqual(said, ["to play", "to rising", "to play", "to problem", "to cove", "to play"])
  said.length = 0
  water.state(now("win"))
  water.action(act("win"))
  water.state(now("calm"))
  water.state(now("menu"))
  assert.deepEqual(said, ["cue win", "to play", "to cove"], "the win leads itself, and the next pool leads on")
})

test("levels stay between 0 and 1", () => {
  const { levels, water } = band()
  water.state(now("swell", 1, 8))
  water.state(now("calm", 0, 0))
  assert.deepEqual(levels.map((l) => l.intensity), [1, 0])
})

test("one flourish a move, however much it did", () => {
  const { said, water } = band()
  for (const a of [act("place", 4), act("splash", 2), act("swell", 4), act("place", 2), act("splash", 1), act("swell", 5)]) water.action(a)
  assert.deepEqual(said.filter((s) => s.startsWith("cue")), ["cue clear", "cue clear"])
})

test("every action of play sounds, or is part of a flourish that does", () => {
  for (const kind of ["pickup", "aim", "back", "place", "splash", "tile", "swell", "freed", "bloom", "crack", "kelp", "puff", "pearl", "deal", "tide", "win", "shell", "stuck", "gift", "miss", "goal", "treasure", "hint", "undo", "tap"] as const) {
    const { said, water } = band()
    water.action(act(kind, 3))
    assert.ok(said.length > 0, kind)
  }
})

test("the names are the score's own", () => {
  const { said, water } = band()
  for (const kind of ["tide", "crack", "kelp", "puff", "deal"] as const) water.action(act(kind))
  assert.deepEqual(said, ["cue tide", "crack", "kelp", "puff", "deal"])
})

test("each place is told to the music once, as it is come to", () => {
  const { places, water } = band()
  for (const look of ["shallows", "shallows", "ice", "ice", "wreck"] as const) water.state({ ...now("calm"), look })
  assert.deepEqual(places, ["shallows", "ice", "wreck"])
})

/** Five minutes in one place, as notes. */
const five = (look: Look, state: string) => {
  const c = new Conductor(inPlace(look) as ScoreSpec, 3)
  c.set({ intensity: state === "rising" ? 0.8 : 0.4, danger: 0, progress: 0.2 })
  c.start(0, state)
  return c.advance(300).filter((e): e is Note => "voice" in e)
}

test("every place has its own music, with room, without, and in the hush before a problem: its tune, its voice, and what goes under them", () => {
  assert.deepEqual([...LOOKS].sort(), WORLDS.map((w) => w.look).sort())
  for (const state of ["play", "rising", "problem"]) {
    const shares = LOOKS.map((look) => {
      const notes = five(look, state)
      // In the hush there is no tune, only a few far notes.
      if (state !== "problem") {
        const tune = notes.filter((n) => n.layer.startsWith("tune"))
        assert.ok(tune.length >= 30, `${look}, ${state}: the tune plays (${tune.length} notes)`)
        assert.equal(new Set(tune.map((n) => n.layer)).size, 1, `${look}, ${state}: one tune, its own`)
        // No hole: something struck or sung at least every six seconds.
        const at = notes.filter((n) => n.freq !== null).map((n) => n.time).sort((a, b) => a - b)
        for (let i = 1; i < at.length; i++) assert.ok((at[i] as number) - (at[i - 1] as number) < 6, `${look}, ${state}: silent at ${at[i - 1]}`)
      }
      // How much each voice has in each octave: 0 apart is the same, 2 shares nothing.
      const share = new Map<string, number>()
      const pitched = notes.filter((n) => n.freq !== null)
      for (const n of pitched) {
        const key = `${n.voice} ${Math.round(Math.log2(n.freq as number))}`
        share.set(key, (share.get(key) ?? 0) + 1 / pitched.length)
      }
      return { look, share }
    })
    const pairs = shares.flatMap((a, i) => shares.slice(i + 1).map((b) => ({ of: `${a.look} and ${b.look}`, far: [...new Set([...a.share.keys(), ...b.share.keys()])].reduce((n, k) => n + Math.abs((a.share.get(k) ?? 0) - (b.share.get(k) ?? 0)), 0) }))).sort((a, b) => a.far - b.far)
    console.log(`${state}: ${pairs.slice(0, 4).map((x) => `${x.of} ${x.far.toFixed(2)}`).join(", ")}`)
    for (const x of pairs) assert.ok(x.far > 0.5, `${state}: ${x.of} are ${x.far.toFixed(2)} apart`)
  }
})
