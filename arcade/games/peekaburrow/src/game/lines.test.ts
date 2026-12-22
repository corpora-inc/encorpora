import assert from "node:assert/strict"
import { test } from "node:test"

import { ALL_LINES, Lines } from "./lines.ts"

test("lines are many, short enough for a small phone, and do not come back soon", () => {
  assert.ok(new Set(ALL_LINES).size > 180, String(new Set(ALL_LINES).size))
  for (const l of ALL_LINES) assert.ok(l.length <= 32, l)
  const lines = new Lines()
  let last: string[] = []
  for (let i = 0; i < 300; i++) {
    const l = lines.nod("match")
    assert.ok(!last.includes(l), l)
    last = [...last, l].slice(-8)
  }
})
