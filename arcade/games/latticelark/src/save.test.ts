import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"

import { ITEMS, itemKey, longWord, GIFT_ORDER, has, nextGift, SKUS } from "./catalog.ts"
import { KINDS, type Kind, kindKey } from "./core/bank.ts"
import { DAY_PLANT, PLANTS, stageOf } from "./core/plants.ts"
import { deal } from "./core/scramble.ts"
import { Play } from "./core/play.ts"
import { called, eased, emptySave, leadOn, kindFor, LEAN_MAX, leaned, plantedFor, mergeSaves, type Open, readSave, recordWin, type SaveData, seedsFor, stepUp, today, totalWins, winsOf } from "./save.ts"

const small: Kind = { size: 4, pattern: "plain", tier: 1 }
const large: Kind = { size: 9, pattern: "plain", tier: 3 }
const openOf = (kind: Kind, turn: number, at: number, date = ""): Open => {
  const p = deal(kind, turn, 7)
  return { kind, turn, salt: 7, date, at, game: new Play(p.shape, p.givens, p.solution).toData() }
}
const copy = (s: SaveData): SaveData => JSON.parse(JSON.stringify(s)) as SaveData

test("a save read back is the same save", () => {
  const s = emptySave(99)
  recordWin(s, small, true, "")
  recordWin(s, large, false, "2027-03-09")
  s.turn[4] = 3
  s.open["4"] = openOf(small, 3, 5)
  s.open["d9"] = openOf(large, 0, 6, "2027-03-09")
  s.prefs.tier[9] = 3
  s.prefs.pattern[9] = "cross"
  assert.deepEqual(readSave(copy(s)), s)
})

test("anything unreadable is dropped, never thrown on", () => {
  for (const bad of [null, 1, "x", [], { v: 9, wins: 4, daily: [], prefs: 3, open: "a" }, { wins: { "4-plain-1": -3, nothing: 9 }, open: { 4: { kind: small }, 9: { kind: small, game: { v: "0" } } } }]) {
    const s = readSave(bad)
    assert.deepEqual(s.wins, {})
    assert.deepEqual(s.open, {})
    assert.equal(s.bird, "lark")
  }
})

test("a save with six puzzles open on the largest boards is far under the host's 32 KB", () => {
  const s = emptySave(1)
  for (const slot of ["4", "6", "9", "d4", "d6", "d9"] as const) {
    const p = deal({ size: 9, pattern: "patch", tier: 4 }, 1, 2)
    const play = new Play(p.shape, p.givens, p.solution)
    play.fillNotes()
    s.open[slot] = { kind: large, turn: 1, salt: 0xffffffff, date: "2027-01-01", at: 1e12, game: play.toData() }
  }
  for (const p of PLANTS) s.wins[p.key] = 99999
  s.gifts = ITEMS.map(itemKey)
  s.own = [...SKUS]
  assert.ok(JSON.stringify(s).length < 8000, `${JSON.stringify(s).length}`)
})

test("two devices: the better of each, my choices, and the later board", () => {
  const a = emptySave(1)
  const b = emptySave(2)
  recordWin(a, small, true, "")
  recordWin(b, small, true, "")
  recordWin(b, small, true, "")
  recordWin(b, large, true, "2027-01-05")
  recordWin(a, small, true, "2027-01-05")
  a.bird = "wren"
  a.open["9"] = openOf(large, 0, 10)
  b.open["9"] = openOf(large, 0, 20)
  const m = mergeSaves(a, b)
  assert.equal(m.wins["4-plain-1"], 2)
  assert.equal(m.wins["9-plain-3"], 1)
  assert.equal(m.bird, "wren")
  assert.equal(m.open["9"]?.at, 20)
  assert.equal(m.daily.done, 0b101, "each device's puzzles of the day count")
})

test("a puzzle won on one device does not come back from the other", () => {
  const a = emptySave(1)
  const b = emptySave(1)
  b.open["9"] = openOf(large, 0, 50)
  a.turn[9] = 1
  assert.equal(mergeSaves(a, b).open["9"], undefined)
  b.open["d9"] = openOf(large, 0, 50, "2027-01-05")
  recordWin(a, large, true, "2027-01-05")
  assert.equal(mergeSaves(a, b).open["d9"], undefined)
})

test("today counts a day once, and its month keeps which days", () => {
  const s = emptySave()
  assert.equal(recordWin(s, small, true, "2027-02-03").firstToday, true)
  assert.equal(recordWin(s, large, true, "2027-02-03").firstToday, false)
  assert.equal(recordWin(s, small, true, "2027-02-28").firstToday, true)
  assert.equal(s.daily.days, 2)
  assert.equal(s.daily.months["2027-02"], (1 << 2) | (1 << 27))
  assert.equal(winsOf(s, DAY_PLANT), 2)
  assert.equal(totalWins(s), 3, "the day-lily is not a puzzle of its own")
  for (const d of ["2027-03-01", "2027-04-01", "2027-05-01"]) recordWin(s, small, true, d)
  assert.deepEqual(Object.keys(s.daily.months), ["2027-03", "2027-04", "2027-05"])
  assert.match(today(new Date(2027, 0, 9)), /^2027-01-09$/)
})

test("a harder and a larger puzzle brings more seeds, and help costs one, never all", () => {
  for (const kind of KINDS) {
    assert.ok(seedsFor(kind, false, false) >= 1)
    assert.equal(seedsFor(kind, true, false) - seedsFor(kind, false, false), 1)
  }
  assert.ok(seedsFor(large, true, false) > seedsFor({ ...large, size: 6 }, true, false))
})

test("three wins open the way to something a little further on, once", () => {
  const s = emptySave()
  assert.equal(stepUp(s, small), null)
  for (let i = 0; i < 3; i++) recordWin(s, small, true, "")
  assert.deepEqual(stepUp(s, small), { size: 6, pattern: "plain", tier: 1 })
  recordWin(s, { size: 6, pattern: "plain", tier: 1 }, true, "")
  assert.equal(stepUp(s, small), null)
  s.prefs.pattern[6] = "cross"
  assert.equal(kindFor(s, 6, () => false).pattern, "plain", "a pattern not open yet is never dealt")
  assert.deepEqual(kindFor(s, 6, () => true), { size: 6, pattern: "cross", tier: 2 }, "and the strength is one it has")
})

test("today's own seeds come once, however often it is played again", () => {
  const s = emptySave()
  const first = recordWin(s, small, true, "2027-02-03").seeds
  const second = recordWin(s, small, true, "2027-02-03").seeds
  assert.equal(first - second, 2)
  assert.equal(second, seedsFor(small, true, false))
  assert.equal(recordWin(s, large, true, "2027-02-03").seeds, seedsFor(large, true, true), "another of today's still brings its own")
})

test("a visitor calls once on each of the first ten days of play, and seeds bring them all in the end", () => {
  const none = new Set<string>()
  const here = (s: SaveData) => ITEMS.filter((i) => i.shelf === "visitor" && has(s, i, none)).length
  const s = emptySave()
  assert.equal(here(s), 0)
  for (const [i, date] of ["2027-01-01", "2027-01-02", "2027-02-20"].entries()) {
    called(s, date)
    called(s, date)
    assert.equal(here(s), i + 1, "a gap of weeks costs nothing, and a day counts once")
  }
  assert.deepEqual(readSave(copy(s)), s)
  assert.equal(here(mergeSaves(emptySave(), s)), 3)
  s.seeds = 5000
  assert.equal(here(s), 30)
  assert.ok(ITEMS.every((i) => i.shelf !== "visitor" || i.sku === null), "no visitor is for sale")
})

test("leaning on the bird brings gentler starts, and a win alone takes them away again", () => {
  const s = emptySave()
  assert.equal(plantedFor(s, 50), 0)
  leaned(s, 5, 24)
  assert.equal(plantedFor(s, 50), 0, "one hard puzzle changes nothing")
  leaned(s, 5, 24)
  assert.ok(plantedFor(s, 50) > 0)
  for (let i = 0; i < 9; i++) leaned(s, 9, 24)
  assert.equal(s.lean, LEAN_MAX)
  assert.ok(plantedFor(s, 9) <= 4 && plantedFor(s, 9) >= 3, "never the whole of a small board")
  leaned(s, 1, 24)
  assert.equal(s.lean, LEAN_MAX, "a little help is no matter either way")
  for (let i = 0; i < 9; i++) leaned(s, 0, 24)
  assert.equal(s.lean, 0)
})

test("a save from the first version loads whole, and nothing in it is lost", () => {
  const old = { v: 1, salt: 991, turn: { 4: 5 }, wins: { "4-plain-1": 31, day: 11 }, solo: 40, seeds: 245, daily: { date: "", done: 0, days: 11, months: { "2026-12": 5 } }, own: ["bird-owl"], gifts: ["bird:finch"], eggs: 2, seen: 1, bird: "finch", garden: "orchard", pics: "fruit", prefs: { size: 6, tier: { 6: 2 }, pattern: {}, pics: true, tell: false, auto: false }, open: { 4: openOf(small, 5, 9) }, aside: [], gone: ["9-7-1"] }
  const s = readSave(old)
  assert.deepEqual(JSON.parse(JSON.stringify(s)), { ...old, unnamed: [], toEgg: 0, met: { date: "", n: 0 }, guests: [], clover: {}, shared: "", ease: { size: 4, n: 0 }, lean: 0 })
})

test("every name on a shelf has words short enough for a card on the smallest phone", () => {
  assert.deepEqual(ITEMS.filter((i) => i.shelf !== "visitor" && longWord(i.name)).map((i) => i.name), ["Nightingale"])
  for (const i of ITEMS) for (const word of i.name.split(" ")) assert.ok(word.length <= 11, i.name)
  const css = readFileSync(new URL("./style.css", import.meta.url), "utf8")
  assert.match(css, /\.goods \.option-name \{\s*white-space: normal/, "a name of two words may take two lines")
})

test("four buttons on the win card fit the narrowest card", () => {
  const css = readFileSync(new URL("./style.css", import.meta.url), "utf8")
  const app = readFileSync(new URL("./game/app.ts", import.meta.url), "utf8")
  assert.match(app, /card-actions\$\{other \? " four" : ""\}/)
  const rule = (name: string) => css.slice(css.indexOf(`${name} {`), css.indexOf("}", css.indexOf(`${name} {`)))
  const px = (text: string, what: RegExp) => Number(what.exec(text)?.[1])
  const gap = px(rule(".card-actions.four"), /gap: ([\d.]+)px/)
  const up = rule(".card-actions.four .up")
  const next = rule(".card-actions.four .next")
  // Bold letters of a wide font are about 0.68 of their size across. "Sprout" is the longest strength.
  const upWide = Math.max(50, 6 * 0.68 * px(up, /font-size: ([\d.]+)px/) + 2 * px(up, /padding: 4px ([\d.]+)px/))
  const nextWide = 4 * 0.68 * px(next, /font-size: ([\d.]+)px/) + 2 * px(next, /padding: ([\d.]+)px/)
  assert.ok(50 + 50 + upWide + nextWide + 3 * gap <= 250, `${50 + 50 + upWide + nextWide + 3 * gap}`)
})

test("two easy wins in a row lead on to the next size; one that took help, slips or a planted start does not", () => {
  const all = () => true
  const easy = { helped: 0, wrongs: 0, seconds: 30, open: 9, planted: 0, firstTry: 1 }
  const s = emptySave()
  recordWin(s, small, true, "")
  eased(s, small, easy)
  assert.equal(leadOn(s, small, all), null)
  recordWin(s, small, true, "")
  eased(s, small, easy)
  assert.deepEqual(leadOn(s, small, all), { size: 6, pattern: "plain", tier: 1 })
  for (const not of [{ helped: 1 }, { wrongs: 1 }, { helped: 3 }, { wrongs: 4 }, { seconds: 90 }, { planted: 2 }, { firstTry: 0.5 }]) {
    const t = emptySave()
    for (let i = 0; i < 2; i++) {
      recordWin(t, small, true, "")
      eased(t, small, { ...easy, ...(i === 1 ? not : {}) })
    }
    assert.equal(leadOn(t, small, all), null, JSON.stringify(not))
  }
  // Slow and clean does it as well, in four; and having been led on, the count begins again.
  const slow = emptySave()
  const led: boolean[] = []
  for (let i = 0; i < 6; i++) {
    recordWin(slow, small, true, "")
    eased(slow, small, { ...easy, seconds: 200 })
    led.push(leadOn(slow, small, (p) => p === "plain")?.size === 6)
  }
  assert.deepEqual(led, [false, false, false, true, false, false])
  const big = { size: 9, pattern: "plain", tier: 2 } as const
  for (let i = 0; i < 2; i++) eased(s, big, { ...easy, open: 50, seconds: 300 })
  assert.deepEqual(leadOn(s, big, all), { ...big, tier: 3 }, "on the largest board, the next strength")
})

test("the manifest sells what the catalog has, no more and no less", () => {
  const manifest = JSON.parse(readFileSync(new URL("../game.json", import.meta.url), "utf8")) as { skus: Record<string, unknown> }
  assert.deepEqual(Object.keys(manifest.skus).sort(), [...SKUS].sort())
})

test("eggs give everything on their list in turn, then nothing", () => {
  const s = emptySave()
  const none = new Set<string>()
  const got: string[] = []
  for (let g = nextGift(s, none); g; g = nextGift(s, none)) {
    got.push(itemKey(g))
    s.gifts.push(itemKey(g))
    assert.ok(has(s, g, none))
  }
  assert.deepEqual(got, [...GIFT_ORDER])
})

test("a plant for every kind of puzzle, each with its own name, growing in four stages", () => {
  assert.equal(PLANTS.length, KINDS.length + 1)
  assert.equal(new Set(PLANTS.map((p) => p.name)).size, PLANTS.length)
  for (const k of KINDS) assert.ok(PLANTS.some((p) => p.key === kindKey(k)))
  assert.deepEqual([0, 1, 3, 4, 11, 12, 29, 30].map(stageOf), [0, 1, 1, 2, 2, 3, 3, 4])
})

test("a puzzle left half done waits, survives a reload, and once won does not come back", () => {
  const s = emptySave(7)
  s.turn[9] = 2
  s.aside = [{ ...openOf(large, 1, 30), late: true }, { ...openOf(small, 0, 20), late: true }]
  const back = readSave(copy(s))
  assert.deepEqual(back, s)
  assert.equal(mergeSaves(emptySave(1), back).aside.length, 2, "a reload keeps both")
  // Taken up again: its turn has passed, and it is still open after a reload.
  back.open["9"] = back.aside.shift() as Open
  assert.equal(mergeSaves(emptySave(1), readSave(copy(back))).open["9"]?.turn, 1)
  assert.equal(mergeSaves(back, s).aside.length, 1, "open here, waiting there: once, not twice")
  // Won on this device; the other still has it waiting.
  delete back.open["9"]
  back.gone = ["9-7-1"]
  assert.deepEqual(mergeSaves(back, s).aside.map((o) => o.kind.size), [4])
  // Many are all kept, from here and from there, and never too large for the host.
  const many = emptySave(7)
  many.aside = Array.from({ length: 30 }, (_, i) => ({ ...openOf(large, i, i), late: true }))
  const merged = mergeSaves(many, emptySave(1))
  assert.equal(merged.aside.length, 30)
  assert.equal(merged.aside[0]?.turn, 29)
  // With every note in, on every one of them, it is still well inside the host's 32 KB.
  const full = new Play(...(Object.values((({ shape, givens, solution }) => ({ shape, givens, solution }))(deal({ size: 9, pattern: "patch", tier: 4 }, 1, 2))) as ConstructorParameters<typeof Play>))
  full.fillNotes()
  merged.aside = merged.aside.map((o) => ({ ...o, game: full.toData() }))
  const held = readSave(copy(merged))
  assert.ok(held.aside.length >= 19, `sixteen, and today's three: ${held.aside.length}`)
  assert.ok(JSON.stringify(held).length < 30_000, `${JSON.stringify(held).length}`)
})
