// The effects budget as the game spends it. Read from the source, as
// `levelup.test.ts` does; the arithmetic is tested in `effects.test.ts`.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const GAME = readFileSync(fileURLToPath(new URL("./game.ts", import.meta.url)), "utf8")

function body(name: string): string {
  const at = GAME.search(new RegExp(`^ {2}(?:private )?(?:async )?${name}(?:\\(| = \\()`, "m"))
  assert.notEqual(at, -1, `${name} is gone`)
  const open = GAME.indexOf("{\n", at)
  let depth = 0
  for (let i = open; i < GAME.length; i++) {
    if (GAME[i] === "{") depth++
    else if (GAME[i] === "}" && --depth === 0) return GAME.slice(open + 1, i)
  }
  throw new Error(`${name} does not close`)
}

test("every particle asks the budget: the live cap, then the frame's, with the reserve kept for deaths", () => {
  const particle = body("particle")
  assert.ok(particle.indexOf("this.fx.live") < particle.indexOf("this.P.pool.spawn()"))
  assert.match(particle, /budget === "death" \? this\.fx\.perFrame : this\.fx\.perFrame - this\.fx\.reserve/)
  assert.match(particle, /this\.fxSpent\+\+/)
})

test("an ordinary death waits for the frame's others; a warden's burst is its own moment", () => {
  const slay = body("slay")
  assert.match(slay, /this\.deaths\.push\(/)
  assert.match(slay, /"moment"/)
  assert.doesNotMatch(slay, /110 \* \(0\.35/, "no spray per ordinary death")
})

test("the frame's budget starts fresh, and its deaths are drawn after the steps", () => {
  const tick = body("tick")
  const reset = tick.indexOf("this.fxSpent = 0")
  const steps = tick.indexOf("this.step(STEP)")
  const flush = tick.indexOf("this.flushDeaths()")
  assert.ok(reset !== -1 && reset < steps && steps < flush)
})

test("a change of tier changes the budget", () => {
  assert.match(body("retier"), /this\.fx = fxBudget\(this\.T\)/)
})

test("halos are drawn only where the tier keeps them: creatures, gems, shock rings", () => {
  const draw = body("draw")
  assert.equal((draw.match(/if \(this\.T\.halos\) r\.sprite\(/g) ?? []).length, 3)
})
