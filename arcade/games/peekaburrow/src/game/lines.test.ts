import assert from "node:assert/strict"
import { test } from "node:test"

import { Game } from "../core/game.ts"
import { dealt, HILLS, MOON_HILLS } from "../core/hills.ts"
import { Mind } from "../core/mind.ts"
import { CHILDREN } from "../core/players.ts"
import { AGAIN, ALL_LINES, afterMiss, Lines } from "./lines.ts"

test("lines are many, short enough for a small phone, and do not come back soon", () => {
  assert.ok(new Set(ALL_LINES).size > 180, String(new Set(ALL_LINES).size))
  for (const l of ALL_LINES) assert.ok(l.length <= 32, l)
  const lines = new Lines()
  let last: string[] = []
  for (let i = 0; i < 300; i++) {
    const l = lines.nod("match")
    assert.ok(!last.includes(l), l)
    last = [...last, l].slice(-8)
  }
})

test("asked for the longest, a card says it every time; else never the same twice running", () => {
  const lines = new Lines()
  const some = Array.from({ length: 40 }, () => lines.title())
  lines.longest = true
  const most = lines.title()
  assert.equal(lines.title(), most)
  assert.ok(some.every((t) => t.length <= most.length))
  assert.ok(lines.gold().length > 20 && lines.onCard("moonwit", "lost").length > 20)
  lines.longest = false
  for (let i = 0, last = ""; i < 60; i++) {
    const next = lines.title()
    assert.notEqual(next, last)
    last = next
  }
})

test("what is said often comes in a dozen forms or more", () => {
  const lines = new Lines()
  const many = (say: () => string, least: number) => {
    const said = new Set(Array.from({ length: 400 }, say))
    assert.ok(said.size >= least, [...said].join(", "))
  }
  many(() => lines.title(), 12)
  many(() => lines.gold(), 12)
  many(() => lines.match("won"), 12)
  many(() => lines.match("lost"), 12)
  many(() => lines.nod("met"), 12)
  many(() => lines.nod("same"), 12)
  many(() => lines.nod("match"), 12)
  // Twenty matches in a row, and no title a second time until seven others have been.
  const last: string[] = []
  for (let i = 0; i < 20; i++) {
    const t = lines.match("lost")
    assert.ok(!last.slice(-7).includes(t), t)
    last.push(t)
  }
})

test("what Nod says of doors met before is so, and a new door is the way on whenever he says one", () => {
  const lines = new Lines()
  const times = { met: 0, same: 0, slip: 0, near: 0 }
  for (const child of ["young", "middle", "keen"] as const) {
    for (const hill of [...HILLS, ...MOON_HILLS]) {
      for (let seed = 1; seed <= 6; seed++) {
        const game = new Game(dealt(hill.setup, seed * 91 + 7))
        const mind = new Mind(CHILDREN[child], seed)
        // Kept here, apart from the game's own count: doors opened, and those opened together in a miss since any of them walked.
        const met = new Set<number>()
        let parted: string[] = []
        let news = 0
        while (!game.over) {
          const t = game.openDoor(game.held.find((c) => game.canOpen(c)) ?? mind.pick(game))
          assert.ok(t)
          if (t.cards.length === 1) news = 0
          if (!met.has(t.card)) news += 1
          met.add(t.card)
          mind.saw(t.card)
          if (t.kind === "miss") {
            const key = [...t.cards].sort((a, b) => a - b).join()
            const say = afterMiss(t)
            times[say] += 1
            if (say === "met" || say === "same") {
              const line = lines.nod(say)
              assert.ok(AGAIN[say].includes(line))
              const what = `${hill.name}, ${child}, ${seed}: "${line}"`
              assert.equal(news, 0, `${what}, and one of them is new`)
              assert.equal(parted.includes(key), say === "same", `${what}: whether these were opened together before`)
              const mates = game.closed().filter((c) => game.mateOf[c] === game.mateOf[t.cards[0] as number] && !t.cards.includes(c))
              assert.ok(mates.length > 0 && mates.every((c) => !met.has(c)), `${what}, but the match was behind a door already met`)
            } else assert.equal(t.again, null)
            parted.push(key)
          }
          for (const s of t.stirs) {
            if (s.kind === "swap") {
              mind.stirred(s.cards)
              parted = parted.filter((k) => !k.split(",").some((c) => s.cards.includes(Number(c))))
            } else if (!s.stay) for (const c of s.cards) mind.saw(c)
          }
        }
      }
    }
  }
  assert.ok(times.met > 100 && times.same > 20, JSON.stringify(times))
  assert.ok(times.slip > times.met + times.same, `a gentle word is still what a slip mostly brings: ${JSON.stringify(times)}`)
})

test("golden lines say what the game knows: petals and Nod, and never that it was all remembered", () => {
  const lines = new Lines()
  for (let i = 0; i < 300; i++) assert.doesNotMatch(lines.gold(), /memory|mind|rememb|knew/i)
})
