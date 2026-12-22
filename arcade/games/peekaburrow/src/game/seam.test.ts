// The seam with the kit, against a fake Arcade: the save, rounds, offers in
// each outcome, the village, and the looks' shop, in each of the
// four ways an adult can set points and problems.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Arcade, ArcadeEvents, Json, LoadResult, ProblemResult, SpendResult, StoreResult } from "../../../../kit/src/index.ts"
import { gardenOf } from "../core/garden.ts"
import { type Hill, HILLS, MOON_HILLS } from "../core/hills.ts"
import type { Pic } from "../core/pictures.ts"
import { emptySave, type Ref, type SaveData } from "../save.ts"
import { GIFT_ORDER, SKUS } from "../wardrobe.ts"
import { PARCEL_EVERY, PARCEL_FLOWERS, Seam } from "./seam.ts"

type Call = { method: string; input: unknown }

/** An Arcade that records what it was asked and answers as told. */
function fakeArcade(options: { wallet?: boolean; problems?: boolean; saves?: boolean; balance?: number } = {}) {
  const calls: Call[] = []
  const listeners = new Map<string, ((data: unknown) => void)[]>()
  const state = {
    over: false,
    grace: false,
    balance: options.wallet === false ? null : (options.balance ?? 1000),
    problems: options.problems ?? true,
    saves: options.saves ?? true,
    owned: null as string[] | null,
  }
  const prices: Record<string, number> = {}
  for (const sku of SKUS) prices[sku] = 100
  const answers = { load: [] as LoadResult[], store: [] as StoreResult[], spend: [] as SpendResult[], ask: [] as (ProblemResult | Error)[] }
  let revision = 0
  const arcade: Arcade = {
    game: "peekaburrow",
    settings: { sound: false, reducedMotion: false, scheme: "dark", locale: "en-US", safeArea: { top: 0, right: 0, bottom: 0, left: 0 }, stress: false, hostClock: true },
    avatar: null,
    get clock() {
      return { remaining: 100, rate: 1, grace: state.grace }
    },
    paused: false,
    get over() {
      return state.over
    },
    on<K extends keyof ArcadeEvents>(event: K, listener: (data: ArcadeEvents[K]) => void) {
      const list = listeners.get(event) ?? []
      list.push(listener as (data: unknown) => void)
      listeners.set(event, list)
      return () => {}
    },
    round: {
      begin: () => calls.push({ method: "round.begin", input: null }),
      end: (score) => calls.push({ method: "round.end", input: score }),
    },
    problems: {
      get available() {
        return state.problems && !state.over
      },
      remaining: null,
      ask: async (reason) => {
        calls.push({ method: "problem.ask", input: reason })
        const answer = answers.ask.shift() ?? { outcome: "correct", secondsAdded: 30 }
        if (answer instanceof Error) throw answer
        return answer
      },
    },
    wallet: {
      get balance() {
        return state.balance
      },
      price: (sku) => (state.balance === null ? null : (prices[sku] ?? null)),
      get owned() {
        return state.owned ?? []
      },
      get ownedKnown() {
        return state.owned !== null
      },
      spend: async (sku) => {
        calls.push({ method: "wallet.spend", input: sku })
        const answer = answers.spend.shift() ?? ({ ok: true, balance: (state.balance ?? 0) - (prices[sku] ?? 0) } as SpendResult)
        if (answer.ok) {
          state.balance = answer.balance
          if (state.owned && !state.owned.includes(sku)) state.owned.push(sku)
        }
        return answer
      },
      award: async () => ({ ok: false, code: "unavailable" }),
    },
    saves: {
      get available() {
        return state.saves
      },
      load: async () => {
        calls.push({ method: "save.load", input: null })
        return answers.load.shift() ?? { ok: true, save: null }
      },
      store: async (data: Json, base: number) => {
        calls.push({ method: "save.store", input: { data: JSON.parse(JSON.stringify(data)), base } })
        const answer = answers.store.shift()
        if (answer) {
          if (answer.ok) revision = answer.revision
          return answer
        }
        revision += 1
        return { ok: true, revision }
      },
    },
    report: (name, fields) => calls.push({ method: "report", input: { name, ...fields } }),
    rooms: { scopes: [], join: async () => null },
    end: (reason) => calls.push({ method: "end", input: reason }),
    loop: () => () => {},
    audio: () => null,
  }
  const of = (method: string) => calls.filter((c) => c.method === method)
  return { arcade, calls, of, state, answers }
}

async function ready(options: Parameters<typeof fakeArcade>[0] = {}) {
  const fake = fakeArcade(options)
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  return { ...fake, seam }
}

const hill = (n: number) => HILLS[n - 1] as Hill
const mole: Pic = { set: "folk", i: 0, tone: 0 }
const lastStored = (of: (m: string) => Call[]) => (of("save.store").at(-1)?.input as { data: SaveData } | undefined)?.data

/** Silence the logs a test means to cause, and count them. */
async function quietly<T>(run: () => Promise<T>): Promise<{ value: T; logged: number }> {
  const before = { error: console.error, warn: console.warn }
  let logged = 0
  console.error = () => {
    logged += 1
  }
  console.warn = () => {
    logged += 1
  }
  try {
    return { value: await run(), logged }
  } finally {
    console.error = before.error
    console.warn = before.warn
  }
}

// ─── The save ────────────────────────────────────────────────────────────────

test("a save from the host is read and merged in, looks and all", async () => {
  const fake = fakeArcade()
  const old = emptySave()
  old.day[0] = 3
  old.village[2] = 30
  old.doors = "oak"
  fake.answers.load.push({ ok: true, save: { data: old as unknown as Json, revision: 4 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  assert.equal(await seam.load(), true)
  assert.equal(seam.save.day[0], 3)
  assert.equal(seam.save.village[2], 30)
  assert.equal(seam.save.doors, "oak")
  await seam.store()
  assert.equal((fake.of("save.store")[0]?.input as { base: number } | undefined)?.base, 4)
})

test("nothing is stored before the load answers", async () => {
  const fake = fakeArcade()
  let release: (r: LoadResult) => void = () => {}
  fake.arcade.saves.load = () => new Promise<LoadResult>((resolve) => (release = resolve))
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  const loading = seam.load()
  const storing = seam.store()
  await Promise.resolve()
  assert.equal(fake.of("save.store").length, 0)
  release({ ok: true, save: null })
  await loading
  await storing
  assert.equal(fake.of("save.store").length, 1)
})

test("a stale store merges the other device's save and tries again", async () => {
  const { seam, answers, of } = await ready()
  const theirs = emptySave()
  theirs.day[1] = 2
  answers.store.push({ ok: false, code: "stale", save: { data: theirs as unknown as Json, revision: 7 } })
  seam.save.day[0] = 3
  await seam.store()
  const stored = of("save.store")
  assert.equal(stored.length, 2)
  assert.deepEqual(lastStored(of)?.day.slice(0, 2), [3, 2])
  assert.equal((stored[1]?.input as { base: number } | undefined)?.base, 7)
})

test("with saves off nothing is stored and play goes on", async () => {
  const { seam, of } = await ready({ saves: false })
  seam.beginRound()
  seam.finishHill(hill(1), 3, 0)
  await seam.settled()
  assert.equal(of("save.store").length, 0)
  assert.equal(of("save.load").length, 0)
  assert.deepEqual(of("round.end").map((c) => c.input), [3])
})

test("a hill in progress is kept in the save, and a finished one is cleared", async () => {
  const { seam, of } = await ready()
  const walk = { mode: "walk", seed: 9, stage: 2, pairs: 27, lanterns: 3, was: 27 } as const
  const kept = (ref: Ref) => ({ ref, game: { at: [] } as never, mind: null })
  seam.save.walk.best = 27
  seam.reached(30)
  seam.keep(kept(walk))
  // Another hill, and a hill left: neither costs the walk, nor what it reached.
  seam.keep(kept({ mode: "hill", index: 3, moon: false, seed: 1 }))
  seam.leave()
  seam.finishHill(hill(4), 2, 1)
  seam.forget({ mode: "hill", index: 3, moon: false, seed: 7 })
  await seam.settled()
  assert.deepEqual(lastStored(of)?.kept.map((k) => k.ref.mode), ["walk"])
  assert.equal(lastStored(of)?.walk.best, 30)
  seam.beginRound()
  assert.equal(seam.finishWalk(31, walk.was).best, true)
  seam.forget(walk)
  await seam.settled()
  assert.deepEqual(lastStored(of)?.kept, [])
})

// ─── Rounds and the village ──────────────────────────────────────────────────

test("a hill is one round: begun once, ended with its daisies, reported; only new daisies count", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.beginRound()
  assert.equal(seam.finishHill(hill(5), 2, 4).more, 2)
  assert.equal(seam.finishHill(hill(5), 3, 0).more, 1)
  assert.equal(seam.finishHill(hill(5), 1, 9).more, 0)
  assert.equal(seam.save.day[4], 3)
  assert.equal(of("round.begin").length, 1)
  assert.deepEqual(of("round.end").map((c) => c.input), [2])
  assert.deepEqual(of("report")[0]?.input, { name: "hill-finished", hill: 5, moon: "no", daisies: 2, slips: 4 })
  seam.finishHill(MOON_HILLS[4] as Hill, 2, 3)
  assert.equal(seam.save.moon[4], 2)
})

test("a match helps a family: its own for one of the folk, the hill's host for a thing", async () => {
  const { seam } = await ready()
  const first = seam.matched(mole, 9, 1)
  assert.deepEqual({ ...first, errands: first.errands.length }, { family: 0, tier: 1, rose: true, fresh: true, errands: 0 })
  assert.deepEqual([seam.matched(mole, 9, 1).rose, seam.matched(mole, 9, 1).fresh], [false, false])
  assert.equal(seam.matched({ set: "socks", i: 4, tone: 2 }, 9, 1).family, 9)
  assert.equal(seam.save.village[9], 1)
  assert.equal(seam.visit.moved, 2)
  assert.equal(seam.visit.pictures, 2)
})

test("errands met plant a flower at once and make way when the hill ends", async () => {
  const { seam } = await ready()
  const met = seam.matched(mole, 0, 2).errands
  assert.deepEqual(met.map((e) => e.k), ["streak"])
  assert.equal(seam.save.flowers, 1)
  assert.equal(seam.matched(mole, 0, 3).errands.length, 0, "once")
  assert.equal(seam.save.errands[1]?.k, "streak")
  seam.finishHill(hill(1), 3, 1)
  assert.equal(seam.save.errands[1]?.have, 0)
  assert.equal(new Set(seam.save.errands.map((e) => e.k)).size, 3)
})

test("a walk is one round over many hills, ended with its pairs; a best passed on the way still counts as new", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.walkOn(4, false)
  seam.walkOn(10, true)
  assert.equal(seam.save.walk.best, 10)
  assert.equal(seam.finishWalk(10, 0).best, true)
  seam.beginRound()
  assert.equal(seam.finishWalk(9, 10).best, false)
  assert.deepEqual(of("round.end").map((c) => c.input), [10, 9])
})

test("a match with a friend: won, lost and tied are kept, and the first win is told", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  assert.deepEqual({ ...seam.finishMatch("dabble", "small", 4, 2), errands: 0 }, { result: "won", first: true, errands: 0 })
  assert.equal(seam.finishMatch("dabble", "large", 9, 6).first, false)
  assert.equal(seam.finishMatch("dabble", "small", 3, 3).result, "tied")
  assert.equal(seam.finishMatch("dabble", "small", 1, 5).result, "lost")
  assert.deepEqual(seam.save.friends["dabble"], { w: 2, l: 1, y: 5 })
  assert.deepEqual(of("round.end").map((c) => c.input), [4])
  assert.deepEqual(of("report").at(-1)?.input, { name: "match", friend: "dabble", result: "lost" })
})

test("today's hill plants a flower the first time of the day only", async () => {
  const { seam } = await ready()
  assert.equal(seam.finishDaily("2027-04-01", 3, 2).first, true)
  assert.equal(seam.finishDaily("2027-04-01", 2, 5).first, false)
  assert.equal(seam.save.flowers, 1)
  assert.equal(seam.save.daily.days, 1)
})

test("things for the gardens come with flowers; one set out is kept, and the family that loves it says so", async () => {
  const { seam, of } = await ready()
  assert.equal(seam.setOut(13, 0), null, "nothing yet")
  seam.save.flowers = 30
  assert.equal(seam.setOut(13, 0), null, "no one lives there yet")
  seam.save.village[13] = 1
  seam.save.village[0] = 1
  assert.equal(seam.setOut(0, 0), "set")
  assert.equal(seam.setOut(13, 0), "loved", "the turtles, and the bench")
  assert.deepEqual([gardenOf(seam.save.garden, 0), gardenOf(seam.save.garden, 13)], [[null, null], [0, null]], "there is one of each")
  assert.equal(seam.setOut(13, 0), "taken")
  seam.setOut(13, 3)
  await seam.settled()
  assert.deepEqual(gardenOf(lastStored(of)?.garden ?? [], 13), [3, null])
  seam.sawThings()
  assert.equal(seam.save.things, seam.things)
})

test("leaving ends the round with nothing and keeps what was matched", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.matched(mole, 0, 1)
  seam.leave()
  assert.deepEqual(of("round.end").map((c) => c.input), [0])
  assert.equal(seam.save.village[0], 1)
})

test("after time is up no round begins and nothing is reported", async () => {
  const { seam, of, state } = await ready()
  state.over = true
  seam.beginRound()
  seam.finishHill(hill(1), 3, 0)
  assert.equal(of("round.begin").length, 0)
  assert.equal(of("report").length, 0)
  assert.equal(seam.offerParcel(), null)
})

// ─── Offers ──────────────────────────────────────────────────────────────────

const win = (seam: Seam, n = 1) => {
  seam.beginRound()
  seam.finishHill(hill(n), 3, 1)
  return seam.offerParcel()
}

test(`a parcel comes after every ${PARCEL_EVERY} hills, and only then`, async () => {
  const { seam } = await ready()
  const offers: (string | null)[] = []
  for (let i = 0; i < PARCEL_EVERY * 2; i++) offers.push(win(seam, i + 1))
  assert.deepEqual(offers, [null, null, "chest", null, null, "chest"])
})

test("no offer with problems off, in grace, or after time is up", async () => {
  for (const setup of ["off", "grace", "over"] as const) {
    const { seam, state } = await ready({ problems: setup !== "off" })
    if (setup === "grace") state.grace = true
    for (let i = 0; i < PARCEL_EVERY - 1; i++) win(seam, i + 1)
    if (setup === "over") state.over = true
    assert.equal(win(seam, PARCEL_EVERY), null, setup)
    assert.equal(seam.canRelight(false), false, setup)
    assert.equal(await seam.ask("revive"), null, setup)
  }
})

test("a parcel solved gives the next look, put up at once, and says time was added", async () => {
  const { seam, of } = await ready()
  for (let i = 0; i < PARCEL_EVERY; i++) win(seam, i + 1)
  const answer = await seam.ask("chest")
  assert.equal(answer?.outcome, "correct")
  assert.equal(answer?.secondsAdded, 30)
  assert.ok(answer?.gift)
  assert.equal(seam.pending, null)
  assert.ok(seam.save.gifts.includes(`${answer.gift.shelf}:${answer.gift.id}`))
  assert.equal(seam.wearing(answer.gift.shelf), answer.gift.id)
  assert.deepEqual(of("report").at(-1)?.input, { name: "offer", reason: "chest", outcome: "correct" })
})

test("a parcel with every look given plants flowers", async () => {
  const { seam } = await ready()
  seam.save.gifts.push(...GIFT_ORDER)
  for (let i = 0; i < PARCEL_EVERY; i++) win(seam, i + 1)
  const before = seam.save.flowers
  const answer = await seam.ask("chest")
  assert.equal(answer?.gift, null)
  assert.equal(answer?.flowers, PARCEL_FLOWERS)
  assert.equal(seam.save.flowers, before + PARCEL_FLOWERS)
})

test("a parcel missed is spent with no gift; declined or unavailable it stays on offer", async () => {
  const { seam, answers, of } = await ready()
  for (let i = 0; i < PARCEL_EVERY; i++) win(seam, i + 1)
  answers.ask.push({ outcome: "declined", secondsAdded: 0 })
  assert.equal((await seam.ask("chest"))?.outcome, "declined")
  assert.equal(seam.pending, "chest")
  answers.ask.push({ outcome: "unavailable", secondsAdded: 0 })
  assert.equal((await seam.ask("chest"))?.outcome, "unavailable")
  assert.equal(seam.pending, "chest")
  answers.ask.push({ outcome: "incorrect", secondsAdded: 20 })
  const missed = await seam.ask("chest")
  assert.equal(missed?.outcome, "incorrect")
  assert.equal(missed?.secondsAdded, 20)
  assert.equal(missed?.gift, null)
  assert.equal(seam.pending, null)
  assert.equal(await seam.ask("chest"), null, "a spent parcel is not asked again")
  assert.deepEqual(
    of("report").filter((c) => (c.input as { name: string }).name === "offer").map((c) => (c.input as { outcome: string }).outcome),
    ["declined", "incorrect"],
    "unavailable is not reported",
  )
})

test("lanterns are lit again once a walk, and every outcome comes back", async () => {
  const { seam, answers } = await ready()
  assert.equal(seam.canRelight(false), true)
  assert.equal(seam.canRelight(true), false)
  for (const outcome of ["correct", "incorrect", "declined", "unavailable"] as const) {
    answers.ask.push({ outcome, secondsAdded: outcome === "correct" ? 30 : 0 })
    const answer = await seam.ask("revive")
    assert.equal(answer?.outcome, outcome)
    assert.equal(answer?.secondsAdded, outcome === "correct" ? 30 : 0)
  }
})

test("a problem that throws is logged and read as unavailable", async () => {
  const { seam, answers } = await ready()
  answers.ask.push(new Error("the host went away"))
  const { value, logged } = await quietly(() => seam.ask("revive"))
  assert.equal(value?.outcome, "unavailable")
  assert.equal(logged, 1)
})

// ─── The shop ────────────────────────────────────────────────────────────────

test("a price shows only where it can be paid; a buy spends through the host and puts it up", async () => {
  const { seam, of, state } = await ready({ balance: 150 })
  state.owned = []
  const oak = seam.shop("doors").find((e) => e.item.id === "oak")
  assert.equal(seam.shop("doors").find((e) => e.item.id === "painted")?.action, "wear")
  assert.equal(oak?.price, 100)
  assert.equal(oak?.action, "buy")
  assert.equal(await seam.buy("doors", "oak"), "bought")
  assert.deepEqual(of("wallet.spend").map((c) => c.input), ["doors-oak"])
  assert.equal(seam.wearing("doors"), "oak")
  assert.equal(seam.shop("doors").find((e) => e.item.id === "gold")?.action, null, "50 points left: a price, not a buy")
})

test("the host's record of what was bought wins over the save", async () => {
  const { seam, state } = await ready()
  seam.save.own.push("doors-gold")
  state.owned = []
  assert.equal(seam.shop("doors").find((e) => e.item.id === "gold")?.have, false)
  state.owned = ["doors-gold"]
  assert.equal(seam.shop("doors").find((e) => e.item.id === "gold")?.have, true)
})

test("where the host keeps no record, a buy is stored until kept, and no spend is offered meanwhile", async () => {
  const { seam, answers, of } = await ready()
  answers.store.push({ ok: false, code: "unavailable" }, { ok: false, code: "unavailable" })
  const { value } = await quietly(async () => {
    const bought = await seam.buy("hill", "snow")
    assert.equal(seam.shop("hill").every((e) => e.action !== "buy"), true, "no spend while a purchase is unkept")
    await seam.settled()
    return bought
  })
  assert.equal(value, "bought")
  assert.ok(of("save.store").length >= 3)
  assert.ok(lastStored(of)?.own.includes("hill-snow"))
  assert.equal(seam.shop("hill").some((e) => e.action === "buy"), true)
})

test("with the wallet off there are no prices and no buying; play still earns everything", async () => {
  const { seam, of } = await ready({ wallet: false })
  for (const shelf of ["doors", "hill", "welcome"] as const) assert.ok(seam.shop(shelf).every((e) => e.price === null && e.action !== "buy"))
  assert.equal(await seam.buy("doors", "oak"), null)
  assert.equal(of("wallet.spend").length, 0)
  seam.save.day.fill(3)
  assert.equal(seam.wear("doors", "oak"), true)
})

test("a declined spend changes nothing; wearing something not had is refused", async () => {
  const { seam, answers } = await ready()
  answers.spend.push({ ok: false, code: "declined" })
  assert.equal(await seam.buy("welcome", "stars"), "declined")
  assert.equal(seam.wearing("welcome"), "petals")
  assert.deepEqual(seam.save.own, [])
  assert.equal(seam.wear("doors", "gold"), false)
  assert.equal(seam.wear("doors", "nothing"), false)
  seam.save.doors = "gold"
  assert.equal(seam.wearing("doors"), "painted", "a look no longer had falls back")
})

// ─── All four settings ───────────────────────────────────────────────────────

for (const wallet of [true, false]) {
  for (const problems of [true, false]) {
    test(`a session plays whole with points ${wallet ? "on" : "off"} and problems ${problems ? "on" : "off"}`, async () => {
      const { seam, of, state } = await ready({ wallet, problems })
      state.owned = wallet ? [] : null
      const offers: (string | null)[] = []
      for (let i = 0; i < 6; i++) offers.push(win(seam, i + 1))
      assert.deepEqual(offers.filter(Boolean).length, problems ? 2 : 0)
      if (problems) assert.equal((await seam.ask("chest"))?.outcome, "correct")
      else assert.equal(await seam.ask("chest"), null)
      assert.equal(seam.canRelight(false), problems)
      seam.beginRound()
      seam.finishWalk(20, 0)
      assert.equal(seam.shop("welcome").some((e) => e.price !== null), wallet)
      if (wallet) assert.equal(await seam.buy("welcome", "stars"), "bought")
      await seam.settled()
      assert.equal(of("round.begin").length, of("round.end").length)
      assert.equal(of("problem.ask").length, problems ? 1 : 0)
      assert.equal(of("wallet.spend").length, wallet ? 1 : 0)
      assert.equal(seam.save.day[5], 3, "play is kept either way")
    })
  }
}
