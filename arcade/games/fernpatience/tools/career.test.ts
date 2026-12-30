// The long game, played for real: something new all the way, and three kinds of
// child who all keep winning.

import assert from "node:assert/strict"
import { test } from "node:test"

import { longestGap } from "../../../kit/src/career.ts"
import pools from "../src/core/deals.json" with { type: "json" }
import { Rng } from "../src/core/rng.ts"
import { apply, canMove, deal, DRAW, isWon, WASTE } from "../src/core/rules.ts"
import { finish, tapMove } from "../src/core/tap.ts"
import { VARIANTS, variant } from "../src/core/variants.ts"
import { gentleSeeds } from "../src/core/deals.ts"
import { youngWins } from "../src/core/players.ts"
import { careerFaults } from "../../../parts/career/index.ts"
import { fakeArcade } from "../../../parts/seam/fake.ts"
import { moved } from "../src/core/ladder.ts"
import { Seam } from "../src/game/seam.ts"
import { CHILDREN, type Child, career, onlyPlay, playCareer, YOUNG } from "./career-sim.ts"

/** Taps before a deal is left. */
const TAPS = 1200

const byVisit = (news: readonly { session: number; what: string }[]) => {
  const out: Record<string, string[]> = {}
  for (const { session, what } of news) out[session] = [...(out[session] ?? []), what]
  return out
}

test("something new in each of the first ten visits, and no long wait after", () => {
  for (const child of CHILDREN) for (const seed of [1, 2, 3, 4]) {
    const { news } = career(child, { seed })
    const by = byVisit(news)
    for (let s = 1; s <= 10; s++) assert.ok(by[s], `${child.name}, seed ${seed}: nothing new in visit ${s}`)
    // Real new things: a find turned to gold is an old one in a better coat, and does not count.
    const fresh = byVisit(news.filter((n) => !n.what.startsWith("gold:")))
    assert.ok(longestGap(fresh, 100).sessions < 10, `${child.name}, seed ${seed}: ${JSON.stringify(longestGap(fresh, 100))}`)
    // Even with every find left out: guests, looks, patiences, places.
    const big = byVisit(news.filter((n) => !/^(find|gold):/.test(n.what)))
    assert.ok(longestGap(big, 100).sessions < 10, `${child.name}, seed ${seed}: ${JSON.stringify(longestGap(big, 100))}`)
  }
})

test("a child who only taps Play, one deal a visit, something new in each of the first ten visits, and never ten without to the hundredth, though the hand has no thought in it", async () => {
  for (const child of [...CHILDREN, "tapper"] as const) for (const seed of [1, 2]) {
    const name = `${typeof child === "string" ? child : child.name}, seed ${seed}`
    const c = await onlyPlay(child, { seed })
    // A hand with no thought in it still never waits ten visits; what each of the first ten brings is for a child who plays.
    if (child !== "tapper") assert.deepEqual(careerFaults(c), [], name)
    assert.ok(c.longestDry < 10, `${name}: ${c.longestDry} visits with nothing new`)
    if (child !== "tapper") assert.equal(c.sessions.at(-1)?.totals["patience"], 6, `${name}: Play never led to some patience`)
  }
})

test("the youngest, and the careless, who only tap Play: a visit elsewhere is gentle, follows no loss, and costs them next to none of their wins", () => {
  const CAREERS = 8
  for (const child of [YOUNG, CHILDREN[0] as Child]) for (const mood of ["gentle", "kind"] as const) {
    const share = (tour: boolean) => {
      let won = 0
      const runs: number[] = []
      for (let seed = 1; seed <= CAREERS; seed++) {
        const deals = playCareer(child, mood, 60, seed, tour)
        let run = 0
        let longest = 0
        for (const [i, d] of deals.entries()) {
          if (d.variant !== "classic") {
            assert.equal(d.mood, "gentle", `${child.name}, ${mood}: ${d.variant}`)
            assert.ok(deals[i - 1]?.won, `${child.name}, ${mood}: sent to ${d.variant} after a loss`)
          }
          if (d.won) won++
          run = d.won ? 0 : run + 1
          longest = Math.max(longest, run)
        }
        runs.push(longest)
      }
      return { won: won / (60 * CAREERS), longest: runs.sort((a, b) => a - b)[CAREERS / 2] as number }
    }
    const [home, tour] = [share(false), share(true)]
    const name = `${child.name}, ${mood}: ${(tour.won * 100).toFixed(0)}% won with visits, ${(home.won * 100).toFixed(0)}% without`
    assert.ok(tour.won >= home.won - 0.04, name)
    assert.ok(tour.longest <= 3, `${child.name}, ${mood}: ${tour.longest} lost in a row`)
    if (mood === "gentle") assert.ok(tour.won >= 0.87, name)
  }
})

test("the first deal of every patience is one the youngest wins four times in five", () => {
  for (const v of VARIANTS) assert.ok(youngWins(deal(v, gentleSeeds(v.id)[0] as number), 60) >= 0.8, v.name)
})

test("Play alone, for two hundred deals: none comes back within sixty of its own patience", () => {
  const seam = new Seam(fakeArcade({ wallet: false, problems: false }).arcade)
  seam.save.cards = 1100
  const rng = new Rng(5)
  const seen: Record<string, number[]> = {}
  for (let i = 0; i < 200; i++) {
    const d = seam.playDeal()
    const list = seen[d.variant] ?? []
    seen[d.variant] = list
    assert.ok(!list.slice(-60).includes(d.seed), `deal ${i + 1}, ${d.variant}`)
    list.push(d.seed)
    seam.save.played[d.variant]++
    moved(d.variant, "gentle", seam.save.climb.gentle[d.variant], rng.next() < 0.9)
  }
  assert.equal(Object.keys(seen).length, 6)
})

test("a child who loses is dealt what they can win: careless, simple and patient all keep a fair share", () => {
  const least = { gentle: { careless: 0.4, simple: 0.5, patient: 0.75 }, kind: { careless: 0.28, simple: 0.28, patient: 0.45 } } as const
  for (const child of CHILDREN) for (const mood of ["gentle", "kind"] as const) {
    const { won } = career(child, { mood, sessions: 60 })
    const share = (a: number, b: number) => won.slice(a, b).filter(Boolean).length / (b - a)
    const want = least[mood][child.name as "simple"]
    for (const [a, b] of [[0, 40], [40, 80], [80, 120]] as const) assert.ok(share(a, b) >= want, `${child.name}, ${mood}, deals ${a} to ${b}: ${share(a, b).toFixed(2)}`)
  }
})

test("the youngest wins in the first visit, and at the hundredth something is still ahead", () => {
  for (const child of CHILDREN) assert.ok(career(child, { sessions: 1, mood: "gentle" }).wins >= 1, child.name)
  const { save } = career(CHILDREN[2] as Child, { mood: "gentle" })
  assert.ok(save.guests.includes(0) || save.book.includes(1) || save.cards < 11_000, "all found by the hundredth visit")
})

test("a child who only taps, with no thought at all, still wins the easiest deals of Fern Path now and then", () => {
  const seeds = pools.classic.gentle.slice(0, 20)
  let won = 0
  for (const [i, seed] of seeds.entries()) for (let go = 0; go < 5; go++) {
    const rng = new Rng(1000 + i * 10 + go)
    const s = deal(variant("classic"), seed)
    for (let k = 0; k < TAPS && finish(s) === null && !isWon(s); k++) {
      // A tap on the stock, or on any open pile: whatever that does.
      const at = rng.int(9)
      const m = at === 8 ? DRAW : tapMove(s, at === 7 ? WASTE : at)
      if (m !== null && canMove(s, m)) apply(s, m)
    }
    // The finish button brings the rest home.
    if (isWon(s) || finish(s) !== null) won++
  }
  const share = won / (seeds.length * 5)
  assert.ok(share >= 0.25, share.toFixed(2))
})
