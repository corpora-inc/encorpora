// A hundred visits, simulated: a middling child of eight who plays the next
// hill, a friend, a walk and today's hill. What is new, and when; and that
// there is still something ahead at the end.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { askedFor } from "./core/errands.ts"
import { FRIENDS, matchSetup, YARDS } from "./core/friends.ts"
import type { Game } from "./core/game.ts"
import { dailyHill, daisiesFor, dealt, type Hill, hillAt, LANTERNS, seedWith, walkSetup } from "./core/hills.ts"
import { THINGS } from "./core/garden.ts"
import { FOLK } from "./core/pictures.ts"
import { CHILDREN, playAlone, playMatch } from "./core/players.ts"
import { TIERS } from "./core/village.ts"
import { careerFaults } from "../../../parts/career/index.ts"
import { career as pressing } from "./career.ts"
import { Seam } from "./game/seam.ts"
import { bookFound, bookTotal, familiesIn, friendOpen, helpNext, nextHill, opened, today, totalDaisies } from "./save.ts"
import { earned, haveKeys, ITEMS, SKUS } from "./wardrobe.ts"

type Visit = { news: string[]; looks: number; daisies: number }

/** Worlds begun: each brings a rule or a set of pictures. */
const rules = (s: Seam["save"]) => Array.from({ length: s.day.length / 8 }, (_, w) => s.day[w * 8] ?? 0).filter(Boolean).length

async function career(visits: number, hillsEach: number, first = 11): Promise<{ seam: Seam; log: Visit[] }> {
  const quiet = { over: false, clock: { grace: false }, saves: { available: false }, wallet: { ownedKnown: false, owned: [], balance: null }, problems: { available: false }, round: { begin() {}, end() {} }, report() {} }
  const seam = new Seam(quiet as never)
  await seam.load()
  const log: Visit[] = []
  let seed = first
  const settle = (g: Game, host: number) => {
    // Each pair the child found, in turn.
    for (let c = 0; c < g.done.length; c += g.setup.group) if (g.done[c] === 1) seam.matched(g.pics[c] as Game["pics"][number], host, g.bestStreak)
  }
  for (let v = 0; v < visits; v++) {
    const s = seam.save
    const before = { hills: s.day.filter(Boolean).length + s.moon.filter(Boolean).length, looks: haveKeys(s, new Set()).size, tiers: s.village.map((n) => TIERS.filter((t) => n >= t).length), book: bookFound(s), beaten: Object.values(s.friends).filter((f) => f.w > 0).length, walk: s.walk.best, flowers: s.flowers, things: seam.things, rules: rules(s), opens: (["friends", "daily", "walk"] as const).filter((x) => opened(s, x)).length }
    for (let i = 0; i < hillsEach; i++) {
      const at = nextHill(s)
      const hill = hillAt(at.index, at.moon) as Hill
      // Dealt and hosted as the game does it: for the animal an errand asks for.
      const dealtAt = seedWith(askedFor(s.errands), seed++, (n) => dealt(hill.setup, n))
      const g = playAlone(dealt(hill.setup, dealtAt), CHILDREN.middle, seed)
      settle(g, helpNext(s, dealtAt))
      seam.finishHill(hill, daisiesFor(hill.setup, g.slips), g.slips)
    }
    if (opened(s, "daily") && v % 2 === 0) {
      const date = today(new Date(2027, 0, 1 + v))
      const d = dailyHill(date)
      const g = playAlone(d.setup, CHILDREN.middle, seed++)
      settle(g, askedFor(s.errands) ?? d.host)
      seam.finishDaily(date, daisiesFor(d.setup, g.slips), g.slips)
    }
    if (opened(s, "friends")) {
      // The newest friend; or, with an errand to win, the one before, who can be beaten.
      const newest = FRIENDS.findLastIndex((_, k) => friendOpen(s, k))
      const i = Math.max(0, s.errands.some((e) => e.k === "friend" && e.have < e.need) ? newest - 1 : newest)
      const f = FRIENDS[i] as (typeof FRIENDS)[number]
      const yard = YARDS[v % 3] as (typeof YARDS)[number]
      const [a, b] = playMatch(matchSetup(f, yard.id, seed++), CHILDREN.middle, f.traits, seed).scores
      seam.finishMatch(f.id, yard.id, a, b)
    }
    if (opened(s, "walk") && v % 2 === 1) {
      let lanterns = LANTERNS
      let pairs = 0
      for (let stage = 0; stage < 60; stage++) {
        const g = playAlone(walkSetup(seed, stage, lanterns), CHILDREN.middle, seed + stage)
        settle(g, helpNext(s, seed + stage))
        pairs += g.found
        if (g.over === "dark") break
        lanterns = Math.min(LANTERNS, (g.lanterns as number) + (g.slips === 0 ? 1 : 0))
      }
      seed += 100
      seam.finishWalk(pairs, before.walk)
    }
    const news: string[] = []
    if (s.day.filter(Boolean).length + s.moon.filter(Boolean).length > before.hills) news.push("hill")
    if (haveKeys(s, new Set()).size > before.looks) news.push("look")
    if (s.village.some((n, i) => TIERS.filter((t) => n >= t).length > (before.tiers[i] as number))) news.push("house")
    if (bookFound(s) > before.book) news.push("picture")
    if (Object.values(s.friends).filter((f) => f.w > 0).length > before.beaten) news.push("friend")
    if (s.walk.best > before.walk) news.push("walk")
    if (seam.things > before.things) news.push("thing")
    if (rules(s) > before.rules) news.push("rule")
    if (s.flowers > before.flowers) news.push("flower")
    if ((["friends", "daily", "walk"] as const).filter((x) => opened(s, x)).length > before.opens) news.push("way to play")
    log.push({ news, looks: haveKeys(s, new Set()).size, daisies: totalDaisies(s) })
  }
  return { seam, log }
}

test("a hundred visits: something new every time for fifty, and hardly a pause after; and things still ahead at the end", async () => {
  const { seam, log } = await career(100, 2)
  if (process.env["CAREER"]) for (const [i, v] of log.entries()) console.log(i + 1, v.daisies, v.looks, v.news.join(" ").replace("way to play", "way"), "")
  assert.ok(log[0]?.news.includes("house") && log[0].news.includes("way to play"), "the first visit moves families in and opens friends")
  log.forEach((v, i) => {
    assert.ok(v.news.length > 0 || (i >= 48 && (log[i - 1] as Visit).news.length > 0), `visit ${i + 1} brought nothing new`)
  })
  // Not flowers alone: something of weight in every five visits, to the end.
  for (let i = 0; i + 5 <= log.length; i += 5) assert.ok(log.slice(i, i + 5).some((v) => v.news.some((n) => n !== "flower" && n !== "picture")), `visits ${i + 1} to ${i + 5}`)
  assert.ok(log.slice(45, 100).filter((v) => v.news.includes("rule")).length >= 2, "two worlds, a rule and a picture set, are still to come at fifty")
  const s = seam.save
  assert.ok(seam.things >= THINGS.length - 6 && log.slice(90).some((v) => v.news.includes("thing")), `things: ${seam.things} of ${THINGS.length}`)
  assert.equal(familiesIn(s), FOLK.length)
  assert.ok(haveKeys(s, new Set()).size < ITEMS.length, "a look still to earn")
  assert.ok(s.village.some((n) => n < 400), "a weathercock still to earn")
  assert.ok(bookFound(s) > bookTotal * 0.8)
  assert.ok(totalDaisies(s) < 384, "daisies still to win")
})

test("from the fiftieth visit to the hundredth: a hill, a thing, a look, a picture or a longer walk at least every fourth visit", async () => {
  // Neither flowers nor another room on a house are counted. Eleven children: one may wait a visit longer, once in a while.
  const real = ["hill", "look", "thing", "rule", "friend", "walk", "picture"]
  let windows = 0
  let empty = 0
  for (let child = 0; child < 11; child++) {
    const { log } = await career(100, 2, 11 + child)
    const bare = log.map((v) => !v.news.some((n) => real.includes(n)))
    for (let i = 49; i + 4 <= log.length; i++) {
      windows += 1
      if (bare.slice(i, i + 4).every(Boolean)) empty += 1
      assert.ok(i + 5 > log.length || !bare.slice(i, i + 5).every(Boolean), `child ${child}: visits ${i + 1} to ${i + 5}`)
    }
  }
  assert.ok(empty / windows < 0.01, `${empty} of ${windows}`)
})

test("every look can be earned by play, and game.json sells exactly the ones that can be bought", () => {
  const game = JSON.parse(readFileSync(new URL("../game.json", import.meta.url), "utf8")) as { skus: Record<string, unknown> }
  assert.deepEqual(Object.keys(game.skus).sort(), [...SKUS].sort())
  const s = new Seam({ saves: { available: false } } as never).save
  s.day.fill(3)
  s.moon.fill(3)
  s.village.fill(1)
  s.flowers = 400
  s.walk.best = 70
  s.daily.days = 40
  s.friends["dabble"] = { w: 25, l: 0, y: 1, run: 0 }
  assert.ok(ITEMS.every((i) => earned(s, i.earn)))
})

test("a child who only ever presses Play, ten minutes a visit: something new in every one of the first ten, and never a long wait to the fiftieth", async () => {
  for (const child of ["young", "middle", "keen"] as const)
    for (const seed of [11, 400, 900]) {
      const { career: c } = await pressing({ child, seed })
      assert.deepEqual(careerFaults(c), [], `${child}, ${seed}`)
      const bare = c.sessions.slice(0, 50).filter((x) => x.new.length === 0).length
      let dry = 0
      let most = 0
      for (const x of c.sessions.slice(0, 50)) {
        dry = x.new.length > 0 ? 0 : dry + 1
        most = Math.max(most, dry)
      }
      assert.ok(most <= 3, `${child}, ${seed}: ${most} in a row in the first fifty`)
      assert.ok(c.longestDry <= (child === "keen" ? 9 : 7), `${child}, ${seed}: ${c.longestDry} in a row`)
      assert.ok(bare <= 9, `${child}, ${seed}: ${bare} of the first fifty with nothing new`)
    }
})
