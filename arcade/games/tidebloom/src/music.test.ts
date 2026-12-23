// The score's fitting: every state and action of play finds its place in it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { ScoreActionKind, ScoreNow } from "./game/score.ts"
import { type Band, LowWater } from "./music.ts"

function band() {
  const said: string[] = []
  const levels: { intensity: number; progress: number }[] = []
  const fake: Band = {
    to: (state) => said.push(`to ${state}`),
    set: (l) => levels.push(l),
    cue: (name) => said.push(`cue ${name}`),
    sound: (name) => said.push(name),
  }
  return { said, levels, water: new LowWater(fake) }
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
