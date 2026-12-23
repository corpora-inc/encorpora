import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { parseManifest } from "../../../../kit/src/manifest.ts"
import { careerFaults } from "../../../../parts/career/index.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { saveFaults } from "../../../../parts/save/index.ts"
import { fakeArcade, type FakeOptions, twoVisits } from "../../../../parts/seam/fake.ts"
import { missingTokens } from "../../../../parts/shell/tokens.ts"
import { careerOf, type Told } from "../career.ts"
import { OWLS, PLACES } from "../core/places.ts"
import { playOut } from "../core/round.ts"
import { isOwl, playable } from "../core/rules.ts"
import { fullSave } from "../full.ts"
import { keepsOf, nextPlace, placesOpen, SAVE, type SaveData } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { BOX_EVERY, Seam } from "./seam.ts"
import { BOX } from "./shelf.ts"
import { KEEP_ART, SCENES } from "./scenes.ts"
import { MANNERS, TITLES, WORDS } from "./words.ts"

async function ready(options: FakeOptions = {}) {
  const fake = fakeArcade({ skus: WARDROBE.skus, ...options })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  const play = (seed: number) => {
    const now = seam.goOn(seed)
    seam.beginRound()
    playOut(now.round, "careful", new Rng(seed))
    return seam.finish(now)
  }
  return { ...fake, seam, play }
}

test("everything a child has is there on the next visit", async () => {
  assert.deepEqual(saveFaults(SAVE, fullSave()), [])
  assert.deepEqual(await twoVisits(fullSave(), (arcade) => new Seam(arcade)), fullSave())
})

test("the very first hand has a card that goes, whatever the deal", async () => {
  const { seam } = await ready()
  for (let seed = 1; seed <= 300; seed++) assert.ok(playable(seam.sit(0, seed).round.state).some((c) => !isOwl(c)), String(seed))
})

test("a round put down is gone on with, on the next visit; a damaged one is let go", async () => {
  const { seam, stored } = await ready()
  const now = seam.goOn(4)
  now.round.play("take")
  seam.keep(now)
  await seam.settled()
  const kept = stored<SaveData>()
  assert.equal(kept?.going.length, 1)
  const again = await ready()
  again.seam.save = SAVE.read(JSON.parse(JSON.stringify(kept)))
  const next = again.seam.goOn(5)
  assert.equal(next.resumed, true)
  assert.deepEqual(next.round.state, now.round.state)
  const going = again.seam.save.going[0] as SaveData["going"][number]
  again.seam.save.going = [{ ...going, match: { ...going.match, moves: ["c99"] } }]
  assert.equal(again.seam.goOn(5).resumed, false)
})

test("a round is kept, reported and ended; what it brought waits in the save until a card has shown it", async () => {
  const { seam, of, play, stored } = await ready()
  let n = 0
  while (play(++n) !== "won") void 0
  assert.equal(of("report").length, n)
  assert.equal(of("round.begin").length, n)
  assert.equal(of("round.end").length, n)
  await seam.settled()
  const s = stored<SaveData>()
  assert.equal(s?.won[0], 1)
  assert.ok(s?.news.includes("keep:0-0"))
  assert.deepEqual(s?.going, [])
  seam.shown(["keep:0-0"])
  assert.ok(!seam.save.news.includes("keep:0-0"))
})

test("a round half played at one place is there after another is played, and Deal again takes its place only once a card has moved", async () => {
  const { seam } = await ready()
  seam.save.played.fill(9)
  const one = seam.goTo(0, 1)
  one.round.play("take")
  seam.keep(one)
  const two = seam.goTo(3, 2)
  two.round.play("take")
  seam.keep(two)
  assert.deepEqual(seam.goTo(0, 5).round.data(), one.round.data())
  assert.deepEqual(seam.goTo(3, 5).round.data(), two.round.data())
  playOut(two.round, "careful", new Rng(1))
  seam.finish(two)
  assert.equal(seam.goTo(0, 5).resumed, true)
  assert.equal(seam.goTo(3, 5).resumed, false)
  seam.keep(seam.sit(0, 77))
  assert.deepEqual(seam.goTo(0, 5).round.data(), one.round.data())
})

test("the nest asks for nothing when there is nothing left to give", async () => {
  const { seam, play } = await ready()
  seam.save.gifts = WARDROBE.items.map((i) => `${i.shelf}:${i.id}`)
  for (let i = 1; i <= BOX_EVERY * 2; i++) {
    play(i)
    assert.equal(seam.onOffer, false)
  }
})

test("a nest comes every few rounds, over visits, and a right answer gives the next look and puts it on", async () => {
  const { seam, play } = await ready()
  for (let i = 1; i <= BOX_EVERY; i++) play(i)
  assert.equal(seam.onOffer, true)
  const got = await seam.openBox()
  assert.ok(got?.given)
  assert.equal(seam.rack.wearing(got.given.shelf as "back" | "lamp"), got.given.id)
  assert.equal(seam.onOffer, false)
})

test("with points and problems off the game is whole", async () => {
  const { seam, of, play } = await ready({ wallet: false, problems: false })
  for (let i = 1; i <= 12; i++) play(i)
  assert.equal(of("problem.ask").length, 0)
  assert.ok(seam.rack.shop("back").some((e) => e.item.earn && e.have))
  assert.ok(placesOpen(seam.save) >= 3 && keepsOf(seam.save, 0) >= 1)
})

test("Play goes to the newest place until it is known, then anywhere, never twice running", () => {
  const s = SAVE.empty()
  assert.equal(nextPlace(s), 0)
  s.played[0] = 3
  assert.equal(nextPlace(s), 1)
  s.played.fill(20)
  s.won.fill(10)
  const seen = new Set<number>()
  let before = -1
  for (let i = 0; i < 200; i++) {
    const at = nextPlace(s)
    assert.notEqual(at, before)
    before = at
    seen.add(at)
    s.played[at] = (s.played[at] ?? 0) + 1
  }
  assert.equal(seen.size, PLACES.length)
})

test("a career, tapping only the big button: something new in each of the first ten sessions, and never ten without; a careless child gets everywhere too", async () => {
  const rates: number[] = []
  // Twenty different children of each kind: one lucky seed proves nothing.
  for (const child of ["careless", "middling", "careful"] as const)
    for (let seed = 1; seed <= 20; seed++) {
      const told: Told = { won: 0, played: 0, longestLosing: 0 }
      const career = await careerOf(child, 50, seed, told)
      assert.deepEqual(careerFaults(career), [], `${child} ${seed}`)
      assert.equal(career.sessions.at(-1)?.totals["place"], PLACES.length, child)
      rates.push(told.won / told.played)
    }
  assert.ok(rates.every((r) => r > 0.45 && r < 0.75), String(rates))
})

test("to the hundredth session nobody waits more than ten for something new, whoever wins and whatever the luck", async () => {
  for (const child of ["careless", "middling", "careful"] as const)
    for (let seed = 1; seed <= 12; seed++) {
      const { longestDry } = await careerOf(child, 100, seed)
      assert.ok(longestDry <= 10, `${child} ${seed}: ${longestDry} sessions`)
    }
})

test("game.json is one the host takes, and sells exactly what the wardrobe does; the theme is whole", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
  const manifest = parseManifest(JSON.parse(read("game.json")))
  assert.ok(manifest.ok, JSON.stringify(manifest))
  assert.deepEqual(Object.keys((JSON.parse(read("game.json")) as { skus: object }).skus).sort(), [...WARDROBE.skus].sort())
  assert.deepEqual(missingTokens(read("src/style.css")), [])
  assert.ok(read("src/style.css").includes(`--box: ${BOX}`), "the layout walk measures card backs by it")
})

test("a dozen and more of what is often said; short; and nothing names time, points or a hurry", () => {
  for (const [name, list] of [...Object.entries(WORDS), ["won", TITLES.won], ["lost", TITLES.lost]] as const) {
    assert.ok(list.length >= 12, name)
    assert.equal(new Set(list).size, list.length, name)
    for (const line of list) {
      assert.ok(line.length <= 20, line)
      assert.doesNotMatch(line, /\d|minute|second|point|hurry|quick|fast|coin|stupid|bad|wrong|\blose\b|\blost\b/i)
    }
  }
})

test("every owl has words of its own, short, and no two the same", () => {
  assert.equal(MANNERS.length, OWLS.length)
  const all = MANNERS.flat()
  assert.equal(new Set(all).size, all.length)
  for (const line of all) assert.ok(line.length <= 20 && !/\d|minute|second|point|hurry/i.test(line), line)
})

test("a picture for every place and every keepsake, no two keepsakes alike", () => {
  assert.equal(SCENES.length, PLACES.length)
  assert.equal(KEEP_ART.length, OWLS.length)
  const all = KEEP_ART.flat()
  assert.equal(new Set(all).size, OWLS.length * 3)
  for (const art of all) for (const part of art.split(";")) assert.match(part, /^(o( -?[\d.]+){3} #[0-9a-f]{6}|e( -?[\d.]+){4} #[0-9a-f]{6}|p #[0-9a-f]{6}(( -?[\d.]+){2}){3,}|s #[0-9a-f]{6} [\d.]+(( -?[\d.]+){2}){2,})$/)
})
