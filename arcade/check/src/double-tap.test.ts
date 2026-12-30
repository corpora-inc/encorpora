import assert from "node:assert/strict"
import { test } from "node:test"

import type { Control } from "./controls.ts"
import { judgeAll, judgeDoubleTap, type Outcome, plain, toTry } from "./double-tap.ts"

const outcome = (more: Partial<Outcome>): Outcome => ({ asked: 0, begun: 0, screen: "Close|Level #", second: null, ...more })

test("a second tap that did nothing is fine, whatever it fell on", () => {
  assert.equal(judgeDoubleTap("Levels", outcome({}), outcome({ second: { name: "Level 5", locked: true, same: false } })), null)
})

test("a locked control that acted, a new screen pressed through, and a stage that began play are each said", () => {
  const played = { asked: 1, begun: 1, screen: "Menu" }
  assert.equal(
    judgeDoubleTap("Rivals", outcome({}), outcome({ ...played, second: { name: "Badger", locked: true, same: false } })),
    '"Rivals" tapped twice: the second tap fell on "Badger", which is locked, and 1 more begun or asked for than one tap does',
  )
  assert.match(judgeDoubleTap("Done", outcome({}), outcome({ screen: "Play", second: { name: "Home", locked: false, same: false } })) ?? "", /fell on "Home", and a screen went by unseen$/)
  assert.match(judgeDoubleTap("Close", outcome({}), outcome({ ...played, second: { name: null, locked: false, same: false } })) ?? "", /fell on the stage behind it/)
})

test("two taps that are meant are fine: one button twice, and the first move of play", () => {
  assert.equal(judgeDoubleTap("Buy 10", outcome({ asked: 1 }), outcome({ asked: 2, second: { name: "Buy 1,200", locked: false, same: false } })), null)
  assert.equal(judgeDoubleTap("Play", outcome({ asked: 1, begun: 1 }), outcome({ asked: 2, begun: 1, second: { name: null, locked: false, same: false } })), null)
  assert.notEqual(judgeDoubleTap("Buy 10", outcome({ asked: 1 }), outcome({ asked: 2, second: { name: "Buy 12", locked: true, same: false } })), null, "but not once it is locked")
})

test("a page of levels is tried once, and what no finger can press is not", () => {
  const control = (label: string, more: object = {}) => ({ label, disabled: false, covered: false, ...more }) as Control
  assert.deepEqual(toTry([control("Close"), control("Level 1"), control("Level 2"), control("Shop", { disabled: true }), control("Map", { covered: true }), control("")], 8), ["Close", "Level 1"])
  assert.equal(plain("Level 12:  1,204 stars"), "Level #: # stars")
})

test("a button that changes its own name in place is one button, unless the first tap locked it", () => {
  const twice = (locked: boolean) => outcome({ screen: "Stay home", second: { name: "Come along", locked, same: true } })
  assert.equal(judgeDoubleTap("Stay home", outcome({ screen: "Come along" }), twice(false)), null)
  assert.notEqual(judgeDoubleTap("Stay home", outcome({ screen: "Come along" }), twice(true)), null)
})

test("a finding stands only when every session agrees: a screen that changes by itself is unsteady", () => {
  const past = outcome({ screen: "Menu", second: { name: "Level 5", locked: false, same: false } })
  const fine = outcome({ second: { name: "Level 5", locked: false, same: false } })
  assert.match(judgeAll("Levels", [outcome({}), outcome({}), outcome({})], [past, past, past]) ?? "", /a screen went by unseen/)
  assert.equal(judgeAll("Levels", [outcome({}), outcome({ screen: "Owl" }), outcome({})], [past, past, past]), "unsteady")
  assert.equal(judgeAll("Levels", [outcome({}), outcome({}), outcome({})], [past, fine, past]), "unsteady")
  assert.equal(judgeAll("Levels", [outcome({}), outcome({})], [fine, fine]), null)
})
