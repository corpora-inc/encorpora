import assert from "node:assert/strict"
import { test } from "node:test"

import { kindOf } from "../core/kinds.ts"
import { Match } from "../core/match.ts"
import { AMERICAN, type Board, readBoard, type Rules } from "../core/rules.ts"
import { type Facts, stateOf, tensionOf } from "./scene.ts"
import { Sound } from "./sound.ts"

const at = (text: string, rules: Rules = AMERICAN) => new Match(rules, 1, readBoard(text, text.length) as Board)
const facts = (more: Partial<Facts>): Facts => ({ screen: "play", asking: false, match: null, puzzle: false, thinking: false, forced: false, moment: null, ...more })

test("a score is told every state play can be in", () => {
  const fresh = new Match(AMERICAN)
  assert.equal(stateOf(facts({ screen: "home" })), "title")
  assert.equal(stateOf(facts({ screen: "looks" })), "shelf")
  assert.equal(stateOf(facts({ match: fresh })), "calm")
  assert.equal(stateOf(facts({ match: fresh, thinking: true })), "thinking")
  assert.equal(stateOf(facts({ match: fresh, forced: true })), "forced")
  assert.equal(stateOf(facts({ match: fresh, moment: "multihop" })), "multihop")
  assert.equal(stateOf(facts({ match: fresh, moment: "crowning" })), "crowning")
  assert.equal(stateOf(facts({ puzzle: true })), "puzzle")
  assert.equal(stateOf(facts({ screen: "result", asking: true })), "problem")
  assert.equal(stateOf(facts({ screen: "result" })), "card")
  assert.equal(stateOf(facts({ screen: "end" })), "end")
  assert.equal(stateOf(facts({ match: at("rrrr.....................m......") })), "danger")
  for (const [winner, state] of [[1, "win"], [-1, "loss"], [0, "draw"]] as const) {
    const m = new Match(AMERICAN)
    m.over = { winner, why: "stuck" }
    assert.equal(stateOf(facts({ match: m })), state)
  }
})

test("behind means frogs lost, except where losing them wins", () => {
  const text = "r.....r........r..........m....."
  assert.equal(stateOf(facts({ match: at(text) })), "danger")
  assert.notEqual(stateOf(facts({ match: at(text, kindOf("topsy")?.rules as Rules) })), "danger")
})

test("tension rises as frogs go", () => {
  const start = new Match(AMERICAN)
  assert.ok(tensionOf(start) < 0.3)
  const late = new Match(AMERICAN)
  late.board = readBoard("M.............r............m....", 32) as Board
  assert.ok(tensionOf(late) > 0.7)
})

test("every action is told with its weight, sound on or off", () => {
  const sound = new Sound(() => null, () => false)
  const heard: string[] = []
  sound.onCue = (cue, scene) => heard.push(`${cue.act} ${cue.step} ${scene.pond}`)
  sound.scene({ state: "calm", pond: "rain", tension: 0 })
  sound.over(1, 0)
  sound.over(1, 1)
  sound.call()
  sound.tap("go")
  assert.deepEqual(heard, ["hop 2 rain", "hop 4 rain", "call 2 rain", "go 0 rain"])
})
