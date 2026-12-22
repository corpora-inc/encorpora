import assert from "node:assert/strict"
import { test } from "node:test"

import { LINE_KINDS, linesOf, say } from "./lines.ts"

test("each thing said often has a dozen ways, all short, none twice before the others", () => {
  for (const kind of LINE_KINDS) {
    const all = linesOf(kind)
    assert.ok(all.length >= 12, kind)
    assert.equal(new Set(all).size, all.length)
    for (const line of all) assert.ok(line.length <= 36, line)
    let before = ""
    for (let round = 0; round < 5; round++) {
      const said = new Set<string>()
      for (let i = 0; i < all.length; i++) {
        const line = say(kind, "Moss Dragon")
        assert.notEqual(line, before, "the same line twice running")
        before = line
        said.add(line)
      }
      assert.equal(said.size, all.length)
    }
  }
})
