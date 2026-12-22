import assert from "node:assert/strict"
import { test } from "node:test"

import { CHIP_GAP, CHIP_LEAST, chipWindow } from "./chips.ts"

test("a row of chips never runs past its card, and the chosen one is always in it", () => {
  // From a small phone on its side (237) to a tablet.
  for (const width of [237, 241, 268, 288, 300, 358, 392, 604]) {
    for (let total = 1; total <= 9; total++) {
      for (let chosen = 0; chosen < total; chosen++) {
        const w = chipWindow(total, chosen, width)
        const cells = w.count + (w.arrows ? 2 : 0)
        assert.ok(cells * CHIP_LEAST + (cells - 1) * CHIP_GAP <= width, `${total} in ${width}`)
        assert.ok(chosen >= w.from && chosen < w.from + w.count)
        assert.ok(w.from >= 0 && w.from + w.count <= total && w.count >= 1)
      }
    }
  }
})
