import assert from "node:assert/strict"
import { test } from "node:test"

import { FEATS } from "../core/feats.ts"
import { RIVALS } from "../core/rivals.ts"
import { EVEN, LOST, WON } from "./lines.ts"
import { EVERY_VOICE, lineOf, type Said, VOICES } from "./voices.ts"

const KINDS: readonly Said[] = ["hello", "turned", "took", "kept", "stuck", "again"]

test("each bird has a dozen of everything it says, and no two birds say the same", () => {
  for (const list of [WON, LOST]) assert.ok(new Set(list).size >= 12)
  for (const { id } of RIVALS) for (const kind of KINDS) assert.equal(new Set(VOICES[id][kind]).size, 12, `${id} ${kind}`)
  assert.equal(new Set(EVERY_VOICE).size, EVERY_VOICE.length)
})
test("nothing a bird says comes back within a dozen matches with it, whatever visit they are in", () => {
  for (const { id } of RIVALS) for (const kind of KINDS) for (let from = 0; from < 30; from++) {
    const said = Array.from({ length: 12 }, (_, i) => lineOf(id, kind, from + i))
    assert.equal(new Set(said).size, 12, `${id} ${kind}`)
  }
})
test("no line names an amount of time or points, or judges the child, and each has room in its bubble", () => {
  for (const line of [...EVERY_VOICE, ...WON, ...LOST, ...EVEN, ...FEATS.map((f) => f.say)]) assert.doesNotMatch(line, /\b(minutes?|seconds|points?|coins?|clever|smart|stupid|bad|wrong|fail|lose|lost)\b/i, line)
  for (const line of EVERY_VOICE) assert.ok(line.length <= 34, line)
  for (const f of FEATS) assert.ok(f.say.length <= 44, f.say)
})
test("a line with a number in it says how many turned", () => {
  for (const v of Object.values(VOICES)) for (const line of [...v.turned, ...v.took]) assert.match(line, /\{n\}/)
})
