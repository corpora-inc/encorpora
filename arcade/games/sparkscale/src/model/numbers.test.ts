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
  assert.equal(short(1e15), "1 Pond")
  assert.equal(short(2.5e18), "2.5 Lake")
  assert.equal(short(3.4e27), "3.4 World")
})

test("a number is rounded down, so a price never shows less than it is", () => {
  assert.equal(short(999_999), "999K")
  assert.equal(short(1_999), "1.99K")
})

test("no number from one to far past the last name is shown in scientific notation", () => {
  for (let e = 0; e <= 120; e += 0.37) {
    const text = short(10 ** e)
    assert.doesNotMatch(text, /e[+-]?\d/i, `10^${e.toFixed(2)} showed as ${text}`)
    assert.ok(text.length <= 16, `10^${e.toFixed(2)} showed as ${text}`)
  }
  assert.equal(short(1e39), "1 Pond\u00a0★1")
  assert.equal(short(4.5e64), "45 Pond\u00a0★2")
})

test("no amount a save can hold shows a run of plusses, and of two amounts the stars, then the word, then the number say which is more", () => {
  const words = NAMES.slice(5).map((n) => n.long)
  /** What a child compares, in the order they would: stars, word, number. */
  const read = (text: string): readonly [number, number, number] => {
    const [, value = "", word = "", stars = "0"] = /^([\d.]+)(?: ([A-Z][a-z]+)(?:\u00a0★(\d+))?|[KMBT])?$/.exec(text) ?? []
    assert.ok(value !== "", text)
    return [Number(stars), words.indexOf(word), Number(value)]
  }
  let last: readonly [number, number, number] = [0, 0, 0]
  for (let e = 15; e <= 308; e += 0.31) {
    const text = short(10 ** e)
    assert.doesNotMatch(text, /\+/, text)
    assert.ok(text.length <= 17, text)
    const now = read(text)
    const first = now.findIndex((x, i) => x !== last[i])
    assert.ok(first < 0 || (now[first] as number) > (last[first] as number), `${text} reads as less than what is less`)
    last = now
  }
  assert.equal(short(Number.MAX_VALUE), "179 Lake\u00a0★12")
})

test("every name is a letter or a word a child can say, and has a word for the ladder", () => {
  for (const n of NAMES.slice(1)) {
    assert.match(n.short, /^([KMBT]| [A-Z][a-z]{2,7})$/)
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
