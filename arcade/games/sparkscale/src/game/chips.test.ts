import assert from "node:assert/strict"
import { test } from "node:test"

import { CHIP_GAP, CHIP_LEAST, chipWindow, decorPerPage } from "./chips.ts"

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

test("a page of decor and its pager fit the frame whichever way it is held", () => {
  // Width, height, and how many columns of 96 px with 6 between fit the card.
  for (const [w, h] of [
    [320, 568],
    [568, 276],
    [390, 844],
    [844, 390],
    [667, 331],
  ] as const) {
    const inner = Math.min(w - 20, 680) - 32
    const columns = Math.floor((inner + 6) / 102)
    const pagerAlone = (w >= 380 && h >= 500) || decorPerPage(h) % columns === 0
    const rows = Math.ceil(decorPerPage(h) / columns)
    // 141 px: a piece not earned yet, with its price, what earns it and its bar.
    const used = rows * 141 + (rows - 1) * 6 + (pagerAlone ? 50 : 0)
    assert.ok(used <= h - 20 - (h < 420 ? 60 : 120), `${w}x${h}: ${rows} rows`)
  }
})
