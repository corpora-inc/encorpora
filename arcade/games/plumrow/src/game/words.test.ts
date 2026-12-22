import assert from "node:assert/strict"
import { test } from "node:test"

import { ANIMALS } from "../core/animals.ts"
import { Rng } from "../core/rng.ts"
import { ALL_LINES, type Moment, Words } from "./words.ts"

const MOMENTS: readonly Moment[] = ["hello", "again", "back", "ready", "two", "blocked", "stopped", "near", "undo", "wait", "pull", "dew", "won", "lost", "shared", "second"]

test("there is a great deal to say, and every line is short", () => {
  assert.ok(ALL_LINES.length > 200, `${ALL_LINES.length} lines`)
  for (const line of ALL_LINES) assert.ok(line.length <= 46, line)
})

test("no line judges", () => {
  for (const line of ALL_LINES) assert.doesNotMatch(line, /\b(wrong|bad|stupid|dumb|loser|fail|mistake|silly|easy|should have|your fault|too slow)\b/i)
})

test("the same line does not come back soon", () => {
  for (const { id } of ANIMALS) {
    const rng = new Rng(3)
    const words = new Words(() => rng.next())
    for (const moment of MOMENTS) {
      let last = ""
      const seen = new Set<string>()
      for (let i = 0; i < 40; i++) {
        const line = words.say(id, moment)
        assert.notEqual(line, last, `${id} ${moment}`)
        last = line
        seen.add(line)
      }
      assert.ok(seen.size >= 3, `${id} ${moment}: ${seen.size}`)
    }
  }
})

test("a game that goes on is never greeted as a fresh one", () => {
  for (const { id } of ANIMALS) {
    const rng = new Rng(9)
    const words = new Words(() => rng.next())
    for (let i = 0; i < 30; i++) assert.doesNotMatch(words.say(id, "back"), /\b(fresh|new|start|begin|another)\b/i)
  }
})
