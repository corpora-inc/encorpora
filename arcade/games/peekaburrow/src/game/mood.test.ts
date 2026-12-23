import assert from "node:assert/strict"
import { test } from "node:test"

import { Game, type Setup } from "../core/game.ts"
import { type MoodState, moodOf } from "./mood.ts"

const setup = (more: Partial<Setup> = {}): Setup => ({ cells: 6, group: 2, set: "folk", near: 0, twists: {}, hello: 0, seed: 5, lanterns: null, versus: false, ...more })
const of = (screen: string, game: Game | null = null, more: { asking?: boolean; won?: boolean | null } = {}): MoodState => moodOf({ screen, game, world: "ridge", asking: false, won: null, ...more }).state

test("a score is told of every state the play is in", () => {
  assert.equal(of("home"), "title")
  assert.equal(of("village"), "shelf")
  const g = new Game(setup())
  assert.equal(of("play", g), "calm")
  g.openDoor(0)
  g.openDoor(1)
  g.openDoor(2)
  g.openDoor(3)
  assert.equal(of("play", g), "last")
  assert.equal(moodOf({ screen: "play", game: g, world: "ridge", asking: false, won: false }).full, 2 / 3)
  g.openDoor(4)
  g.openDoor(5)
  assert.equal(of("play", g), "party")
  assert.equal(of("result", g, { won: true }), "won")
  assert.equal(of("result", g, { won: false }), "lost")
  assert.equal(of("result", g, { asking: true }), "problem")
  assert.equal(of("moment", g), "moment")
  assert.equal(of("end"), "end")
  const walk = new Game(setup({ lanterns: 1 }))
  assert.equal(of("play", walk), "danger")
  walk.over = "dark"
  assert.equal(of("result", walk), "dark")
  assert.equal(of("result", walk, { won: false }), "lost", "gone home")
  const match = new Game(setup({ versus: true }))
  match.turn = 1
  assert.equal(of("play", match), "friend")
})
