import assert from "node:assert/strict"
import { test } from "node:test"

import { FEATS } from "../core/feats.ts"
import { AGAIN, EVERY_LINE, HELLO, KEPT, LOST, STUCK, TOOK, TURNED, WON } from "./lines.ts"

test("a dozen of each line that comes often, and four hellos from each bird", () => {
  for (const list of [TURNED, TOOK, KEPT, STUCK, AGAIN, WON, LOST]) assert.ok(new Set(list).size >= 12)
  for (const list of Object.values(HELLO)) assert.equal(new Set(list).size, 4)
})
test("no line names an amount of time or points, or judges the child", () => {
  for (const line of [...EVERY_LINE, ...FEATS.map((f) => f.say)]) {
    assert.doesNotMatch(line, /\b(minutes?|seconds|points?|coins?|clever|smart|stupid|bad|wrong|fail|lose|lost)\b/i, line)
    assert.ok(line.length <= 44, line)
  }
})
test("a line with a number in it says how many turned", () => {
  for (const line of [...TURNED, ...TOOK]) assert.match(line, /\{n\}/)
})
