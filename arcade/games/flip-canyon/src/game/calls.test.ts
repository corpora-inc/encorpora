import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { Calls, FLAG, KEPT, OPEN, PARKED, RODE } from "./calls.ts"

test("a dozen flips in a row are called a dozen ways", () => {
  const calls = new Calls()
  for (const perfect of [true, false]) {
    const said = Array.from({ length: 12 }, () => calls.stunt({ flips: 1, back: true, perfect, air: 1.5 }))
    assert.equal(new Set(said).size, 12)
  }
})

test("no call comes twice running, and a small clean landing is not called", () => {
  const calls = new Calls()
  let last: string | null = ""
  for (let i = 0; i < 200; i++) {
    const said = calls.stunt({ flips: 0, back: false, perfect: true, air: 2 })
    assert.ok(said)
    assert.notEqual(said, last)
    last = said
  }
  assert.equal(calls.stunt({ flips: 0, back: false, perfect: true, air: 0.7 }), null)
  assert.equal(calls.stunt({ flips: 2, back: false, perfect: false, air: 2 })?.toLowerCase().includes("double front flip"), true)
})

test("flags, gates and the end are said a dozen ways or more", () => {
  for (const lines of [FLAG, OPEN, RODE, PARKED]) assert.ok(new Set(lines).size >= 12)
  const calls = new Calls()
  assert.equal(new Set(Array.from({ length: 12 }, (_, i) => calls.flag(i + 1))).size, 12)
  assert.equal(new Set(Array.from({ length: 12 }, () => calls.open())).size, 12)
})

test("a child who finished nothing is not told how the driving was", () => {
  const calls = new Calls()
  for (let i = 0; i < 40; i++) assert.ok(PARKED.includes(calls.timeUp(0, false)))
  for (let i = 0; i < 40; i++) assert.ok(RODE.includes(calls.timeUp(2, true)))
  for (const line of [...PARKED, ...KEPT]) assert.doesNotMatch(line, /good|great|well|ride!|best/i)
  // That a place or a flag waits is said only when a run is kept at one.
  for (const line of [...PARKED, ...RODE]) assert.doesNotMatch(line, /place|kept|flag will/i)
  const said = new Set(Array.from({ length: PARKED.length + KEPT.length }, () => calls.timeUp(0, true)))
  for (const line of KEPT) assert.ok(said.has(line), line)
})

test("no line names an amount of time or points, hurries, or judges", () => {
  const here = new URL(".", import.meta.url)
  const files = ["app.ts", "hud.ts", "calls.ts", "seam.ts", "theme.ts", "dom.ts", "../wild.ts", "../sim/vehicles.ts"]
  let read = 0
  for (const file of files) {
    const source = readFileSync(new URL(file, here), "utf8").replace(/\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm, "")
    for (const [, text = ""] of source.matchAll(/["`]((?:[^"`\\\n]|\\.)*)["`]/g)) {
      // Lines for a child have a capital or a space in them; ids and selectors have neither, or are not words.
      if (!/^[A-Z↺+−{$]/.test(text) || !/[a-z]/.test(text)) continue
      read++
      assert.doesNotMatch(text, /\b(\d+|one|two|five|ten)\s*(more\s*)?(second|sec|minute|min|point|coin)s?\b/i, `${file}: ${text}`)
      assert.doesNotMatch(text, /hurry|quick!|too slow|only \d|you lost|you failed|bad\b|wrong/i, `${file}: ${text}`)
    }
  }
  assert.ok(read > 80, `${read} lines read`)
})
