// The save: read defensively, merged across devices, and what it opens.

import assert from "node:assert/strict"
import { test } from "node:test"

import { bitCount, BOOK_SIZE, bookCount, emptySave, goalSet, JAR_KEYS, jarOpen, type Kept, mergeSaves, readSave, recordDaily, daysMet, easeOf, keptJar, SAVE_VERSION, totalStars } from "./save.ts"
import { SAVE_MAX_BYTES } from "../../../kit/src/contract.ts"
import { fullSave, MAY_CHANGE } from "./full.ts"
import { Game } from "./sim/game.ts"
import { GOALS } from "./sim/goals.ts"
import { jarById, JARS } from "./sim/jars.ts"
import { Pilot } from "./sim/pilot.ts"
import { findItem, has } from "./wardrobe.ts"

test("an empty save round-trips through JSON unchanged", () => {
  const save = emptySave()
  save.stars = { pantry: 0b101 }
  save.best = { pantry: 4321 }
  save.met = 0b1111
  save.made[3] = 7
  save.dragons = { moon: 2 }
  save.daily = { day: "2027-01-02", best: 900, done: true }
  save.streak = { last: "2027-01-02", days: 3 }
  save.own = ["hat-crown"]
  save.gifts = ["trail:hearts"]
  save.hat = "crown"
  save.nest = { warmth: 50, hatched: 1 }
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(save))), save)
})

test("anything unreadable is dropped, never thrown on", () => {
  for (const junk of [null, 3, "x", [], { stars: "lots", best: { pantry: -5, nowhere: 9 }, met: 2 ** 40, made: [1, "a", null], hat: "<script>", daily: 4, own: [1, "ok-sku", "ok-sku"] }]) {
    const save = readSave(junk)
    assert.equal(typeof save.met, "number")
    assert.deepEqual(Object.keys(save.best), [])
    assert.ok(save.made.every((n) => Number.isInteger(n) && n >= 0))
    assert.equal(save.hat, "none")
    assert.equal(save.daily.day, "")
  }
  assert.deepEqual(readSave({ own: [1, "ok-sku", "ok-sku"] }).own, ["ok-sku"])
})

test("two devices' saves merge to the better of each", () => {
  const a = emptySave()
  const b = emptySave()
  a.stars = { pantry: 0b001 }
  b.stars = { pantry: 0b100, teacup: 0b010 }
  a.best = { pantry: 100 }
  b.best = { pantry: 300 }
  a.met = 0b0011
  b.met = 0b1100
  a.dragons = { pantry: 1 }
  b.dragons = { storm: 2 }
  a.hat = "party"
  b.hat = "crown"
  a.daily = { day: "2027-01-02", best: 50, done: false }
  b.daily = { day: "2027-01-02", best: 20, done: true }
  const m = mergeSaves(a, b)
  assert.deepEqual(m.stars, { pantry: 0b101, teacup: 0b010 })
  assert.deepEqual(m.best, { pantry: 300 })
  assert.equal(m.met, 0b1111)
  assert.deepEqual(m.dragons, { pantry: 1, storm: 2 })
  assert.equal(m.hat, "party", "this device's choices")
  assert.deepEqual(m.daily, { day: "2027-01-02", best: 50, done: true })
  a.nest = { warmth: 30, hatched: 0 }
  b.nest = { warmth: 12, hatched: 1 }
  assert.deepEqual(mergeSaves(a, b).nest, { warmth: 30, hatched: 1 }, "the nest only grows")
})

test("stars open the jars in turn; the first is always open", () => {
  const save = emptySave()
  const first = JARS[0]
  assert.ok(first && jarOpen(save, first.id))
  assert.equal(first.opensAt, 0)
  for (let i = 1; i < JARS.length; i++) assert.ok((JARS[i]?.opensAt ?? 0) > (JARS[i - 1]?.opensAt ?? 0))
  const last = JARS.at(-1)
  assert.ok(last && !jarOpen(save, last.id))
  save.stars = { pantry: 0b111_111_111_111, teacup: 0b111_111_111 }
  assert.equal(totalStars(save), 21)
  assert.ok(!jarOpen(save, last.id))
  save.stars["moon"] = 1
  assert.ok(jarOpen(save, last.id))
  // Every jar opens long before the hard sets: with the first two sets of the jars before it.
  for (let i = 1; i < JARS.length; i++) assert.ok((JARS[i]?.opensAt ?? 0) <= i * 6)
})

test("the Book: every kind met and every dragon hatched", () => {
  const save = emptySave()
  assert.equal(bookCount(save), 0)
  save.met = 2 ** 10 - 1
  save.dragons = { pantry: 1, teacup: 1, moon: 1, storm: 1, honey: 1, globe: 1 }
  assert.equal(bookCount(save), BOOK_SIZE)
  assert.equal(BOOK_SIZE, 16)
})

test("today's goal met is one more day; a missed day takes nothing away", () => {
  const save = emptySave()
  assert.deepEqual(recordDaily(save, "2027-01-01", 100, false), { firstToday: false })
  assert.equal(daysMet(save), 0)
  assert.deepEqual(recordDaily(save, "2027-01-01", 900, true), { firstToday: true })
  assert.deepEqual(recordDaily(save, "2027-01-01", 50, true), { firstToday: false })
  assert.equal(save.daily.best, 900)
  recordDaily(save, "2027-01-02", 10, true)
  assert.equal(daysMet(save), 2)
  recordDaily(save, "2027-02-20", 10, true)
  assert.equal(daysMet(save), 3, "weeks away, and the count goes on")
})

/** A save as version 1 wrote it, from a child some weeks in. */
const OLD = {
  v: 1,
  stars: { pantry: 7, teacup: 7, moon: 3, storm: 1 },
  best: { pantry: 5200, teacup: 3100, moon: 3600, storm: 2900 },
  met: 1023,
  made: [0, 900, 430, 210, 101, 50, 24, 11, 5, 2],
  dragons: { pantry: 2, teacup: 1 },
  merges: 1500,
  runs: 40,
  daily: { day: "2027-01-02", best: 900, done: true },
  streak: { last: "2027-01-02", days: 3 },
  own: ["hat-crown"],
  gifts: ["trail:hearts"],
  hat: "wizard",
  glass: "honey",
  trail: "hearts",
  chests: 3,
  jar: "teacup",
  seen: 3,
  nest: { warmth: 20, hatched: 0 },
}

test("a version 1 save loads with everything the child had, and the next set of goals out", () => {
  const save = readSave(OLD)
  const { v: _, ...had } = OLD
  // Its scores were made when luck paid more: kept, and not to be beaten.
  assert.deepEqual(save.oldBest, OLD.best)
  assert.deepEqual(save.best, {})
  const { v, ...now } = { ...save, best: save.oldBest, daily: { ...save.daily, best: OLD.daily.best } }
  assert.equal(v, SAVE_VERSION)
  for (const [key, value] of Object.entries(had)) assert.deepEqual((now as Record<string, unknown>)[key], value, key)
  assert.equal(totalStars(save), 9)
  for (const id of ["pantry", "teacup", "moon", "storm"] as const) assert.ok(jarOpen(save, id), `${id} is still open`)
  assert.equal(goalSet(save, "pantry"), 1, "its second set of goals")
  assert.equal(goalSet(save, "moon"), 0)
  assert.deepEqual([save.kept, save.turns, save.mate, save.grown, save.bonus, save.sinceGift, save.short], [{}, {}, "", {}, "", 0, 0])
  // And everything worn is still the child's to wear.
  const none = new Set<string>()
  for (const [shelf, id] of [["hat", "wizard"], ["glass", "honey"], ["trail", "hearts"]] as const) {
    const item = findItem(shelf, id)
    assert.ok(item && has(save, item, none), id)
  }
})

test("a save from the live game (version 2): its bests become old bests, once, and a new run has a new best to make", () => {
  const live = { ...OLD, v: 2, trail: "stars", turns: { pantry: 6 }, last: { pantry: 40 }, kept: { pantry: { ...jarInPlay(), turn: 6, best: 5200 } } }
  const save = readSave(JSON.parse(JSON.stringify(live)))
  assert.deepEqual(save.oldBest, OLD.best)
  assert.deepEqual([save.best, save.daily.best, save.kept.pantry?.best], [{}, 0, 0], "nothing under the old counting is in the way")
  assert.deepEqual([save.stars, save.runs, save.merges, save.daily.done], [OLD.stars, OLD.runs, OLD.merges, true], "and nothing else is lost")
  // Written, read again and played on: the old number stays as it was.
  save.best = { pantry: 4100 }
  const again = readSave(JSON.parse(JSON.stringify(save)))
  assert.deepEqual(again, save)
  // The same child on a second device that still holds the live save.
  const both = mergeSaves(again, readSave(JSON.parse(JSON.stringify(live))))
  assert.deepEqual([both.best, both.oldBest], [{ pantry: 4100 }, OLD.best])
})

/** A jar in the middle of a run. */
function jarInPlay(seconds = 20): Kept {
  const game = new Game({ jar: jarById("pantry"), seed: 5 })
  const pilot = new Pilot("middling", 5)
  for (let i = 0; i < 60 * seconds; i++) {
    pilot.play(game, 1 / 60)
    game.update(1 / 60)
    game.events.length = 0
  }
  return { turn: 0, day: "", stars: 1, best: 40, set: 0, mate: "", game: game.keep() }
}

test("a jar in the middle of a run is saved and read back whole", () => {
  const save = emptySave()
  save.kept.pantry = jarInPlay()
  const back = readSave(JSON.parse(JSON.stringify(save)))
  assert.deepEqual(back, save)
  assert.ok(keptJar(back, "pantry", "2027-01-01"))
  assert.equal(keptJar(back, "teacup", "2027-01-01"), null)
})

test("half a jar is no jar: anything broken in one is dropped, and the rest of the save stays", () => {
  const good = JSON.parse(JSON.stringify(jarInPlay()))
  for (const spoil of [
    (k: typeof good) => (k.game.bodies[0] = [99, 1, 1, 0]),
    (k: typeof good) => (k.game.bodies[0] = "x"),
    (k: typeof good) => (k.game.bodies = null),
    (k: typeof good) => (k.game.stats = 7),
    (k: typeof good) => (k.game = undefined),
    (k: typeof good) => (k.game.bodies = Array.from({ length: 500 }, () => [0, 1, 1, 0])),
    (k: typeof good) => (k.turn = 4),
  ]) {
    const kept = JSON.parse(JSON.stringify(good))
    spoil(kept)
    const save = readSave({ ...OLD, kept: { pantry: kept } })
    assert.deepEqual(save.kept, {})
    assert.equal(save.runs, 40)
  }
})

test("two devices: the jar played further is kept, and a jar finished since never comes back", () => {
  const a = emptySave()
  const b = emptySave()
  a.kept.pantry = jarInPlay(10)
  b.kept.pantry = jarInPlay(25)
  assert.equal(mergeSaves(a, b).kept.pantry?.game.tick, b.kept.pantry.game.tick)
  assert.equal(mergeSaves(b, a).kept.pantry?.game.tick, b.kept.pantry.game.tick)
  b.turns = { pantry: 1 }
  delete b.kept.pantry
  assert.deepEqual(mergeSaves(a, b).kept, {})
  assert.deepEqual(mergeSaves(b, a).kept, {})
})

test("today's jar is kept only for today", () => {
  const save = emptySave()
  save.kept.daily = { ...jarInPlay(5), day: "2027-01-02" }
  assert.ok(keptJar(save, "daily", "2027-01-02"))
  assert.equal(keptJar(save, "daily", "2027-01-03"), null)
})

test("every jar kept at once still fits the host's limit for a save", () => {
  const save = readSave(OLD)
  for (const key of JAR_KEYS) save.kept[key] = { ...jarInPlay(150), day: key === "daily" ? "2027-01-02" : "" }
  assert.ok(JSON.stringify(save).length < SAVE_MAX_BYTES * 0.8, `${JSON.stringify(save).length} bytes`)
})

test("a few short runs in a row, and only then, make the parasol kinder", () => {
  const save = emptySave()
  assert.equal(easeOf(save), 0)
  save.short = 1
  assert.equal(easeOf(save), 0)
  save.short = 3
  assert.ok(easeOf(save) > 0.5)
  save.short = 9
  assert.equal(easeOf(save), 1)
})

test("the full save has every field away from a new child's, and reads back as it was", () => {
  const full = fullSave() as Record<string, unknown>
  const empty = emptySave() as Record<string, unknown>
  for (const field of Object.keys(empty)) if (field !== "v") assert.notDeepEqual(full[field], empty[field], field)
  for (const field of MAY_CHANGE) assert.ok(field in full, field)
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(full))), full)
})

test("the Storm Bottle's goals moved, and every star won there moved with its goal; none is lost", () => {
  const old = (bits: number) => readSave({ v: 2, stars: { storm: bits } }).stars["storm"] ?? 0
  const at = (kind: string, more: object) => GOALS.storm.findIndex((g) => JSON.stringify(g) === JSON.stringify({ kind, ...more }))
  assert.equal(old(0b001), 1 << at("streak", { n: 6 }))
  assert.ok((old(0b010) >> at("make", { tier: 9 })) & 1, "the egg")
  assert.ok((old(0b100) >> at("make", { tier: 10 })) & 1, "the dragon")
  assert.ok((old(0b010) >> at("make", { tier: 8 })) & 1, "and the Wyrmling it was made of")
  for (let bits = 0; bits < 4096; bits++) assert.ok(bitCount(old(bits)) >= bitCount(bits), `${bits}`)
  const now = readSave({ v: 3, stars: { storm: 0b110 } })
  assert.equal(now.stars["storm"], 0b110, "moved once only")
})
