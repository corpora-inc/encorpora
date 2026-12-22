import assert from "node:assert/strict"
import { test } from "node:test"

import { contrast } from "../../../../parts/grid/index.ts"
import { COATS, KINDS, LINE } from "./birds.ts"
import { WOODS } from "./scene.ts"

test("yours is pale and theirs is dark, in every coat and every kind: told apart with no color", () => {
  for (const [id, c] of Object.entries(COATS)) for (const [who, k] of Object.entries(KINDS)) assert.ok(contrast(c.body, k.body) >= 4, `${id}, ${who}`)
})
test("on every lattice each bird stands out from the perch, by its body or the line about it", () => {
  for (const [id, w] of Object.entries(WOODS)) {
    assert.ok(contrast(LINE, w.seat) >= 3, `your line on ${id}`)
    for (const [who, k] of Object.entries(KINDS)) assert.ok(contrast(k.body, w.seat) >= 3, `${who} on ${id}: ${contrast(k.body, w.seat).toFixed(1)}`)
  }
})
test("no two rivals bring the same kind: each differs from every other in tail, head or face, and most in two", () => {
  const all = Object.values(KINDS)
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) assert.ok([a.tail === b.tail, a.head === b.head, a.face === b.face].filter((x) => !x).length >= 2)
})
