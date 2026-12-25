import assert from "node:assert/strict"
import { test } from "node:test"

import { LINES, momentOf, TITLES, titleOf, Words } from "./words.ts"

test("a dozen of each frequent line, none said twice, none that names an amount or hurries", () => {
  const all = [...Object.values(LINES), ...Object.values(TITLES)].flat()
  for (const [k, list] of Object.entries(LINES)) assert.equal(new Set(list).size, 12, k)
  assert.equal(new Set(all).size, all.length)
  for (const line of all) assert.doesNotMatch(line, /\d|minute|second|point|hurry|quick|fast/i)
})

test("each line is said only when it is true", () => {
  assert.equal(momentOf(1, 2, false, false), "ace")
  assert.equal(momentOf(2, 2, false, false), "par")
  assert.equal(momentOf(4, 2, false, false), "over")
  assert.equal(momentOf(9, 2, false, true), "long")
  assert.equal(momentOf(7, 2, true, true), "nudged")
  assert.equal(titleOf([3, 3, 3]), "all")
  assert.equal(titleOf([3, 2, 1]), "most")
  assert.equal(titleOf([1, 1, 2]), "some")
})

test("no line comes again until the others of its kind have been", () => {
  const words = new Words()
  const said = Array.from({ length: 12 }, () => words.hole("par"))
  assert.equal(new Set(said).size, 12)
})
