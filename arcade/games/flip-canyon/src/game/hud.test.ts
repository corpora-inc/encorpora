import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { handAt } from "./hud.ts"

test("the stylesheet runs nothing for ever: what moves in play is moved by the loop, which a pause stops", () => {
  const css = readFileSync(new URL("../style.css", import.meta.url), "utf8")
  assert.deepEqual(css.split("\n").filter((line) => /animation[^:]*:.*\binfinite\b/.test(line)), [])
})

test("the hand presses and lifts, without a jump", () => {
  const height = (t: number) => Number(/translateY\(([\d.]+)px\)/.exec(handAt(t))?.[1])
  let [low, high] = [99, 0]
  for (let t = 0; t < 1240; t += 10) {
    assert.ok(Math.abs(height(t + 10) - height(t)) < 2.5, `at ${t} ms`)
    low = Math.min(low, height(t))
    high = Math.max(high, height(t))
  }
  assert.ok(low === 0 && high > 15)
})
