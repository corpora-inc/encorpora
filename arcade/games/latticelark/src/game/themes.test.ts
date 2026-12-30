import assert from "node:assert/strict"
import { test } from "node:test"

import { ITEMS } from "../catalog.ts"
import { contrast, GARDEN_IDS, theme } from "./themes.ts"

test("every garden the catalog has is drawn, day and evening", () => {
  assert.deepEqual([...GARDEN_IDS].sort(), ITEMS.filter((i) => i.shelf === "garden").map((i) => i.id).sort())
})

test("numbers are easy to read on every square, in every garden, by day and by evening", () => {
  for (const id of GARDEN_IDS) {
    for (const scheme of ["light", "dark"] as const) {
      const t = theme(id, scheme)
      const squares = { pane: t.pane, paneAlt: t.paneAlt, peer: t.peer, same: t.same, chosen: t.chosen, special: t.special, ...Object.fromEntries(t.tints.map((c, i) => [`tint ${i}`, c])) }
      for (const [name, bg] of Object.entries(squares)) {
        assert.ok(contrast(t.ink, bg) >= 6.5, `${id} ${scheme} ${name}: givens ${contrast(t.ink, bg).toFixed(1)}`)
        assert.ok(contrast(t.mine, bg) >= 4.5, `${id} ${scheme} ${name}: the child's ${contrast(t.mine, bg).toFixed(1)}`)
        assert.ok(contrast(t.note, bg) >= 4, `${id} ${scheme} ${name}: notes ${contrast(t.note, bg).toFixed(1)}`)
      }
      assert.ok(contrast(t.clashInk, t.clash) >= 4.5, `${id} ${scheme}: a clash`)
      assert.ok(contrast(t.uiInk, t.ui) >= 7)
      assert.ok(contrast(t.onAccent, t.accent) >= 4, `${id} ${scheme}: buttons ${contrast(t.onAccent, t.accent).toFixed(1)}`)
    }
  }
})
