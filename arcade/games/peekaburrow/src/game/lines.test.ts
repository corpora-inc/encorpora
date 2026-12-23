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

test("asked for the longest, a card says it every time; else never the same twice running", () => {
  const lines = new Lines()
  const some = Array.from({ length: 40 }, () => lines.title())
  lines.longest = true
  const most = lines.title()
  assert.equal(lines.title(), most)
  assert.ok(some.every((t) => t.length <= most.length))
  assert.ok(lines.gold().length > 20 && lines.onCard("moonwit", "lost").length > 20)
  lines.longest = false
  for (let i = 0, last = ""; i < 60; i++) {
    const next = lines.title()
    assert.notEqual(next, last)
    last = next
  }
})
