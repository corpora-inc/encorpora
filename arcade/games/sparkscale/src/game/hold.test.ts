import assert from "node:assert/strict"
import { test } from "node:test"

import { Hold } from "./hold.ts"

function rig(options: { pearls?: number } = {}) {
  const state = { bought: 0, pearls: options.pearls ?? 99, there: true, queue: [] as (() => void)[] }
  const hold = new Hold({
    buy: () => {
      if (state.bought >= state.pearls) return false
      state.bought += 1
      return true
    },
    there: () => state.there,
    wait: (run) => state.queue.push(run),
    stop: () => {
      state.queue.length = 0
    },
  })
  const pass = (n: number) => {
    for (let i = 0; i < n; i++) state.queue.shift()?.()
  }
  return { state, hold, pass }
}

test("one press and lift buys once", () => {
  const { state, hold, pass } = rig()
  hold.press()
  hold.release()
  pass(20)
  assert.equal(state.bought, 1)
})

test("a press that redraws its card buys once, though the button never hears the lift", () => {
  const { state, hold, pass } = rig()
  const buy = state
  // The purchase opens something: the button is gone by the time it returns.
  Object.defineProperty(buy, "there", { get: () => state.bought === 0 })
  hold.press()
  pass(20)
  assert.equal(state.bought, 1)
})

test("held, it buys again until lifted, or until the pearls run out", () => {
  const a = rig()
  a.hold.press()
  a.pass(5)
  a.hold.release()
  a.pass(5)
  assert.equal(a.state.bought, 6)
  const b = rig({ pearls: 3 })
  b.hold.press()
  b.pass(20)
  assert.equal(b.state.bought, 3)
})
