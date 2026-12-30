// The springs' economy: prices, the line's speed, earning, goals, visitors,
// crates, nests, away time with its cap and clock guards, and the move.

import assert from "node:assert/strict"
import { test } from "node:test"

import { advise, best } from "./advisor.ts"
import { AWAY_SECONDS, CHARM_MAX, CHARMS, charmChoices, earnedForScales, levelCost, MOUNTAIN_PAY, MOVE_GROW, MOVE_MIN_SCALES, moveNeed, NEST_MAX, nestRooms, otterCost, STATIONS, scalesFor } from "./economy.ts"
import { goalDone, goalText } from "./goals.ts"
import {
  awayEarnings,
  buy,
  canMove,
  collectAway,
  greet,
  incomeNow,
  makeWish,
  move,
  moveChoices,
  newState,
  openCrate,
  priceOf,
  purchases,
  rates,
  roomCount,
  setNest,
  startSession,
  type State,
  tick,
} from "./state.ts"

const HOUR = 3_600_000

/** A place a few minutes in: three stations, a crew at each. */
function busy(): State {
  const s = newState(7)
  s.run.lv = [20, 12, 4, 0, 0]
  s.run.ot = [6, 5, 4, 0, 0]
  s.run.pearls = 0
  s.life.goals = 3
  s.goals = []
  startSession(s)
  return s
}

test("a new place has the Soak Pool and nothing else, and nothing earns before an otter but taps", () => {
  const s = newState(1)
  assert.deepEqual(s.run.lv, [1, 0, 0, 0, 0])
  assert.equal(rates(s).flow, 0)
  tick(s, 10)
  assert.equal(s.run.pearls, 0)
  tick(s, 0.1, { taps: 4 })
  assert.equal(s.run.pearls, 1, "four taps wash one dragon, who pays one pearl")
})

test("the first goals teach the first steps, and their gifts come once", () => {
  const s = newState(1)
  assert.deepEqual(
    s.goals.map((g) => goalText(g)),
    ["Splash 20 times", "Hire an otter", "Open the Scrub Brushes"],
  )
  tick(s, 0.1, { taps: 20 })
  assert.ok(s.goals[0]?.done)
  const after = s.run.pearls
  tick(s, 0.1, { taps: 1 })
  assert.ok(s.run.pearls - after < 2, "a goal pays once")
})

test("prices grow with each level and each otter", () => {
  const soak = STATIONS[0] as (typeof STATIONS)[number]
  assert.ok(levelCost(soak, 2) > levelCost(soak, 1))
  assert.ok(otterCost(soak, 3) > otterCost(soak, 2))
  const s = newState(1)
  s.run.pearls = 1e6
  const first = priceOf(s, { kind: "level", station: 0 }) as number
  assert.ok(buy(s, { kind: "level", station: 0 }))
  assert.ok((priceOf(s, { kind: "level", station: 0 }) as number) > first)
})

test("stations open in order, and a geyser after the one before it", () => {
  const s = newState(1)
  assert.equal(priceOf(s, { kind: "open", station: 2 }), null)
  assert.equal(priceOf(s, { kind: "open", station: 1 }), STATIONS[1]?.open)
  assert.equal(priceOf(s, { kind: "geyser", geyser: 1 }), null)
  assert.ok((priceOf(s, { kind: "geyser", geyser: 0 }) ?? 0) > 0)
  assert.ok(purchases(s).every((p) => p.price > 0))
})

test("opening a station never slows the line, and every dragon then pays more", () => {
  const s = busy()
  s.run.pearls = 1e12
  for (let i = 3; i < 5; i++) {
    const before = rates(s)
    assert.ok(buy(s, { kind: "open", station: i }))
    const after = rates(s)
    assert.ok(after.flow >= before.flow * 0.999, `opening ${i} slowed the line`)
    assert.ok(after.perDragon > before.perDragon)
  }
})

test("every otter helps, and one at the station with the queue helps most", () => {
  const s = busy()
  s.run.pearls = 1e12
  const rt = rates(s)
  const gains = [0, 1, 2].map((i) => {
    const copy = structuredClone(s)
    buy(copy, { kind: "otter", station: i })
    return rates(copy).flow - rt.flow
  })
  for (const g of gains) assert.ok(g > 0)
  assert.equal(gains.indexOf(Math.max(...gains)), rt.slowest)
})

test("the place earns its rate; a rush doubles the baths and taps speed them up", () => {
  const s = busy()
  const rt = rates(s)
  const start = s.run.pearls
  tick(s, 1, {}, rt)
  assert.ok(Math.abs(s.run.pearls - start - rt.baths * rt.smooth) < rt.baths * 0.01 + 1e-9)
  s.run.rush = 5
  assert.ok(Math.abs(incomeNow(s, rt) - rt.baths * rt.smooth * 2) < 1e-6)
  s.run.rush = 0
  tick(s, 0.01, { taps: 5 })
  assert.ok(incomeNow(s) > rt.baths * rt.smooth)
})

test("a geyser fills, bursts, pays its lump and starts a rush", () => {
  const s = busy()
  s.run.gl = [1, 0, 0]
  s.run.gf = [0.99, 0, 0]
  const events = tick(s, 1)
  assert.ok(events.some((e) => e.kind === "burst"))
  assert.ok(s.run.rush > 0)
  // Taps fill it sooner.
  s.run.gf = [0, 0, 0]
  tick(s, 0.01, { geyserTaps: [5, 0, 0] })
  assert.ok((s.run.gf[0] as number) > 0.25)
})

test("a visitor waits at the gate until greeted, then gives a gift and joins the book", () => {
  const s = busy()
  s.visitorIn = 0.5
  const events = tick(s, 1)
  const v = events.find((e) => e.kind === "visitor")
  assert.ok(v && s.visitor)
  tick(s, 600)
  assert.ok(s.visitor, "a visitor never leaves unseen")
  const before = s.run.pearls
  const g = greet(s)
  assert.ok(g && g.pearls > 0 && g.first)
  assert.ok(s.run.pearls > before)
  assert.equal(s.visitor, null)
  assert.ok((s.book[g.species] ?? 0) >= 1)
})

test("a crate comes only when problems can be asked; a right answer opens it, any answer sends the next later", () => {
  const s = busy()
  s.crateIn = 1
  tick(s, 5, { crates: false })
  assert.equal(s.crate, false)
  tick(s, 5, { crates: true })
  assert.equal(s.crate, true)
  const before = s.run.pearls
  assert.equal(openCrate(s, false), 0)
  assert.equal(s.run.pearls, before)
  assert.equal(s.crate, false)
  assert.ok(s.crateIn >= 150)
  s.crate = true
  assert.ok(openCrate(s, true) > 0)
})

test("away time pays a good start to a visit, up to the cap, and never for a clock set back", () => {
  const s = busy()
  const rt = rates(s)
  const now = 2_000_000_000_000
  const one = awayEarnings(s, now - HOUR, now)
  assert.ok(one.pearls > rt.average * 200 && one.pearls < rt.average * AWAY_SECONDS, "the otters take turns: less than a visit's worth for an hour")
  const minute = awayEarnings(s, now - 90_000, now)
  assert.ok(minute.pearls <= rt.average * 90 + 1e-6, "never more than being there would bring")
  assert.equal(one.counted, 3600)
  // Far forward: no more than the cap.
  const far = awayEarnings(s, now - 1000 * HOUR, now)
  assert.equal(far.counted, rt.mults.awayHours * 3600)
  assert.ok(Math.abs(far.pearls - rt.average * AWAY_SECONDS) < 1)
  // Backwards, or nonsense: nothing, and nothing taken.
  assert.equal(awayEarnings(s, now + HOUR, now).pearls, 0)
  assert.equal(awayEarnings(s, 0, now).pearls, 0)
  assert.equal(awayEarnings(s, Number.NaN, now).pearls, 0)
  const before = s.run.pearls
  collectAway(s, awayEarnings(s, now + HOUR, now))
  assert.equal(s.run.pearls, before)
})

test("being away never loses anything: a long time away leaves everything where it was", () => {
  const s = busy()
  s.visitor = { species: "granny" }
  s.crate = true
  const snapshot = structuredClone(s.run)
  const away = awayEarnings(s, 1, 1 + 500 * HOUR)
  collectAway(s, away, 2)
  assert.deepEqual(s.run.lv, snapshot.lv)
  assert.deepEqual(s.run.ot, snapshot.ot)
  assert.ok(s.run.pearls >= snapshot.pearls)
  assert.ok(s.visitor, "the visitor still waits")
  assert.ok(s.crate, "the crate is still on the dock")
})

test("the move: scales grow with what this mountain earned, and the move keeps the book, scales and charms", () => {
  assert.equal(scalesFor(0, earnedForScales(0, MOVE_MIN_SCALES)), MOVE_MIN_SCALES)
  const s = busy()
  s.book["ember"] = 50
  s.run.earned = earnedForScales(s.mountain, 6)
  assert.ok(canMove(s))
  const choices = moveChoices(s)
  assert.ok(choices.some((c) => c.id === "soap"), "Golden Soap is offered at the first move")
  assert.equal(move(s, "nope"), false)
  assert.ok(move(s, "soap"))
  assert.equal(s.mountain, 1)
  assert.equal(s.scales, 6)
  assert.equal(s.charms["soap"], 1)
  assert.deepEqual(s.run.lv, [1, 0, 0, 0, 0])
  assert.equal(s.run.ot[0], 1, "one otter comes along")
  assert.equal(s.book["ember"], 50)
  assert.equal(roomCount(s), 1)
  assert.ok(rates({ ...s, run: { ...s.run, ot: [1, 0, 0, 0, 0] } }).average > rates({ ...newState(1), run: { ...s.run, ot: [1, 0, 0, 0, 0] } }).average, "scales and the charm make the new place pay more")
})

test("a move cannot be made before three scales", () => {
  const s = busy()
  s.run.earned = earnedForScales(s.mountain, MOVE_MIN_SCALES) * 0.9
  assert.equal(canMove(s), false)
  assert.equal(move(s, "soap"), false)
})

test("charms stop at their most, and the offer runs out only when every charm is full", () => {
  const taken: Record<string, number> = {}
  for (const c of CHARMS) taken[c.id] = CHARM_MAX
  assert.deepEqual(charmChoices(9, taken), [])
  taken["rush"] = 1
  assert.deepEqual(
    charmChoices(9, taken).map((c) => c.id),
    ["rush"],
  )
  const s = busy()
  s.charms = taken
  s.run.earned = earnedForScales(s.mountain, 10)
  assert.ok(move(s, "rush"))
  for (const c of CHARMS) taken[c.id] = CHARM_MAX
  s.charms = taken
  s.run.earned = earnedForScales(s.mountain, moveNeed(s.mountain), s.run.toll)
  assert.ok(move(s, ""), "with every charm full the move is made without one")
})

test("a later move asks many times the scales held, and the new mountain pays that much more to make up for it", () => {
  const s = busy()
  s.run.earned = earnedForScales(s.mountain, MOVE_MIN_SCALES)
  assert.ok(move(s, "soap"))
  const need = moveNeed(s.mountain)
  assert.equal(need, 3 * MOVE_GROW)
  s.run.earned = earnedForScales(s.mountain, need - 1, s.run.toll)
  assert.equal(canMove(s), false, "a mountain is a place to live in for a while")
  s.run.earned = earnedForScales(s.mountain, need, s.run.toll)
  assert.ok(canMove(s))
  const before = rates(s).mults.all
  assert.ok(move(s, moveChoices(s)[0]?.id ?? ""))
  assert.ok(rates(s).mults.all >= before * MOUNTAIN_PAY, "the next mountain is richer")
})

test("nests: rooms come with moves, a friend must be met, and lives in one nest at a time", () => {
  assert.equal(nestRooms(0, 0), 0)
  assert.equal(nestRooms(2, 0), 2)
  assert.equal(nestRooms(50, 3), NEST_MAX)
  const s = busy()
  s.mountain = 2
  assert.equal(setNest(s, 0, "moss"), false, "not met yet")
  s.book["moss"] = 3
  assert.ok(setNest(s, 0, "moss"))
  const before = rates(s).mults.otters
  assert.ok(setNest(s, 1, "moss"))
  assert.deepEqual(s.nests, ["", "moss"])
  assert.equal(rates(s).mults.otters, before)
  assert.equal(setNest(s, 5, "moss"), false)
})

test("a mix of friends does more than friends who all help in one way, and a second of a kind still helps", () => {
  const s = busy()
  s.mountain = 6
  for (const id of ["golden", "cloud", "rainbow", "moss", "prince"]) s.book[id] = 3
  const pay = (...nests: string[]) => rates({ ...s, nests }).average
  assert.ok(pay("golden", "cloud") > pay("golden"))
  assert.ok(pay("golden", "moss") > pay("golden", "cloud"))
  assert.ok(pay("rainbow", "prince") > pay("rainbow", "golden"))
})

test("the advisor names a purchase that pays, and every goal can be met", () => {
  const s = busy()
  s.run.pearls = 1e6
  const top = best(s)
  assert.ok(top && top.gain > 0)
  assert.ok(advise(s).length >= 5)
  for (const g of s.goals) assert.equal(typeof goalDone(s, g), "boolean")
})

test("goals come in many kinds, each said in a few words, and each can be met where it is given", () => {
  const kinds = new Set<string>()
  for (let m = 0; m <= 20; m++) {
    for (let seed = 1; seed <= 12; seed++) {
      const s = newState(seed * 77)
      s.mountain = m
      s.life.goals = seed * 3
      s.run.lv = [38, 24, 9, 4, 0]
      s.run.ot = [9, 8, 7, 6, 0]
      s.run.gl = [2, 0, 0]
      s.run.wl = s.run.wl.map((_, w) => (w + 2 <= m && seed % 2 ? 4 : 0))
      s.wish = seed % 3 === 0
      s.goals = []
      startSession(s)
      assert.equal(s.goals.length, 3)
      for (const g of s.goals) {
        kinds.add(g.kind)
        assert.ok(goalText(g).length <= 26, goalText(g))
        assert.equal(goalDone(s, g), false, `${g.kind} is met before it is begun`)
      }
    }
  }
  assert.ok(kinds.size >= 14, [...kinds].join(", "))
})

test("a wish that steps over a postcard still brings it", () => {
  const s = newState(4)
  s.mountain = 10
  s.book["golden"] = 12
  s.wish = true
  const w = makeWish(s)
  assert.ok(w?.kind === "sparkle" && w.species === "golden" && w.card?.id === "golden-3", JSON.stringify(w))
})

test("time on a mountain is counted only until the springs could move on", () => {
  const s = busy()
  s.run.earned = 0
  tick(s, 10)
  assert.equal(s.run.played, 10)
  s.run.earned = earnedForScales(0, 6)
  tick(s, 500)
  assert.equal(s.run.played, 10)
})

test("a charm is still felt three mountains later: prices take in only part of it", () => {
  const go = (charm: boolean) => {
    const s = newState(9)
    for (let m = 0; m < 4; m++) {
      s.run.earned = earnedForScales(s.mountain, moveNeed(s.mountain), s.run.toll)
      const choices = moveChoices(s)
      assert.ok(move(s, choices[0]?.id ?? ""))
      s.charms = charm ? { soap: 1 } : {}
      s.run.played = 1150
    }
    s.run.lv = [30, 20, 10, 5, 0]
    s.run.ot = [9, 9, 9, 9, 0]
    return rates(s).average / (priceOf(s, { kind: "level", station: 0 }) as number)
  }
  assert.ok(go(true) > go(false) * 1.1, `${go(true) / go(false)}`)
})
