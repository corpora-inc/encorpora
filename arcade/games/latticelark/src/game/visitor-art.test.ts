import assert from "node:assert/strict"
import { test } from "node:test"

import { PLANTS } from "../core/plants.ts"
import { bedOf, VISITORS } from "../core/visitors.ts"
import { alike, CAST, mask } from "../../tools/silhouettes.ts"
import { VISITOR_ART } from "./visitor-art.ts"

test("everyone who comes to the garden is drawn, and has a bed of their own", () => {
  assert.deepEqual([...VISITOR_ART].sort(), VISITORS.map((v) => v.id).sort())
  assert.equal(new Set(VISITORS.map((_, i) => bedOf(i, PLANTS.length))).size, VISITORS.length)
  assert.equal(new Set(VISITORS.map((v) => v.name)).size, VISITORS.length)
})

test("no two birds and no two visitors are one drawing in another colour: as black shapes at 48 px they can be told apart", () => {
  for (const kind of ["bird", "visitor"] as const) {
    const [a, b, share] = alike(kind)[0] as readonly [string, string, number]
    assert.ok(share < 0.8, `${a} and ${b} share ${Math.round(share * 100)}% of their shape`)
  }
})

test("each is drawn whole inside its picture", () => {
  for (const who of CAST) {
    const s = 96
    const m = mask(who, s)
    let edge = 0
    for (let i = 0; i < s; i++) edge += (m[i] as number) + (m[i * s] as number) + (m[i * s + s - 1] as number)
    assert.equal(edge, 0, `${who.id} runs out of its picture`)
  }
})
