import assert from "node:assert/strict"
import { test } from "node:test"

import { createHold } from "./hold.ts"

/** A window with the hold's listeners first and the game's after, as they are added. */
function setup() {
  const heard = new Map<string, ((event: Event) => void)[]>()
  const target = {
    addEventListener: (type: string, listener: (event: Event) => void) => void heard.set(type, [...(heard.get(type) ?? []), listener]),
  }
  const hold = createHold(target)
  const told: string[] = []
  for (const type of ["pointerdown", "touchstart", "pointerup", "touchend", "mousedown", "mouseup", "click", "keydown", "keyup"]) target.addEventListener(type, () => told.push(type))
  /** `click`: a finger's; `key-click`: with no pointer behind it; `repeat`: a key held on. */
  const send = (...types: string[]) => {
    told.length = 0
    for (const what of types) {
      const type = what === "key-click" ? "click" : what === "repeat" ? "keydown" : what
      let stopped = false
      const event = { detail: what === "click" ? 1 : 0, repeat: what === "repeat", cancelable: true, preventDefault() {}, stopImmediatePropagation: () => (stopped = true) } as unknown as Event
      for (const listener of heard.get(type) ?? []) if (!stopped) listener(event)
    }
    return [...told]
  }
  return { hold, send }
}
const TOUCH = ["pointerdown", "touchstart", "pointerup", "touchend", "mousedown", "mouseup", "click"]

test("under a hold no press reaches the game, by finger or by key, and what ends one does", () => {
  const { hold, send } = setup()
  assert.deepEqual(send(...TOUCH), TOUCH)
  const release = hold.begin()
  assert.deepEqual(send(...TOUCH), ["pointerup", "touchend", "mouseup"])
  assert.deepEqual(send("keydown", "keyup", "key-click"), ["keyup"])
  release()
  assert.deepEqual(send(...TOUCH), TOUCH)
  assert.deepEqual(send("keydown", "keyup", "key-click"), ["keydown", "keyup", "click"])
})

test("a press begun under a hold does nothing when it lifts after, and the next one is the child's", () => {
  const { hold, send } = setup()
  const release = hold.begin()
  send("pointerdown", "touchstart")
  release()
  assert.deepEqual(send("pointerup", "touchend", "mousedown", "mouseup", "click"), ["pointerup", "touchend", "mouseup"])
  assert.deepEqual(send(...TOUCH), TOUCH)
})

test("two questions at once hold until both are answered; an end lets go of all", () => {
  const { hold, send } = setup()
  const first = hold.begin()
  const second = hold.begin()
  first()
  first()
  assert.deepEqual(send("click"), [])
  second()
  assert.deepEqual(send("click"), ["click"])
  hold.begin()
  hold.end()
  assert.deepEqual(send(...TOUCH), TOUCH)
})

test("a key held through the answer stays the same press, and another key does not free a finger", () => {
  const { hold, send } = setup()
  const release = hold.begin()
  send("keydown", "repeat", "pointerdown")
  release()
  assert.deepEqual(send("repeat", "repeat"), [])
  assert.deepEqual(send("keydown"), ["keydown"], "a fresh press")
  assert.deepEqual(send("pointerup", "click"), ["pointerup"])
})

test("a screen reader's click, with nothing down before it, is stopped under a hold and heard after one", () => {
  const { hold, send } = setup()
  const release = hold.begin()
  send(...TOUCH)
  assert.deepEqual(send("key-click"), [])
  release()
  assert.deepEqual(send("key-click"), ["click"])
})

test("a held press is forgotten a moment after it lifts, with no other press needed", (t) => {
  const { hold, send } = setup()
  let now = 1_000
  t.mock.method(performance, "now", () => now)
  const release = hold.begin()
  send("pointerdown", "pointerup")
  release()
  assert.deepEqual(send("click"), [])
  now += 500
  assert.deepEqual(send("click"), ["click"])
})
