// The lines: a dozen or more for what comes often, none said again until the
// others have been, all short, and none that judges, hurries or counts.

import assert from "node:assert/strict"
import { test } from "node:test"

import { byeScore, chainCall, LINES, type Moment, Speaker } from "./lines.ts"
import { Rng } from "./sim/rng.ts"

test("a dozen lines or more for every moment that comes often, all different, all short", () => {
  for (const [moment, lines] of Object.entries(LINES)) {
    assert.ok(lines.length >= 12, `${moment}: ${lines.length}`)
    assert.equal(new Set(lines).size, lines.length, moment)
    for (const line of lines) assert.ok(line.length <= 24, `"${line}" is long`)
  }
})

test("no line judges, hurries, or names an amount", () => {
  for (const line of Object.values(LINES).flat()) assert.doesNotMatch(line, /\d|wrong|fail|lose|lost|bad|hurry|quick|last|minute|second|point|too slow|try harder|oops/i, line)
})

test("no line comes again until the others have been, nor twice running", () => {
  const rng = new Rng(3)
  const speaker = new Speaker(() => rng.next())
  for (const moment of Object.keys(LINES) as Moment[]) {
    const n = LINES[moment].length
    let before = ""
    for (let round = 0; round < 4; round++) {
      const said = Array.from({ length: n }, () => speaker.say(moment))
      assert.equal(new Set(said).size, n)
      assert.notEqual(said[0], before)
      before = said.at(-1) as string
    }
  }
})

test("the goodbye calls a score a best only when it is one", () => {
  assert.equal(byeScore({ best: 322, record: 0 }), "This time")
  assert.equal(byeScore({ best: 5400, record: 5400 }), "New best!")
  assert.equal(byeScore({ best: 900, record: 300 }), "This time", "a best in one jar, and a higher score in another that is none")
})

test("a chain's call has a multiplication sign only when its points were multiplied", () => {
  for (const word of [...LINES.chain, ...LINES.bigChain]) {
    assert.equal(chainCall(word, 1), `${word}!`)
    assert.equal(chainCall(word, 4), `${word} ×4`)
  }
})
