// What a rival says is so. Lines that claim something stand in `CLAIMS` with
// what must be so; here every kind of claim is looked for in all the others,
// and thousands of real games are played and listened to.

import assert from "node:assert/strict"
import { test } from "node:test"

import { BOTS, type Bot } from "./bots.ts"
import { reasonOf, reasonsFor } from "./endings.ts"
import { KINDS, kindOf } from "./kinds.ts"
import { AWAY, CLAIMS, DREW, factsOf, LINES, LOST, type Moment, NO_FACTS, SOLVED, SOLVED_ALONE, Talk, turnedLine, WON } from "./lines.ts"
import { Match } from "./match.ts"
import { botPlayer, childPlayer } from "./players.ts"
import { crowns, readBoard, type Rules } from "./rules.ts"
import { hashSeed, Rng } from "./rng.ts"

/** Words that claim something about the game, and what. */
const CLOSE_WORDS = /\bclose\b|nearly|near thing|\bnear\b|almost|whisker|only just|photo finish|had me|one more (hop|push)|by (a|one|the) (wing|tip|bite)|feather between|ripple between|star away/i
const LAST_WORDS = /one more (hop|push)|last (crust|crumb)|down to crumbs/i
const THREE_WORDS = /triple|three|main and|\b(hop|boing|zip)[, -]+\1[, -]+\1\b/i
const CLEAN_WORDS = /every last|plate clean|last crumb|nobody sank/i
const FIRST_WORDS = /\bfirst to\b|beat me to|you start/i
const claims = [CLOSE_WORDS, LAST_WORDS, THREE_WORDS, CLEAN_WORDS, FIRST_WORDS]

test("no line outside the list of claims claims anything", () => {
  for (const b of BOTS) {
    for (const [moment, list] of Object.entries(LINES[b.id]) as [Moment, readonly string[]][]) {
      for (const line of list) {
        for (const words of claims) {
          // Three of a kind is a claim only of a hop.
          if (words === THREE_WORDS && moment !== "wow") continue
          // "Close" and the like claim something at the end of a game.
          if (words === CLOSE_WORDS && moment !== "won" && moment !== "lost" && moment !== "draw") continue
          assert.doesNotMatch(line, words, `${b.name}, ${moment}`)
        }
      }
    }
  }
  for (const line of [...LOST, ...AWAY, ...SOLVED, ...WON, ...DREW]) assert.doesNotMatch(line, CLOSE_WORDS)
  for (const line of SOLVED) assert.doesNotMatch(line, /you saw|yourself|sharp/i)
  assert.ok(SOLVED_ALONE.length > 0)
  for (const c of CLAIMS) for (const line of c.lines) assert.ok(line.length <= 34, line)
  // Each rival has something to say of a close game.
  for (const b of BOTS) assert.ok(CLAIMS.filter((c) => c.bot === b.id && c.when === "close").flatMap((c) => c.lines).length >= 2, b.name)
})

const big = kindOf("classic")?.rules as Rules
const ended = (text: string, winner: 1 | -1 = -1, rules = big) => {
  const m = new Match(rules, 1, readBoard(text.padEnd(32, "."), 32) as never)
  m.over = { winner, why: "stuck" }
  return factsOf(m)
}
test("close is one frog between them, and as good as: not five to none, not two crowns to none", () => {
  assert.equal(ended("rrrrr").close, false)
  assert.equal(ended("RR").close, false, "one more hop would not have had them")
  assert.equal(ended("rr").close, false)
  assert.deepEqual([ended("r").close, ended("r").last], [true, true])
  assert.deepEqual([ended("rrr........................mm").close, ended("rrr........................mm").last], [true, false])
  assert.equal(ended("Rrr........................mm").close, true)
  assert.equal(ended("RRr........................mm").close, false)
  assert.equal(ended("rrrr.......................mm").close, false)
  for (const id of ["topsy", "dash"]) assert.equal(ended("r", -1, kindOf(id)?.rules as Rules).close, false, "where frogs left are not what counts")
})

test("in thousands of games on every pond, whatever is said is so when it is said", () => {
  let games = 0
  let heard = 0
  const by = new Map<string, (typeof CLAIMS)[number]>()
  for (const c of CLAIMS) for (const line of c.lines) by.set(`${c.bot} ${line}`, c)
  const used = new Set<string>()
  const talk = new Talk(new Rng(8))
  for (const kind of KINDS) {
    for (let g = 0; g < 240; g++) {
      const rng = new Rng(hashSeed(`said ${kind.id} ${g}`))
      const bot = BOTS[g % 8] as Bot
      const me = childPlayer(g % 3 === 0 ? "careless" : "eager")
      // The sharp ones stand in with a lighter hand, or this takes an hour; they speak for themselves.
      const rival = botPlayer(BOTS[g % 4] as Bot)
      const m = new Match(kind.rules, g % 2 === 0 ? 1 : -1)
      const listen = (moment: Moment, line: string) => {
        heard += 1
        const c = by.get(`${bot.id} ${line}`)
        if (!c || !CLAIMS.some((x) => x.bot === bot.id && x.moment === moment && x.lines.includes(line))) return
        used.add(line)
        const last = m.log[m.log.length - 1]
        const mine = m.frogs(1)
        const theirs = m.frogs(-1)
        if (c.when === "three") assert.ok((last?.caps.length ?? 0) >= 3, line)
        else if (c.when === "begins") assert.ok(m.turn === 1 && m.log.length === 0, line)
        else if (c.when === "firstCrown") assert.equal(m.crownsMade, 1, line)
        else if (c.when === "cleared") assert.ok(Math.min(mine, theirs) === 0 && kind.rules.goal === "last", line)
        else {
          assert.ok(kind.rules.goal === "last" && Math.abs(mine - theirs) <= 1, `${line}: ${mine} to ${theirs}`)
          assert.ok(m.crowns(-1) - m.crowns(1) <= 2, `${line}: ${m.crowns(-1)} crowns to ${m.crowns(1)}`)
          if (c.when === "last") assert.equal(theirs, 1, line)
        }
      }
      listen("hello", talk.hello(bot.id, g, factsOf(m)))
      while (!m.over) {
        const side = m.turn
        const move = (side === 1 ? me : rival)(m, side, rng)
        const crowned = crowns(m.rules, m.board, move)
        m.play(move)
        if (m.over) break
        const hopped = move.caps.length
        const moment: Moment | null = side === 1 ? (crowned && hopped < 3 ? "crownYou" : hopped > 1 ? "wow" : hopped === 1 ? "nice" : null) : hopped > 0 ? "mine" : crowned ? "crownMe" : null
        if (moment) listen(moment, talk.say(bot.id, moment, factsOf(m)))
      }
      const w = m.over?.winner
      const moment = w === 1 ? "lost" : w === -1 ? "won" : "draw"
      listen(moment, talk.say(bot.id, moment, factsOf(m)))
      // Why it ended: a side said to have no frogs has none, one said to be stuck still has some.
      if (m.over && (m.over.why === "cleared" || m.over.why === "stuck")) {
        const none = Math.min(m.frogs(1), m.frogs(-1)) === 0
        const reason = reasonOf(m.over, kind.rules.goal)
        assert.equal(none, reason === "cleared" || reason === "topsy", reason)
        for (const line of reasonsFor(m.over, kind.rules.goal)) {
          if (/gave them all|got rid of|every one|no frogs left|not a frog|not one toad|has no toads|the last/i.test(line)) assert.ok(none, line)
          if (/stuck|blocked|cannot move|can move|could move|ran out of (moves|places)/i.test(line)) assert.ok(!none, line)
        }
      }
      games += 1
    }
  }
  assert.ok(games > 2000 && heard > 20_000, `${games} games, ${heard} lines`)
  assert.ok(used.size >= by.size * 0.7, `${used.size} of ${by.size} claims came up`)
})

test("on a turned pond the rival counts what is still to lose", () => {
  assert.equal(turnedLine(11, "yours"), "11 left! Lose them all!")
  assert.equal(turnedLine(1, "yours"), "One left! Lose it and win!")
  assert.match(turnedLine(1, "mine"), /one left for me/)
})

test("a rival's hello is another for a dozen games, whoever closes the game between them", () => {
  for (const b of BOTS) {
    for (const from of [0, 13, 100]) {
      const heard = Array.from({ length: 12 }, (_, i) => new Talk(new Rng(i)).hello(b.id, from + i, NO_FACTS))
      assert.equal(new Set(heard).size, 12, b.name)
    }
  }
})
