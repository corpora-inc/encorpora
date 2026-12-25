import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { careerFaults } from "../../../../parts/career/index.ts"
import { saveFaults } from "../../../../parts/save/index.ts"
import { fakeArcade, type FakeOptions, twoVisits } from "../../../../parts/seam/fake.ts"
import { missingTokens } from "../../../../parts/shell/tokens.ts"
import { choicesFor, PIECES, piecesDue, snowFor } from "../core/fort.ts"
import { KIDS, Player, playOut } from "../core/kids.ts"
import { Scuffle } from "../core/sim.ts"
import { earned, Tally, TRICKS } from "../core/tricks.ts"
import { YARD_COUNT, YARDS } from "../core/yards.ts"
import { fullSave } from "../full.ts"
import { easeIn, front, playYard, SAVE, type SaveData, toBuild, yardOpen } from "../save.ts"
import { visits } from "../visits.ts"
import { WARDROBE } from "../wardrobe.ts"
import { PARCEL_EVERY, Seam } from "./seam.ts"
import { ALL_WORDS, BIG, CLASH, DODGE, ENDING, FULL, HEAP, HIT, LAUGH, COAX, QUIET, PARCEL, STRUCK } from "./words.ts"

async function ready(options: FakeOptions = {}) {
  const fake = fakeArcade({ skus: WARDROBE.skus, ...options })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  const play = (seed: number, yard = playYard(seam.save)) => {
    seam.beginRound()
    const tally = new Tally()
    const s = playOut(new Scuffle(seam.open(yard, seed)), new Player(KIDS.careful, seed), (x) => tally.see(x.log, x))
    return seam.finish(yard, s, tally)
  }
  return { ...fake, seam, play }
}

test("everything a child has is there on the next visit", async () => {
  // A new field in the save goes in `full.ts` too, away from its default: the test says so if it is forgotten.
  const full = fullSave()
  assert.deepEqual(saveFaults(SAVE, full), [])
  assert.deepEqual(await twoVisits(full, (arcade) => new Seam(arcade)), full)
})

test("a round is kept, reported and ended with its hits", async () => {
  const { seam, of, play } = await ready()
  const r = play(3)
  assert.equal(r.winner, 1)
  assert.deepEqual([seam.save.wins[0], seam.save.rounds[0], seam.save.hits], [1, 1, r.score])
  assert.deepEqual(of("report")[0]?.input, { name: "round-over", yard: 1, result: "won" })
  assert.deepEqual(of("round.end").map((c) => c.input), [r.score])
})

test("a parcel comes every few rounds, a right answer gives the next look at once, a wrong one none", async () => {
  const { seam, play, answers } = await ready()
  for (let i = 1; i <= PARCEL_EVERY; i++) play(i)
  assert.equal(seam.onOffer, true)
  const got = await seam.openParcel()
  assert.ok(got?.given && seam.save.gifts.includes(seam.key(got.given)))
  assert.equal(seam.onOffer, false)
  for (let i = 1; i <= PARCEL_EVERY; i++) play(i + 20)
  answers.ask.push({ outcome: "incorrect", secondsAdded: 0 })
  assert.equal((await seam.openParcel())?.given, null)
  // "There will be another": there is.
  for (let i = 1; i <= PARCEL_EVERY; i++) play(i + 40)
  assert.equal(seam.onOffer, true)
})

test("snow builds the fort: a child picks one of two, and one nobody picked goes up at the next round", async () => {
  const { seam, play } = await ready()
  play(1)
  assert.equal(toBuild(seam.save).length, 2)
  assert.equal(seam.build("star"), false)
  assert.equal(seam.build(toBuild(seam.save)[1] as "flag"), true)
  assert.deepEqual(seam.save.fort, ["flag"])
  seam.save.snow = snowFor(2)
  seam.open(0, 1)
  assert.equal(seam.save.fort.length, 3)
  // The whole fort can be built, whichever is picked.
  for (const pick of [0, 1]) {
    const built: string[] = []
    for (let next = choicesFor(built); next.length > 0; next = choicesFor(built)) built.push(next[Math.min(pick, next.length - 1)] as string)
    assert.equal(built.length, PIECES.length)
  }
  assert.equal(piecesDue(snowFor(PIECES.length - 1)), PIECES.length)
})

test("a hit is kept as it lands, and counted once however the round ends", async () => {
  const { seam, stored } = await ready()
  seam.beginRound()
  const s = new Scuffle(seam.open(0, 1))
  s.score = 2
  seam.bank(s)
  await seam.settled()
  assert.deepEqual([stored<SaveData>()?.hits, stored<SaveData>()?.snow], [2, 2])
  s.score = 5
  s.over = 1
  seam.finish(0, s, new Tally())
  assert.deepEqual([seam.save.hits, seam.save.snow], [5, 13])
})

test("leaving a round half played keeps its hits, and is no loss", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  const s = new Scuffle(seam.open(0, 1))
  s.score = 3
  s.parcels = 1
  seam.leave(s)
  assert.deepEqual([seam.save.hits, seam.save.snow, seam.save.lost[0], seam.save.rounds[0]], [3, 6, 0, 0])
  assert.equal(of("round.begin").length, of("round.end").length)
})

test("Play goes to the newest yard, elsewhere for a child who is stuck, and round them all in the end", () => {
  const s = SAVE.empty()
  assert.equal(playYard(s), 0)
  s.wins[0] = 1
  s.rounds[0] = 1
  assert.equal(playYard(s), 1)
  s.rounds[1] = 3
  s.lost[1] = 3
  s.yard = 1
  assert.equal(playYard(s), 0)
  // One visit elsewhere, and back to it, eased as far as it goes.
  s.yard = 0
  assert.equal(playYard(s), 1)
  s.lost[1] = 5
  assert.equal(playYard(s), 1)
  s.wins = YARDS.map((y) => y.wins)
  s.rounds = YARDS.map((y) => y.wins + 14)
  assert.ok(YARDS.every((_, i) => yardOpen(s, i)) && front(s) === YARD_COUNT - 1)
  const seen = new Set<number>()
  for (let i = 0; i < 200; i++) {
    const y = playYard(s)
    assert.notEqual(y, s.yard)
    s.yard = y
    s.rounds[y] = (s.rounds[y] ?? 0) + 1
    seen.add(y)
  }
  assert.equal(seen.size, YARD_COUNT)
})

test("a bauble is for what was done: none in a round where nothing was", () => {
  const s = new Scuffle({ goal: 5, rivals: [], weather: "still", sled: false, bough: false, level: 0, seed: 1 })
  const tally = new Tally()
  while (s.over === null) tally.see(s.step(), s)
  assert.deepEqual(earned(tally, s), [])
  assert.equal(new Set(TRICKS.map((t) => t.id)).size, TRICKS.length)
})

test("with points and problems off the game is whole", async () => {
  const { seam, of, play } = await ready({ wallet: false, problems: false })
  for (let i = 1; i <= 14; i++) play(i)
  assert.equal(of("problem.ask").length, 0)
  assert.ok(seam.rack.shop("hat").some((e) => e.item.earn && e.have), "a look earned by play")
})

test("something new in each of the first ten visits, and never ten without after, for every kind of child", async () => {
  for (const who of ["tapper", "careless", "middling", "careful"] as const) for (const luck of [0, 1, 2]) {
    const career = await visits(who, 100, luck)
    assert.deepEqual(careerFaults(career), [], `${who}, ${luck}`)
    assert.ok(career.longestDry < 10, `${who}, ${luck}: ${career.longestDry}`)
    // Easier where it is hard: nobody loses more than they win, not even the youngest.
    const won = career.sessions.at(-1)?.totals.wins ?? 0
    assert.ok(won > 0.6 * 300, `${who}, ${luck}: ${won} of 300 rounds won`)
  }
})

test("a dozen of whatever is said often; no amount of time or points, no hurry, no blame", () => {
  for (const list of [HIT, BIG, DODGE, STRUCK, CLASH, COAX, QUIET, FULL, HEAP, PARCEL, ENDING[1], ENDING[2], ENDING[3]]) assert.ok(new Set(list).size >= 12)
  for (const list of Object.values(LAUGH)) assert.ok(new Set(list).size >= 12)
  for (const line of ALL_WORDS) assert.doesNotMatch(line, /\d|second|minute|point|hurry|quick,|last chance|loser|bad|wrong|should have/i, line)
})

test("game.json sells exactly what the wardrobe does, and the theme is whole", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
  assert.deepEqual(Object.keys((JSON.parse(read("game.json")) as { skus: object }).skus).sort(), [...WARDROBE.skus].sort())
  assert.deepEqual(missingTokens(read("src/style.css")), [])
})

test("a child who loses in one yard meets the next one eased too, and one who wins does not", () => {
  const s = SAVE.empty()
  s.rounds = YARDS.map((_, i) => (i < 4 ? 3 : 0))
  assert.equal(easeIn(s, 4), 0)
  s.lost = YARDS.map((_, i) => (i < 4 ? 2 : 0))
  assert.equal(easeIn(s, 4), 3)
  assert.ok(easeIn(s, 0) > 2)
})
