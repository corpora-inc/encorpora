// The save: read defensively, kept at its best, merged across devices, small.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Game, KEEP_MOVES } from "./core/game.ts"
import { FINDS } from "./core/finds.ts"
import { Rng } from "./core/rng.ts"
import { DRAW, legalMoves } from "./core/rules.ts"
import { dayBefore, emptySave, findsFound, goldFound, mergeSaves, pressFinds, readSave, recordDay, today, totalPlayed, totalWins } from "./save.ts"

test("anything unreadable reads as a fresh save, never a throw", () => {
  for (const junk of [null, undefined, 3, "x", [], [1], { wins: 5 }, { book: "no" }, { resume: { v: "warp" } }, { resume: 9 }, { days: [] }]) assert.deepEqual(readSave(junk), emptySave())
})

test("a save round-trips through JSON, a game in progress and today's both", () => {
  const save = emptySave()
  save.cards = 310
  save.wins.classic = 4
  save.best.classic = 121
  save.book[7] = 2
  save.back = "acorn"
  save.game = "cobweb"
  save.mood = "wild"
  recordDay(save, "2027-02-01")
  const g = new Game({ variant: "three", mood: "kind", seed: 5 })
  g.play(DRAW)
  save.resume = g.toData()
  save.today = new Game({ variant: "classic", mood: "kind", seed: 6, day: "2027-02-02" }).toData()
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(save))), save)
})

test("bad fields are clamped or dropped", () => {
  const save = readSave({
    cards: -4,
    wins: { classic: 3.7, warp: 9, three: "x" },
    book: [1, 9, "x", -2],
    own: ["back-acorn", "<script>", 4, "back-acorn"],
    back: "../../etc",
    game: "chess",
    mood: "cruel",
    days: { date: "soon", streak: 3, total: 1e12, list: ["2027-01-02", "nope", "2027-01-01", "2027-01-02"] },
  })
  assert.equal(save.cards, 0)
  assert.equal(save.wins.classic, 3)
  assert.equal(save.wins.three, 0)
  assert.deepEqual(save.book.slice(0, 4), [1, 2, 0, 0])
  assert.equal(save.book.length, FINDS.length)
  assert.deepEqual(save.own, ["back-acorn"])
  assert.equal(save.back, "fern")
  assert.equal(save.game, "classic")
  assert.equal(save.mood, "gentle")
  assert.deepEqual(save.days, { date: "", streak: 3, total: 99_999, list: ["2027-01-01", "2027-01-02"] })
})

test("two devices' saves merge to the better of each, and keep this one's choices", () => {
  const a = emptySave()
  const b = emptySave()
  a.cards = 100
  b.cards = 240
  a.wins.classic = 3
  b.wins.three = 2
  a.best.classic = 140
  b.best.classic = 120
  b.best.three = 99
  a.book[0] = 1
  b.book[0] = 2
  b.book[5] = 1
  a.own.push("back-moth")
  b.own.push("hat-crown")
  recordDay(a, "2027-01-04")
  recordDay(b, "2027-01-05")
  a.table = "pond"
  b.table = "snow"
  b.resume = new Game({ variant: "classic", mood: "kind", seed: 3 }).toData()
  const m = mergeSaves(a, b)
  assert.equal(m.cards, 240)
  assert.equal(totalWins(m), 5)
  assert.equal(m.best.classic, 120)
  assert.equal(m.best.three, 99)
  assert.equal(m.book[0], 2)
  assert.equal(findsFound(m), 2)
  assert.equal(goldFound(m), 1)
  assert.deepEqual(m.own.sort(), ["back-moth", "hat-crown"])
  assert.deepEqual(m.days.list, ["2027-01-04", "2027-01-05"])
  assert.equal(m.days.date, "2027-01-05")
  assert.equal(m.table, "pond")
  assert.equal(mergeSaves(a, b, new Set()).table, "snow", "a choice nobody made here is theirs")
  assert.ok(m.resume)
  assert.equal(totalPlayed(m), 0)
})

test("today's deal: a streak grows day after day, a missed day starts it again, and once a day counts", () => {
  assert.equal(dayBefore("2027-03-01"), "2027-02-28")
  assert.equal(dayBefore("2028-01-01"), "2027-12-31")
  assert.match(today(), /^\d{4}-\d{2}-\d{2}$/)
  const save = emptySave()
  assert.equal(recordDay(save, "2027-02-27"), true)
  recordDay(save, "2027-02-28")
  recordDay(save, "2027-03-01")
  assert.equal(recordDay(save, "2027-03-01"), false)
  assert.deepEqual([save.days.streak, save.days.total], [3, 3])
  recordDay(save, "2027-03-05")
  assert.deepEqual([save.days.streak, save.days.total], [1, 4])
})

test("a win presses a new find while there are any, then gold; a wild win presses gold as well", () => {
  const save = emptySave()
  const rng = new Rng(2)
  const chance = () => rng.next()
  for (let i = 0; i < FINDS.length; i++) assert.deepEqual(pressFinds(save, "kind", chance).map((p) => p.gold), [false])
  assert.equal(findsFound(save), FINDS.length)
  assert.deepEqual(pressFinds(save, "gentle", chance).map((p) => p.gold), [true])
  assert.equal(goldFound(save), 1)
  for (let i = 1; i < FINDS.length; i++) pressFinds(save, "gentle", chance)
  assert.equal(goldFound(save), FINDS.length)
  assert.deepEqual(pressFinds(save, "wild", chance), [], "a full gold book asks for nothing")
  const wild = emptySave()
  assert.deepEqual(pressFinds(wild, "wild", chance).map((p) => p.gold), [false], "there is nothing plain to turn yet")
  assert.deepEqual(pressFinds(wild, "wild", chance).map((p) => p.gold), [false, true])
})

test("the fullest save, with three very long games in it, stays under the host's 32 KB", () => {
  const save = emptySave()
  save.book = save.book.map(() => 2)
  for (let i = 0; i < 70; i++) recordDay(save, new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10))
  const long = (day?: string) => {
    const g = new Game({ variant: "windfall", mood: "wild", seed: 1_900_000_000, ...(day ? { day } : {}) })
    const rng = new Rng(4)
    while (g.can(legalMoves(g.state)[0] as number) && g.moves.length < KEEP_MOVES) {
      const moves = legalMoves(g.state)
      if (moves.length === 0) break
      g.play(rng.pick(moves))
      if (g.won) break
    }
    return g.toData()
  }
  save.resume = long()
  save.today = long("2027-03-11")
  save.aside = long()
  assert.ok(JSON.stringify(save).length < 32_000, `${JSON.stringify(save).length} bytes`)
})

test("a save of the first kind loads whole: its deals dealt, its deal in progress, its basket", () => {
  const g = new Game({ variant: "classic", mood: "kind", seed: 6 })
  g.play(DRAW)
  const old = { v: 1, cards: 640, wins: { classic: 9, three: 2 }, played: { classic: 20 }, best: { classic: 101 }, dealt: { gentle: { classic: 14 }, kind: { classic: 3, cobweb: 400 } }, book: [1, 2, 0, 1], days: { date: "2026-12-20", streak: 2, total: 5, list: ["2026-12-20"] }, own: ["back-moth"], gifts: ["hat:scarf"], chests: 1, seen: 1, back: "moth", table: "pond", flourish: "leaves", hat: "scarf", game: "three", mood: "kind", resume: g.toData(), today: null, aside: { ...g.toData(), c: 4 } }
  const save = readSave(JSON.parse(JSON.stringify(old)))
  assert.equal(save.v, 2)
  assert.deepEqual([save.cards, save.wins.classic, save.back, save.hat, save.mood, save.game, save.since], [640, 9, "moth", "scarf", "kind", "three", 1])
  assert.equal(save.climb.gentle.classic.dealt.length, 28)
  assert.equal(save.climb.gentle.classic.at, 14)
  assert.equal(save.climb.kind.classic.dealt.length, 6)
  assert.equal(save.climb.kind.cobweb.dealt.length, 160)
  assert.equal(save.resume?.p, ".")
  assert.equal(Game.from(save.aside)?.left, true)
  assert.equal(Game.from(save.aside)?.counted, 4)
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(save))), save, "and reads back the same")
})

test("one deal kept on two devices: the one that has gone further goes on", () => {
  const g = new Game({ variant: "classic", mood: "kind", seed: 3 })
  g.id = 9
  g.play(DRAW)
  const mine = emptySave()
  mine.resume = g.toData()
  g.play(DRAW)
  const theirs = emptySave()
  theirs.resume = g.toData()
  assert.equal(mergeSaves(mine, theirs).resume?.p, "..")
  assert.equal(mergeSaves(theirs, mine).resume?.p, "..")
})

test("a move taken back stays taken back, though the other device kept more of them", () => {
  const g = new Game({ variant: "classic", mood: "kind", seed: 3 })
  g.id = 9
  for (let i = 0; i < 5; i++) g.play(DRAW)
  const theirs = emptySave()
  theirs.resume = g.toData()
  g.back(2)
  const mine = emptySave()
  mine.resume = g.toData()
  assert.equal(mergeSaves(mine, theirs).resume?.p, "..")
  assert.equal(mergeSaves(theirs, mine).resume?.p, "..")
})

test("a deal just set aside, one in hand and one on the other device: all three are kept", () => {
  const some = (seed: number, id: number) => {
    const g = new Game({ variant: "classic", mood: "kind", seed })
    g.id = id
    g.play(DRAW)
    return g.toData()
  }
  const mine = emptySave()
  mine.aside = { ...some(11, 1), c: 0 }
  mine.resume = some(12, 2)
  mine.ended = [1]
  const theirs = emptySave()
  theirs.resume = some(15, 3)
  const m = mergeSaves(mine, theirs)
  assert.deepEqual([m.aside?.s, m.resume?.s, m.waiting.map((g) => g.s)], [11, 12, [15]])
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(m))), m, "and reads back the same")
  assert.deepEqual(mergeSaves(m, theirs).waiting.map((g) => g.s), [15], "once, however often it is merged")
})
