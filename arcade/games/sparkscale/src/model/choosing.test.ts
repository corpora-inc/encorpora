// What a child chooses to buy is the game. Ten visits, the same for every
// child: the same taps, the same visitors greeted. Only the choosing differs:
// what to buy, who lives in the nests, which charm. Those who press with no
// thought in it are well behind the child who looks for what the springs need,
// and whoever only waits for the arrow is behind too.

import assert from "node:assert/strict"
import { test } from "node:test"

import { stream } from "../../../../parts/rng/index.ts"
import { childTable, hintDoesNotPlay, mindOf, type Mind, type Play, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { best, POINT_AFTER } from "./advisor.ts"
import { AWAY_PATTERN, fillNests, simulate } from "./players.ts"
import { awayEarnings, buy, type BuyId, buyKey, canMove, collectAway, crewOf, greet, HELP_AFTER, HELP_DOUBLES, helpAfter, incomeNow, move, moveChoices, newState, priceOf, purchases, rates, SMOOTH_PAY, smoothPay, type State, startSession, tick } from "./state.ts"
import { earnedForScales, moveNeed } from "./economy.ts"
import { WINGS } from "./wings.ts"

const VISITS = 10
const VISIT_SECONDS = 480
/** A hand buys once in this many seconds. */
const HAND = 2

const idOf = (s: State, key: string): BuyId => (purchases(s).find((p) => buyKey(p.id) === key) as { id: BuyId }).id

/** The springs over ten visits. A child who thinks about what to buy thinks about friends and charms too. */
function springs(seed: number, hand = HAND, tapping = false, friends = true): Play<string> {
  const s = newState(seed)
  startSession(s)
  let visit = 1
  let t = 0
  let idle = 0
  let thinks = 0
  let chose = 0
  const step = () => {
    const taps = tapping ? 3 * hand : t % 6 === 0 ? 2 : 0
    tick(s, hand, { taps, geyserTaps: s.run.gl.map((lv) => (tapping && lv > 0 ? taps * 0.3 : 0)), crates: false })
    t += hand
    idle += hand
    if (s.visitor && t % 24 === 0) greet(s)
    // As a child buys, so it chooses friends and charms.
    const careful = friends && thinks > chose * 0.8
    if (t % 40 === 0) fillNests(s, careful ? "careful" : "middle")
    if (canMove(s)) {
      const choices = moveChoices(s)
      const pick = careful ? (choices.find((c) => c.id === "soap") ?? choices.find((c) => c.id === "paws") ?? choices[0]) : choices[s.seed % Math.max(1, choices.length)]
      move(s, pick?.id ?? "")
    }
    if (t < VISIT_SECONDS) return
    t = 0
    visit += 1
    if (visit > VISITS) return
    const now = 1e12
    collectAway(s, awayEarnings(s, now, now + (AWAY_PATTERN[(visit - 2) % AWAY_PATTERN.length] as number) * 3_600_000))
    startSession(s)
  }
  /** On to the next time there is something to choose. */
  const on = () => {
    while (visit <= VISITS && purchases(s).every((p) => p.price > s.run.pearls)) step()
  }
  on()
  const play: Play<string> = {
    moves: () => {
      if (visit > VISITS) return []
      return [...purchases(s).filter((p) => p.price <= s.run.pearls).map((p) => buyKey(p.id)), "wait"]
    },
    play: (key) => {
      if (key !== "wait" && buy(s, idOf(s, key))) idle = 0
      chose += 1
      step()
      on()
    },
    think: () => {
      thinks += 1
      const top = best(s)
      return top && top.price <= s.run.pearls ? buyKey(top.id) : "wait"
    },
    // The arrow, as the game shows it: only to a child who has bought nothing for a while.
    hint: () => {
      const top = best(s)
      return idle >= POINT_AFTER && top && top.price <= s.run.pearls ? buyKey(top.id) : null
    },
    outcome: () => ({ wins: 0, progress: Math.min(1, s.mountain / 10), rewards: s.mountain + Math.min(1, s.run.earned / earnedForScales(s.mountain, moveNeed(s.mountain), s.run.toll)) }),
  }
  places.set(play, s)
  return play
}

/** The springs each play is of, for the children who look at prices. */
const places = new WeakMap<object, State>()

const priced = (pick: (a: number, b: number) => boolean) => (): Mind<string> => {
  // The price is all this one looks at. (Among otters, which all cost the same, the first.)
  return (play) => {
    const can = play.moves().filter((m) => m !== "wait")
    const s = places.get(play)
    if (!s || can.length === 0) return "wait"
    return can.reduce((a, b) => (pick(priceOf(s, idOf(s, b)) ?? 0, priceOf(s, idOf(s, a)) ?? 0) ? b : a))
  }
}
test("choosing what the springs need goes much further than pressing whatever is lit", () => {
  const table = playChildren<string>({ name: "Ten visits", games: 24, start: (seed) => springs(seed), most: 4000, tricks: { "always the cheapest": priced((a, b) => a < b), "always the dearest": priced((a, b) => a > b) } })
  if (process.env["TABLE"]) console.log(childTable(table))
  thinkingPays(table, { by: 2, measure: "rewards" })
  hintDoesNotPlay(table, { below: 2, measure: "rewards" })
})

test("the fastest hands with no thought in them stay behind a child who thinks, at twice the pace and tapping all the while", () => {
  const far = (start: (seed: number) => Play<string>, child: "tapper" | "careful") => {
    let sum = 0
    for (let seed = 1; seed <= 12; seed++) {
      const play = start(seed)
      const choose = mindOf<string>(child, stream(seed, child))
      while (play.moves().length > 0) play.play(choose(play))
      sum += play.outcome().rewards
    }
    return sum / 12
  }
  const frantic = far((seed) => springs(seed, 1, true), "tapper")
  const careful = far((seed) => springs(seed), "careful")
  if (process.env["TABLE"]) console.log(`frantic ${frantic.toFixed(2)}, careful ${careful.toFixed(2)}`)
  assert.ok(careful - frantic >= 1, `${careful} ${frantic}`)
})

test("the fastest hands with no thought in them stay well behind a child who thinks two times in three, with the same friends", () => {
  // Twice the pace, three taps a second on the baths and the geysers too. The same friends and the same charms for both.
  const far = (start: (seed: number) => Play<string>, care: number) => {
    let sum = 0
    const games = 16
    for (let seed = 1; seed <= games; seed++) {
      const play = start(seed)
      const rng = stream(seed, "hand")
      const thinks = mindOf<string>("careful", rng)
      const presses = mindOf<string>("tapper", rng)
      while (play.moves().length > 0) play.play((rng.chance(care) ? thinks : presses)(play))
      sum += play.outcome().rewards
    }
    return sum / games
  }
  const frantic = far((seed) => springs(seed, 1, true, false), 0)
  const learning = far((seed) => springs(seed, HAND, false, false), 2 / 3)
  if (process.env["TABLE"]) console.log(`frantic ${frantic.toFixed(2)}, two times in three ${learning.toFixed(2)}`)
  assert.ok(learning - frantic >= 0.5, `${learning} ${frantic}`)
})

test("a line with nobody held up pays more, and one that is held up pays what it always did", () => {
  assert.equal(smoothPay([2, 0, 0, 0, 0], 2), 1)
  assert.equal(smoothPay([2, 2, 2, 2, 2], 2), 1 + SMOOTH_PAY)
  assert.ok(smoothPay([2, 0.5, 2, 0, 0], 0.7) < 1.6)
  const s = newState(4)
  s.run.lv = [20, 12, 6, 0, 0]
  s.run.ot = [4, 8, 4, 0, 0]
  const rt = rates(s)
  assert.ok(rt.smooth > 1 && rt.smooth <= 1 + SMOOTH_PAY)
  assert.equal(incomeNow(s, rt), rt.baths * rt.smooth)
  s.goals = []
  tick(s, 1, {}, rt)
  assert.ok(Math.abs(s.run.pearls / (rt.baths * rt.smooth) - 1) < 1e-9)
})

test("what the screen says comes in a second is what comes, the garden's pools with it", () => {
  const s = newState(4)
  s.mountain = 3
  s.run.lv = [20, 12, 0, 0, 0]
  s.run.ot = [4, 8, 0, 0, 0]
  s.run.wl[WINGS.findIndex((w) => w.kind === "pool")] = 50
  s.goals = []
  const rt = rates(s)
  assert.ok(rt.pools > 0)
  tick(s, 1, {}, rt)
  assert.ok(Math.abs(s.run.pearls / incomeNow(s, rt) - 1) < 1e-9, `${s.run.pearls} came, ${incomeNow(s, rt)} said`)
})

test("no purchase ever lowers the pay, whatever is bought and wherever", () => {
  let bought = 0
  for (const kind of ["careless", "middle", "careful"] as const) {
    for (const sessions of [1, 3, 8]) {
      const { state } = simulate(kind, { seed: 9, sessions })
      for (let from = 0; from < 30; from++) {
        const s = structuredClone(state)
        s.run.pearls = 1e300
        s.run.rush = s.run.hurry = 0
        for (let i = 0; i < 12; i++) {
          const list = purchases(s)
          const { id } = list[(from * 7 + i * 5) % list.length] as { id: BuyId }
          const before = incomeNow(s)
          if (!buy(s, id)) continue
          bought += 1
          assert.ok(incomeNow(s) >= before * (1 - 1e-9), `${kind}, visit ${sessions}: ${buyKey(id)} takes the pay from ${before} to ${incomeNow(s)}`)
        }
      }
    }
  }
  assert.ok(bought > 2000, `${bought}`)
})

test("every otter costs the same wherever it works, so the only question is where the dragons wait", () => {
  const s = newState(3)
  s.run.lv = [20, 12, 6, 3, 1]
  s.run.ot = [3, 6, 3, 9, 6]
  s.run.pearls = 1e15
  const prices = [0, 1, 2, 3, 4].map((station) => priceOf(s, { kind: "otter", station }))
  assert.equal(new Set(prices).size, 1)
  assert.ok(Math.abs(crewOf(s).crew - 3) < 1e-9)
  // Three too few at the fans: one there is worth far more than one at the pool.
  s.run.ot = [3, 6, 3, 6, 6]
  const before = rates(s)
  assert.equal(before.slowest, 3)
  const gain = (station: number) => {
    const copy = structuredClone(s)
    copy.run.ot[station] = (copy.run.ot[station] as number) + 1
    return rates(copy).flow - before.flow
  }
  assert.ok(gain(3) > gain(0) * 1.5, `${gain(3)} ${gain(0)}`)
})

test("a quick child never pays more for it, and a slow one is helped", () => {
  const next = (played: number) => {
    const s = newState(5)
    s.run.earned = earnedForScales(0, moveNeed(0))
    s.run.played = played
    assert.ok(move(s, moveChoices(s)[0]?.id ?? ""))
    return s.run.toll
  }
  assert.equal(next(200), next(1200))
  assert.ok(next(6000) < next(1200))
  assert.equal(helpAfter(HELP_AFTER), 1)
  assert.equal(helpAfter(HELP_AFTER + HELP_DOUBLES), 2)
})
