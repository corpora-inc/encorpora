import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"

import { Fresh } from "../../../../parts/rng/index.ts"
import { WARDROBE } from "../wardrobe.ts"
import { goalOf, LINES, titleOf } from "./lines.ts"
import type { Done } from "./seam.ts"

const done = (more: Partial<Done>): Done => ({ garden: 0, long: 9, eaten: 6, met: [], best: false, by: "tide", hot: false, ...more })

test("every title is true of the run it is said of", () => {
  assert.equal(titleOf(done({ best: true, long: 40 }), new Fresh(4)), "Your longest here!")
  assert.equal(titleOf(done({ met: [5] }), new Fresh(4)), "Pinchy got a wish")
  const fresh = new Fresh(4)
  for (let i = 0; i < 200; i++) {
    const d = done({ long: 3 + (i % 70), eaten: i % 30, by: i % 5 === 0 ? "bump" : "tide", met: [[], [0, 1], [0, 1, 2]][i % 3] as number[] })
    const said = titleOf(d, fresh)
    const line = LINES.find((l) => l.text === said)
    assert.ok(line?.when(d))
  }
})

test("one guest who wished three times is one guest", () => {
  const fresh = new Fresh(4)
  for (let i = 0; i < 40; i++) assert.equal(titleOf(done({ met: [0, 0, 0] }), fresh), "Stilt got a wish")
})

test("a dozen and more, never one twice running, however short the run", () => {
  assert.ok(LINES.length >= 12)
  const fresh = new Fresh(4)
  let last = ""
  for (let i = 0; i < 60; i++) {
    const now = titleOf(done({}), fresh)
    assert.notEqual(now, last)
    last = now
  }
})

test("a goal is short enough for a small card, and never looks reached before it is", () => {
  assert.equal(goalOf(3, 40), "3/40")
  assert.equal(goalOf(999, 1400), "999/1.4k")
  assert.equal(goalOf(12_999, 13_000), "12k/13k")
  for (const { earn } of WARDROBE.items) {
    if (!earn) continue
    const [need] = Object.values(earn) as [number]
    const said = goalOf(need - 1, need)
    assert.ok(said.length <= 9, said)
    const [have, all] = said.split("/")
    assert.notEqual(have, all, said)
  }
})

test("no line on any screen names an amount of time or points", () => {
  for (const file of readdirSync(new URL(".", import.meta.url)).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))) {
    const text = readFileSync(new URL(file, import.meta.url), "utf8")
    for (const [, said = ""] of text.matchAll(/text: "([^"]*)"/g)) assert.doesNotMatch(said, /\d|minute|second|point|hurry|quick/i, `${file}: ${said}`)
  }
})
