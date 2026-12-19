// Numbers a child reads: short, never scientific, never rounded up past a price.

import assert from "node:assert/strict"
import { test } from "node:test"

import { duration, NAMES, short, sizeWord } from "./numbers.ts"

test("small numbers are whole, with one decimal only when asked below ten", () => {
  assert.equal(short(0), "0")
  assert.equal(short(7), "7")
  assert.equal(short(999), "999")
  assert.equal(short(0.4, true), "0.4")
  assert.equal(short(3.75, true), "3.7")
  assert.equal(short(3, true), "3")
})

test("big numbers are three digits at most, then a name", () => {
  assert.equal(short(1000), "1K")
  assert.equal(short(1234), "1.23K")
  assert.equal(short(12_345), "12.3K")
  assert.equal(short(123_456), "123K")
  assert.equal(short(4_560_000), "4.56M")
  assert.equal(short(1e15), "1Dr")
  assert.equal(short(2.5e18), "2.5Sp")
})

test("a number is rounded down, so a price never shows less than it is", () => {
  assert.equal(short(999_999), "999K")
  assert.equal(short(1_999), "1.99K")
})

test("no number from one to far past the last name is shown in scientific notation", () => {
  for (let e = 0; e <= 120; e += 0.37) {
    const text = short(10 ** e)
    assert.doesNotMatch(text, /e[+-]?\d/i, `10^${e.toFixed(2)} showed as ${text}`)
    assert.ok(text.length <= 12, `10^${e.toFixed(2)} showed as ${text}`)
  }
  assert.match(short(1e70), /Ze$/)
})

test("every name is short enough for a button, and has a word", () => {
  for (const n of NAMES.slice(1)) {
    assert.ok(n.short.length <= 2)
    assert.ok(n.long.length > 0)
  }
  assert.equal(sizeWord(5e6), "million")
  assert.equal(sizeWord(12), "")
})

test("durations read as a child says them", () => {
  assert.equal(duration(40), "40s")
  assert.equal(duration(180), "3 min")
  assert.equal(duration(7800), "2 h 10 min")
  assert.equal(duration(7200), "2 h")
})

test("something unreadable is still a word, not a crash", () => {
  assert.equal(short(Number.POSITIVE_INFINITY), "lots")
  assert.equal(short(Number.NaN), "0")
})
