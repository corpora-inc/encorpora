import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { BOTS } from "./core/bots.ts"
import { FEATS } from "./core/feats.ts"
import { bendAt, campOf } from "./core/upstream.ts"
import { movesFor } from "./core/rules.ts"
import { ALL_FLOWERS, emptySave } from "./save.ts"
import { GIFT_ORDER, ITEMS, itemKey, openRivals, progress, SKUS } from "./wardrobe.ts"

test("game.json sells exactly the wardrobe, and every look can be earned", () => {
  const manifest = JSON.parse(readFileSync(new URL("../game.json", import.meta.url), "utf8")) as { skus: Record<string, unknown> }
  assert.deepEqual(Object.keys(manifest.skus).sort(), [...SKUS].sort())
  for (const i of ITEMS) {
    if (!i.earn) continue
    const need = progress(emptySave(), i.earn)[1]
    const most = i.earn.by === "flowers" ? ALL_FLOWERS : i.earn.by === "feats" ? FEATS.length : i.earn.by === "puzzles" ? 64 : Number.POSITIVE_INFINITY
    assert.ok(need <= most, itemKey(i))
  }
  for (const key of GIFT_ORDER) assert.ok(ITEMS.some((i) => itemKey(i) === key), key)
})

test("rivals open one at a time, three to begin with", () => {
  const save = emptySave()
  assert.equal(openRivals(save).length, 3)
  save.fl["little:dabble"] = 1
  assert.equal(openRivals(save).length, 3)
  save.fl["dash:zizz"] = 1
  assert.equal(openRivals(save).length, 4)
  for (const b of BOTS) save.fl[`classic:${b.id}`] = 1
  assert.equal(openRivals(save).length, 8)
})

test("every bend of the river can be played, and it gets harder", () => {
  for (let seed = 1; seed <= 40; seed++) {
    let last = ""
    for (let n = 1; n <= 40; n++) {
      const b = bendAt(seed, n)
      assert.deepEqual(b, bendAt(seed, n))
      assert.ok(movesFor(b.rules, b.start, 1).length > 0 && movesFor(b.rules, b.start, -1).length > 0)
      if (n > 1 && n <= 16) assert.notEqual(b.twist, last, `bends ${n - 1} and ${n} differ`)
      last = b.twist
    }
  }
  assert.equal(bendAt(3, 1).bot.id, "dabble")
  assert.equal(bendAt(3, 30).bot.id, "moonfin")
  // A lost bend is free to try again from a camp no more than three bends back, with the same rival.
  for (let n = 1; n <= 40; n++) {
    assert.ok(campOf(n) <= n && n - campOf(n) <= 3, `${n}: ${campOf(n)}`)
    assert.equal(bendAt(1, campOf(n)).bot, bendAt(1, n).bot)
  }
})
