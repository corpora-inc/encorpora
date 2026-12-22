import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { careerFaults } from "../../../../parts/career/index.ts"
import { saveFaults } from "../../../../parts/save/index.ts"
import { fakeArcade, type FakeOptions, twoVisits } from "../../../../parts/seam/fake.ts"
import { missingTokens } from "../../../../parts/shell/tokens.ts"
import { playGame, PondGame, PONDS } from "../core/ponds.ts"
import { CHILDREN } from "../core/toad.ts"
import { type Kept, lostTo, playPond, SAVE, totalFlies } from "../save.ts"
import { visits } from "../sim/visits.ts"
import { WARDROBE } from "../wardrobe.ts"
import { BASKET_EVERY, Seam } from "./seam.ts"
import { HELLO, TITLES, WORDS } from "./words.ts"

async function ready(options: FakeOptions = {}) {
  const fake = fakeArcade({ skus: WARDROBE.skus, ...options })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  let seed = 1
  const play = (pond = 0) => {
    seam.beginRound()
    return seam.finish(playGame(seam.open(pond, seed++), CHILDREN.careful))
  }
  return { ...fake, seam, play }
}
const left: Kept = { pond: 4, first: 2, match: { seed: 77, side: 0, ease: 2, moves: [12, 6, 7], undone: 0, hints: 1 } }

test("everything a child has is there on the next visit", async () => {
  // A new field in the save goes here too, away from its default: the test says so if it is forgotten.
  const full = { ...SAVE.empty(), wins: PONDS.map((_, i) => i + 1), games: 40, lost: { home: 2, big: 4 }, led: PONDS.map((_, i) => (i % 2 ? 0 : 1)), pond: 4, pebbles: 37, run: 3, best: 8, game: left, rests: 2, seen: 5, own: ["bloom-star"], gifts: ["hat:leaf"], bloom: "star", hat: "leaf" }
  assert.deepEqual(saveFaults(SAVE, full), [])
  assert.deepEqual(await twoVisits(full, (arcade) => new Seam(arcade)), full)
})

test("a game left in the middle is there as it was, and a broken one is let go", async () => {
  const { seam } = await ready()
  const m = seam.open(0, 5)
  m.match.play(4)
  seam.keep(m)
  const back = seam.open(0, 999)
  assert.deepEqual([back.seed, back.match.moves], [5, [4]])
  for (const game of [{ ...left, match: { ...left.match, moves: [12, 12] } }, { ...left, match: { ...left.match, moves: ["x"] } }, { ...left, pond: "?" , match: null }, 7]) assert.equal(SAVE.read({ v: 1, game }).game, null)
  assert.deepEqual(SAVE.read({ v: 1, game: left }).game, left)
})

test("a win is a firefly, reported, and the toad begins the next; a loss makes it sleepier", async () => {
  const { seam, of, play } = await ready()
  const r = play()
  assert.equal(r.winner, 1)
  assert.deepEqual([r.flies, r.newFly, r.pebbles.length], [1, true, 1])
  assert.deepEqual(of("report")[0]?.input, { name: "game-over", pond: 1, result: "won" })
  assert.equal(of("round.begin").length, of("round.end").length)
  assert.equal(seam.open(0, 3).first, 2)
  // Three rows for the toad.
  const beaten = PondGame.from(0, 1, 0, { seed: 1, side: 0, ease: 0, moves: [0, 4, 1, 2, 8, 6], undone: 0, hints: 0 }) as PondGame
  assert.equal(beaten.match.over, 1)
  for (let i = 0; i < 3; i++) seam.finish(beaten)
  assert.equal(lostTo(seam.save, 0), 3)
  assert.equal(seam.open(0, 3).match.ease, 2)
  assert.equal(seam.open(0, 3).first, 1)
})

test("a basket comes every few games, over visits, and a right answer gives the next look at once", async () => {
  const { seam, play, state, answers, stored } = await ready()
  for (let i = 1; i <= BASKET_EVERY; i++) play()
  assert.equal(seam.onOffer, true)
  answers.ask.push({ outcome: "correct", secondsAdded: 30 })
  const asked = seam.openBasket()
  const answer = await asked
  assert.ok(answer?.given)
  state.over = true
  await seam.settled()
  assert.ok(stored<{ gifts: string[] }>()?.gifts.length, "kept before any card")
  assert.equal(seam.onOffer, false)
})

test("a basket with nothing left in it is never offered", async () => {
  const { seam, play } = await ready()
  seam.save.gifts = WARDROBE.items.map((i) => `${i.shelf}:${i.id}`)
  for (let i = 1; i <= BASKET_EVERY + 2; i++) play()
  assert.equal(seam.onOffer, false)
})

test("with points and problems off the game is whole", async () => {
  const { seam, of, play } = await ready({ wallet: false, problems: false })
  for (let i = 1; i <= 8; i++) play(playPond(seam.save))
  assert.equal(of("problem.ask").length, 0)
  assert.ok(totalFlies(seam.save) > 3)
  assert.ok(seam.rack.shop("bloom").some((e) => e.item.earn && e.have), "a look earned by play")
})

test("thirty visits: every child finds something new, and wins", async () => {
  for (const child of ["careless", "middling", "careful"] as const) {
    const { career, record } = await visits(child, 30)
    assert.deepEqual(careerFaults(career), [], child)
    assert.ok(career.longestDry <= 4, `${child} waited ${career.longestDry} visits`)
    assert.ok((record[0]?.[0] ?? 0) >= 2, `${child} wins on the first day`)
    // A child who loses is met by a sleepier toad: no five visits go by without a win.
    for (let n = 5; n <= 30; n++) assert.ok(record.slice(n - 5, n).some((r) => r[0] > 0), `${child}, to visit ${n}`)
  }
})
test("fifty visits of a middling child: never ten with nothing new", async () => {
  assert.deepEqual(careerFaults((await visits("middling", 50)).career), [])
})

test("the toads name no amount of time or points, and say what comes often in a dozen ways", () => {
  const all = [...Object.values(WORDS).flat(), ...Object.values(TITLES).flat(), ...HELLO]
  for (const line of all) {
    assert.ok(!/\d|minute|second|point|hurry|quick|wrong|bad/i.test(line), line)
    assert.ok(line.length <= 36, `${line} (${line.length})`)
  }
  assert.equal(new Set(all).size, all.length)
  for (const often of ["start", "won", "lost"] as const) assert.ok(WORDS[often].length >= 12, often)
  assert.equal(HELLO.length, PONDS.length)
})

test("game.json sells exactly what the wardrobe does, and the theme is whole", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
  assert.deepEqual(Object.keys((JSON.parse(read("game.json")) as { skus: object }).skus).sort(), [...WARDROBE.skus].sort())
  assert.deepEqual(missingTokens(read("src/style.css")), [])
})
