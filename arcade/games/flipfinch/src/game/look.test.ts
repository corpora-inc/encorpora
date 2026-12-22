import assert from "node:assert/strict"
import { test } from "node:test"

import { contrast } from "../../../../parts/grid/index.ts"
import { COATS, LINE, NIGHT } from "./birds.ts"
import { WOODS } from "./scene.ts"

test("yours is pale and theirs is dark in every coat: told apart with no color", () => {
  for (const [id, c] of Object.entries(COATS)) assert.ok(contrast(c.body, NIGHT.body) >= 5, id)
})
test("on every lattice each bird stands out from the perch, by its body or the line about it", () => {
  for (const [id, w] of Object.entries(WOODS)) {
    assert.ok(contrast(LINE, w.seat) >= 3, `your line on ${id}`)
    assert.ok(contrast(NIGHT.body, w.seat) >= 3, `theirs on ${id}`)
  }
})
