// The ladder, in small: each rival beats the one below it, and the first one
// is beaten by a child who moves anywhere at all. `tools/ladder.ts` runs the
// long version.

import assert from "node:assert/strict"
import { test } from "node:test"

import { BOTS, type Bot, Thought } from "./bots.ts"
import { kindOf } from "./kinds.ts"
import { AWAY, DREW, HOPS, LINES, LOST, type Moment, SOLVED, Talk, WON } from "./lines.ts"
import { botPlayer, childPlayer, series } from "./players.ts"
import { type Rules, startBoard } from "./rules.ts"
import { Rng } from "./rng.ts"

const little = kindOf("little")?.rules as Rules
const bot = (i: number) => BOTS[i] as Bot

test("each rival beats the one below it on the Little Pond", () => {
  for (let i = 1; i < 6; i++) {
    const r = series(little, botPlayer(bot(i)), botPlayer(bot(i - 1)), 16, i)
    assert.ok(r.won >= r.lost + 4, `${bot(i).name} v ${bot(i - 1).name}: ${r.won} won, ${r.lost} lost`)
  }
})

test("Dabble loses more than it wins to a child who moves anywhere, and Dozer does not", () => {
  const a = series(little, childPlayer("careless"), botPlayer(bot(0)), 60, 1)
  assert.ok(a.won > a.lost * 1.5, `${a.won} won, ${a.lost} lost`)
  assert.ok(a.lost > 0, "but not every time")
  const b = series(little, childPlayer("careless"), botPlayer(bot(2)), 40, 1)
  assert.ok(b.won < b.lost)
})

test("a rival that has won a few in a row eases", () => {
  const plain = series(little, childPlayer("thinking"), botPlayer(bot(4)), 40, 3)
  const eased = series(little, childPlayer("thinking"), botPlayer(bot(4), 3), 40, 3)
  assert.ok(eased.won > plain.won, `${plain.won} won before, ${eased.won} eased`)
})

test("a rival plays the same however its thinking is sliced", () => {
  const b = startBoard(little)
  const a = new Thought(bot(5), little, b, -1, [])
  const c = new Thought(bot(5), little, b, -1, [])
  while (!a.step(50)) {}
  while (!c.step(5000)) {}
  assert.deepEqual(a.choose(new Rng(3)), c.choose(new Rng(3)))
})

test("every rival has its own words for every moment, short enough for its bubble", () => {
  const all = new Set<string>()
  let n = 0
  for (const b of BOTS) {
    for (const [moment, list] of Object.entries(LINES[b.id]) as [Moment, readonly string[]][]) {
      // What is heard many times a game has a dozen ways; what comes once a game, six.
      assert.ok(list.length >= (["hello", "nice", "wow", "mine"].includes(moment) ? 12 : 6), `${b.name} ${moment}: ${list.length}`)
      for (const line of list) {
        assert.ok(line.length <= 34, `"${line}" is ${line.length} long`)
        all.add(line)
        n += 1
      }
    }
  }
  assert.equal(all.size, n, "no two rivals say the same thing")
})

test("the words over the water and on the cards come in a dozen ways or near it", () => {
  assert.ok(HOPS[2].length >= 12 && HOPS[3].length >= 12 && HOPS[4].length >= 8 && HOPS[5].length >= 6)
  for (const list of [WON, LOST, SOLVED, AWAY]) assert.ok(list.length >= 12 && new Set(list).size === list.length)
  assert.ok(DREW.length >= 8)
})

test("a line does not come back until the rest have been heard", () => {
  const talk = new Talk(new Rng(1))
  for (let round = 0; round < 20; round++) {
    const heard = new Set(HOPS[2].map(() => talk.deal("two", HOPS[2])))
    assert.equal(heard.size, HOPS[2].length)
  }
  let last = ""
  for (let i = 0; i < 200; i++) {
    const line = talk.say("dabble", "crownYou")
    assert.notEqual(line, last)
    last = line
  }
})
