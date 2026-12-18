// While the arcade's host holds the game (its problem, its bar's pause, a hidden
// page), nothing on screen may change. The frame loop stops; a wall-clock timer
// would not. So every delayed step the arcade can reach runs on the game's own
// clock, which only the frame loop advances. Read from the source, as
// `levelup.test.ts` does, because the game needs a DOM to run.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const GAME = readFileSync(fileURLToPath(new URL("./game.ts", import.meta.url)), "utf8")

/** The name of the method each line belongs to. */
function methodsUsing(pattern: RegExp): string[] {
  const found = new Set<string>()
  let current = ""
  for (const line of GAME.split("\n")) {
    const m = /^ {2}(?:private |async )*([a-zA-Z]+)(?:\(.*\{\s*$| = \()/.exec(line)
    if (m) current = m[1] as string
    if (pattern.test(line)) found.add(current)
  }
  return [...found].sort()
}

function methodBody(name: string): string {
  const at = GAME.search(new RegExp(`^ {2}(?:private )?(?:async )?${name}(?:\\(| = \\()`, "m"))
  assert.notEqual(at, -1, `Game.${name} is gone`)
  const open = GAME.indexOf("{", at)
  let depth = 0
  for (let i = open; i < GAME.length; i++) {
    if (GAME[i] === "{") depth++
    else if (GAME[i] === "}" && --depth === 0) return GAME.slice(open + 1, i)
  }
  throw new Error(`Game.${name} does not close`)
}

test("a wall-clock timer is used only on Dynawalla's own paths, never one the arcade reaches", () => {
  // `answer` is the CORE's question and `riftAnswer` the RIFT's: both are
  // Dynawalla's alone. In the arcade a core is a surge and a fall is a revive offer.
  assert.deepEqual(methodsUsing(/\bsetTimeout\(|\bsetInterval\(/), ["answer", "riftAnswer"])
  assert.match(methodBody("checkCore"), /if \(this\.play\) this\.surge\(\)\s*else this\.openQuestion\(\)/)
  assert.match(methodBody("die"), /if \(this\.play\) \{/)
})

test("the game's own delays run on the frame loop, which a hold stops", () => {
  const tick = methodBody("tick")
  assert.match(tick, /if \(!this\.alive \|\| this\.held\) return/)
  assert.ok(tick.indexOf("this.wallT += frame") < tick.indexOf("this.runDue()"), "due steps run after the game's clock moves")
  assert.match(methodBody("openCache"), /this\.after\(/)
})
