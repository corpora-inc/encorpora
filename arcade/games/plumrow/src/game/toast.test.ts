import assert from "node:assert/strict"
import { test } from "node:test"

import { Toasts } from "./toast.ts"

function board() {
  const seen: { now: string | null } = { now: null }
  return { seen, toasts: new Toasts((text) => (seen.now = text)) }
}

test("no notice is drawn over a finished row or its card: it goes, and is said when play goes on", () => {
  const { seen, toasts } = board()
  toasts.say("The green ladybirds are back", 3.4, true)
  toasts.tick(0.5)
  assert.equal(seen.now, "The green ladybirds are back")
  toasts.room(false)
  assert.equal(seen.now, null, "gone with the drop that ends the game")
  toasts.tick(10)
  toasts.say("Almost time!", 2.6)
  toasts.say("Last few drops!", 3.5)
  assert.equal(seen.now, null, "nor does another come")
  toasts.room(true)
  assert.equal(seen.now, "The green ladybirds are back")
  toasts.tick(3.5)
  assert.equal(seen.now, null)
})

test("one that was read is not said again, nor one about the time", () => {
  const { seen, toasts } = board()
  toasts.say("The green ladybirds have flown", 3.4, true)
  toasts.tick(3)
  toasts.room(false)
  toasts.room(true)
  assert.equal(seen.now, null)
  toasts.say("Almost time!", 2.6)
  toasts.room(false)
  toasts.room(true)
  assert.equal(seen.now, null)
  toasts.room(false)
  toasts.say("The green ladybirds are back", 3.4, true)
  assert.equal(seen.now, null)
  toasts.room(true)
  assert.equal(seen.now, "The green ladybirds are back", "one that came meanwhile has waited")
})
