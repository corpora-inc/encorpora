import assert from "node:assert/strict"
import { test } from "node:test"

import { contrast } from "../../../../parts/grid/index.ts"
import { FEATS } from "../core/feats.ts"
import { COATS, KINDS, LINE } from "./birds.ts"
import { readPic } from "./deeds.ts"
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
test("each feather has a picture of its own of what it is for: whole rows, in what the picture knows", () => {
  assert.equal(new Set(FEATS.map((f) => f.pic)).size, FEATS.length)
  for (const f of FEATS) {
    const towers = readPic(f.pic)
    assert.ok(towers.length <= 2, f.id)
    for (const rows of towers) for (const row of rows) {
      assert.match(row, /^[.xXoOnh]+$/, f.id)
      assert.equal(row.length, rows[0]?.length, f.id)
    }
  }
})
test("a picture says what is so: a win has more of yours, five turned are five", () => {
  const last = (id: string) => (readPic(FEATS.find((f) => f.id === id)?.pic ?? "").at(-1) ?? []).join("")
  const [mine, theirs] = [(id: string) => last(id).replace(/[^xXn]/g, "").length, (id: string) => last(id).replace(/[^oO]/g, "").length]
  for (const id of ["song", "alone", "late", "back", "second", "wide", "rare", "sweep"]) assert.ok(mine(id) > theirs(id), id)
  assert.ok(mine("big") >= 2 * theirs("big"))
  assert.ok(mine("close") - theirs("close") <= 2 && mine("close") > theirs("close"))
  assert.equal(mine("shared"), theirs("shared"))
  assert.equal(theirs("five"), 5)
  assert.ok(theirs("eight") >= 8)
  assert.ok(last("wide").length >= 50)
  assert.equal(theirs("sweep"), 0)
})
