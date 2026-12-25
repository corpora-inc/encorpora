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
  const send = (...types: string[]) => {
    told.length = 0
    for (const type of types) {
      let stopped = false
      const event = { cancelable: true, preventDefault() {}, stopImmediatePropagation: () => (stopped = true) } as unknown as Event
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
  assert.deepEqual(send("keydown", "keyup", "click"), ["keyup"])
  release()
  assert.deepEqual(send(...TOUCH), TOUCH)
  assert.deepEqual(send("keydown", "keyup", "click"), ["keydown", "keyup", "click"])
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
