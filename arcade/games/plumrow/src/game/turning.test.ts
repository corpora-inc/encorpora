import assert from "node:assert/strict"
import { test } from "node:test"

import { Gate, NEAR, OFFER_STILL, SETTLE, STILL, Turning } from "./turning.ts"

test("the second tap of a double tap does nothing on the screen the first one opened", () => {
  const t = new Turning()
  assert.equal(t.press(100, 200, 1000), false)
  t.turned(1010)
  assert.equal(t.press(104, 196, 1160), true)
  assert.equal(t.press(104, 196, 1300), true, "nor the third")
  assert.equal(t.press(104, 196, 1010 + SETTLE), false, "a moment later it is a move")
})

test("a press elsewhere, or with no turn before it, is never let fall", () => {
  const t = new Turning()
  assert.equal(t.press(100, 200, 1000), false)
  assert.equal(t.press(100, 200, 1100), false, "two quick drops in one column")
  t.turned(1110)
  assert.equal(t.press(100 + NEAR + 1, 200, 1200), false)
})

test("nor does a key held or struck twice", () => {
  const t = new Turning()
  assert.equal(t.key(5), false)
  t.turned(1000)
  assert.equal(t.key(1200), true)
  assert.equal(t.key(1000 + SETTLE), false)
  assert.equal(t.key(9000, true), true, "held through one card and the next, it presses nothing")
})

test("what is asked before the save has come waits for it: the last thing asked, once", () => {
  const shown: boolean[] = []
  const gate = new Gate((waiting) => shown.push(waiting))
  const done: string[] = []
  gate.when(() => done.push("a game"))
  gate.when(() => done.push("the cellar"))
  assert.deepEqual([...done], [])
  gate.lift()
  gate.lift()
  assert.deepEqual([...done], ["the cellar"])
  assert.deepEqual(shown, [true, true, false], "and the button says so meanwhile")
  gate.when(() => done.push("a game"))
  assert.deepEqual([...done], ["the cellar", "a game"])
})

test("fast taps as a card comes up press nothing on it, wherever they land, for as long as they go on", () => {
  for (const every of [70, 110, 180, 300]) {
    const t = new Turning()
    let now = 0
    for (; now < 1000; now += every) t.press(40, 500, now)
    t.turned(1000)
    t.cardUp(1360)
    let n = 0
    for (; now < 3600; now += every) {
      const fell = t.press(40 + ((n * 97) % 260), 500 - (n % 5) * 60, now)
      n += 1
      if (now >= 1360) assert.equal(fell, true, `every ${every}, at ${now}`)
    }
  }
})

test("a card answers a finger that has stopped and come again, and in the end an impatient one", () => {
  const t = new Turning()
  t.cardUp(1000)
  assert.equal(t.press(50, 50, 1000 + SETTLE + 1), false, "a first, calm press")
  t.cardUp(5000)
  assert.equal(t.press(50, 50, 5100), true)
  assert.equal(t.press(50, 50, 5100 + STILL + 1), false)
  t.cardUp(9000)
  let through = 0
  for (let now = 9000; now < 13_000 && through === 0; now += 200) if (!t.press(50, 50, now)) through = now
  assert.ok(through > 11_000 && through < 12_000, `${through}`)
})

test("an offer is never opened by a finger that was already tapping, nor by its keys", () => {
  for (const every of [90, 110, 250, 500, OFFER_STILL - 20]) {
    const t = new Turning()
    t.press(40, 500, 0)
    t.cardUp(100)
    for (let now = every; now < 20_000; now += every) assert.equal(t.press(40, 500, now, true), true, `every ${every}, at ${now}`)
    const k = new Turning()
    k.cardUp(100)
    for (let now = every; now < 20_000; now += every) assert.equal(k.key(now, false, true), true)
  }
  const calm = new Turning()
  calm.cardUp(100)
  assert.equal(calm.press(40, 500, 100 + OFFER_STILL, true), false, "one chosen opens at once")
})
