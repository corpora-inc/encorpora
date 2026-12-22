import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../core/rng.ts"
import { WORDS, type WordKind, Words } from "./words.ts"

const kinds = Object.keys(WORDS) as WordKind[]

test("everything said often has a dozen forms or more, short enough for a small pool", () => {
  for (const kind of kinds) {
    const lines: readonly string[] = WORDS[kind]
    assert.ok(lines.length >= 12, kind)
    assert.equal(new Set(lines).size, lines.length, kind)
    for (const line of lines) assert.ok(line.length <= 24, line)
  }
})

test("no line comes again until all the others of its kind have been, nor twice running", () => {
  const rng = new Rng(5)
  const words = new Words(() => rng.next())
  for (const kind of kinds) {
    const n = WORDS[kind].length
    const said = Array.from({ length: n * 20 }, () => words.say(kind))
    for (let round = 0; round < 20; round++) assert.equal(new Set(said.slice(round * n, round * n + n)).size, n, kind)
    for (let i = 1; i < said.length; i++) assert.notEqual(said[i], said[i - 1])
  }
})
