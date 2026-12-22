// What the score hears: every action once, and a scene only when it changes.

import assert from "node:assert/strict"
import { test } from "node:test"

import pools from "../core/deals.json" with { type: "json" }
import { deal, DRAW, apply } from "../core/rules.ts"
import { variant } from "../core/variants.ts"
import { type ActionName, dealState, type Scene } from "./score.ts"
import { Sound } from "./sound.ts"

test("play is reported even with no sound to be heard: scenes once each, actions with their pitch", () => {
  const sound = new Sound(() => null, () => false)
  const scenes: Scene[] = []
  const did: [ActionName, number | undefined, number | undefined][] = []
  sound.score = { scene: (s) => scenes.push(s), did: (a, d) => did.push([a, d.step, d.voice]) }
  sound.scene({ state: "title", patience: null, home: 0 })
  sound.scene({ state: "title", patience: null, home: 0 })
  sound.scene({ state: "deal", patience: "cobweb", home: 0.25 })
  assert.deepEqual(scenes.map((s) => s.state), ["title", "deal"])
  sound.home(2, 5)
  sound.lay(3)
  assert.deepEqual(did, [["home", 5, 2], ["lay", undefined, undefined]])
})

test("a deal is calm, then a run, then nearly out", () => {
  const s = deal(variant("classic"), pools.classic.gentle[0] as number)
  assert.equal(dealState(s, true, 0), "deal")
  assert.equal(dealState(s, true, 3), "run")
  const bare = { ...s, cols: s.cols.map(() => []), down: s.down.map(() => 0) }
  apply(bare, DRAW)
  assert.equal(dealState({ ...bare, waste: [5] }, true, 0), "nearly")
  assert.equal(dealState({ ...bare, waste: [5] }, false, 0), "deal")
})
