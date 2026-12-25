// The lines: a dozen or more for what comes often, none said again until the
// others have been, all short, and none that judges, hurries or counts.

import assert from "node:assert/strict"
import { test } from "node:test"

import { byeScore, chainCall, LINES, type Moment, rowCall, Speaker } from "./lines.ts"
import { Game } from "./sim/game.ts"
import { goalText } from "./sim/goals.ts"
import { jarById } from "./sim/jars.ts"
import { Pilot } from "./sim/pilot.ts"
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

test("every call for a chain names its true length, lucky or aimed, and never a multiplication", () => {
  let calls = 0
  for (let seed = 1; seed <= 4; seed++) {
    const game = new Game({ jar: jarById("pantry"), seed })
    const pilot = new Pilot("middling", seed)
    let merged = 0
    for (let i = 0; i < 60 * 120 && !game.over; i++) {
      pilot.play(game, 1 / 60)
      game.update(1 / 60)
      for (const e of game.events) {
        // A new drop, or a power's own work, begins a new chain.
        if (e.type === "drop" || e.type === "trick") merged = 0
        if (e.type !== "merge") continue
        merged += 1
        if (e.chain < 3) continue
        const { text, more } = chainCall("Tumble", e.chain)
        assert.equal(more, `${merged} in a chain`)
        assert.doesNotMatch(text + more, /×/)
        calls += 1
      }
      game.events.length = 0
    }
  }
  assert.ok(calls > 20, `${calls} calls`)
})

test("a streak and a row of matches are called in the words of their own goals, and never alike", () => {
  for (let n = 3; n <= 12; n++) {
    assert.equal(rowCall("streak", n), goalText({ kind: "streak", n }).toLowerCase())
    assert.equal(rowCall("match", n), goalText({ kind: "match", n }))
    assert.notEqual(rowCall("streak", n), rowCall("match", n))
  }
})
