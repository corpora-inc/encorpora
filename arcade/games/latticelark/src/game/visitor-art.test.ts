import assert from "node:assert/strict"
import { test } from "node:test"

import { PLANTS } from "../core/plants.ts"
import { bedOf, VISITORS } from "../core/visitors.ts"
import { VISITOR_ART } from "./visitor-art.ts"

test("everyone who comes to the garden is drawn, and has a bed of their own", () => {
  assert.deepEqual([...VISITOR_ART].sort(), VISITORS.map((v) => v.id).sort())
  assert.equal(new Set(VISITORS.map((_, i) => bedOf(i, PLANTS.length))).size, VISITORS.length)
  assert.equal(new Set(VISITORS.map((v) => v.name)).size, VISITORS.length)
})
