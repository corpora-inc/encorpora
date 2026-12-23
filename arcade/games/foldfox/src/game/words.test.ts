// Never canned: a dozen or more lines for each occasion, none said again until the others have been.

import assert from "node:assert/strict"
import { test } from "node:test"

import { createWords, linesFor, OCCASIONS } from "./words.ts"

test("every occasion has a dozen lines or more, all different, all short", () => {
  for (const o of OCCASIONS) {
    const lines = linesFor(o)
    assert.ok(lines.length >= 12, o)
    assert.equal(new Set(lines).size, lines.length, o)
    for (const line of lines) assert.ok(line.length <= 32, line)
  }
})

test("no line comes back until the others have been said, nor twice running", () => {
  const say = createWords()
  for (const o of OCCASIONS) {
    const n = linesFor(o).length
    let last = ""
    for (let round = 0; round < 20; round++) {
      const said = new Set<string>()
      for (let i = 0; i < n; i++) {
        const line = say(o)
        assert.notEqual(line, last)
        last = line
        said.add(line)
      }
      assert.equal(said.size, n)
    }
  }
})
