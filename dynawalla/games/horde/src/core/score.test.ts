import assert from "node:assert/strict"
import { test } from "node:test"
import { type Facts, stateOf } from "./score.ts"

const calm: Facts = { mode: "play", shelf: false, problem: false, guardian: false, shining: false, life: 1, crowd: 0.1, surfaced: false }

test("each moment has its state, the most pressing first", () => {
  const is = (f: Partial<Facts>, was: Parameters<typeof stateOf>[1] = "calm") => stateOf({ ...calm, ...f }, was)
  assert.equal(is({}), "calm")
  assert.equal(is({ crowd: 0.9 }), "rising")
  assert.equal(is({ guardian: true, crowd: 0.9 }), "guardian")
  assert.equal(is({ guardian: true, life: 0.1 }), "danger")
  assert.equal(is({ shining: true, life: 0.1 }), "core")
  assert.equal(is({ mode: "levelup" }), "cards")
  assert.equal(is({ mode: "levelup", problem: true }), "problem")
  assert.equal(is({ mode: "over" }), "fallen")
  assert.equal(is({ mode: "over", surfaced: true }), "surfaced")
  assert.equal(is({ mode: "over", risen: true }), "revived")
  assert.equal(is({ cleared: true, shining: true }), "cleared")
  assert.equal(is({ mode: "title" }), "title")
  assert.equal(is({ mode: "title", shelf: true }), "shelf")
})

test("on the edge of danger or a crowd, the state does not flicker", () => {
  assert.equal(stateOf({ ...calm, life: 0.35 }, "danger"), "danger")
  assert.equal(stateOf({ ...calm, life: 0.35 }, "calm"), "calm")
  assert.equal(stateOf({ ...calm, crowd: 0.55 }, "rising"), "rising")
  assert.equal(stateOf({ ...calm, crowd: 0.55 }, "calm"), "calm")
})
