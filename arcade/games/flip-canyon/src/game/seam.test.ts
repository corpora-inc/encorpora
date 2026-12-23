// The seam with the kit, against a fake Arcade: the store, rounds, offers and
// the shop, in every configuration an adult can choose.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Arcade, ArcadeEvents, Json, LoadResult, ProblemResult, SpendResult, StoreResult } from "../../../../kit/src/index.ts"
import { jsonBytes } from "../../../../kit/src/contract.ts"
import { wildLevel } from "../wild.ts"
import { LEVELS, type LevelRef } from "../levels.ts"
import { emptySave, readSave } from "../save.ts"
import { PHYSICS_VERSION } from "../sim/tape.ts"
import type { Finish } from "./play.ts"
import { readPeer, RoomPacer, roomScope, Seam } from "./seam.ts"
import { DECALS, PAINTS, WHEELS } from "./theme.ts"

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
    /** The host's record of bought skus, or `null` when it cannot say. */
    owned: null as string[] | null,
  }
  const prices: Record<string, number> = {}
  for (const p of [...PAINTS, ...WHEELS]) if (p.sku) prices[p.sku] = 100
  const answers = {
    load: [] as (LoadResult | Promise<LoadResult>)[],
    store: [] as StoreResult[],
    spend: [] as (SpendResult | Promise<SpendResult>)[],
    ask: [] as (ProblemResult | Promise<ProblemResult>)[],
  }
  let revision = 0
  const arcade: Arcade = {
    game: "flip-canyon",
    settings: { sound: false, reducedMotion: false, scheme: "dark", locale: "en-US", safeArea: { top: 0, right: 0, bottom: 0, left: 0 }, stress: false, hostClock: false },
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
        return answers.ask.shift() ?? { outcome: "correct", secondsAdded: 30 }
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
        const answer = await (answers.spend.shift() ?? ({ ok: true, balance: (state.balance ?? 0) - (prices[sku] ?? 0) } as SpendResult))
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
        assert.ok(jsonBytes(data) !== null, "the host takes plain JSON only")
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
  const fire = <K extends keyof ArcadeEvents>(event: K, data: ArcadeEvents[K]) => {
    for (const listener of listeners.get(event) ?? []) listener(data)
  }
  const of = (method: string) => calls.filter((c) => c.method === method)
  return { arcade, calls, of, state, answers, fire }
}

/** Waits that resolve at once, counted. */
function instantWaits() {
  const waited: number[] = []
  const wait = (ms: number) => {
    waited.push(ms)
    return Promise.resolve()
  }
  return { waited, wait }
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve))

async function ready(options: Parameters<typeof fakeArcade>[0] = {}) {
  const fake = fakeArcade(options)
  const waits = instantWaits()
  const seam = new Seam(fake.arcade, { wait: waits.wait })
  await seam.load()
  return { ...fake, seam, waits }
}

const level = (n: number) => LEVELS[n - 1] as LevelRef
const finishIn = (seconds: number, more: Partial<Finish> = {}): Finish => ({
  ticks: Math.round(seconds * 120),
  tape: [10, 1, 10, 0],
  attempts: 1,
  flips: 0,
  perfects: 0,
  bestAir: 0,
  startBoost: 0,
  ...more,
})

/** Stars on every level, as many as `each`. */
function starred(seam: Seam, each: number, levels = LEVELS.length) {
  for (let i = 0; i < levels; i++) seam.save.lv[String(i)] = { s: each, t: 3000, tv: PHYSICS_VERSION }
}

const look = { car: "scout", paint: "tomato", wheels: "classic", decal: "none" }

// ─── 1. The game is whole with points or problems turned off ─────────────────

const CONFIGS = [
  { wallet: true, problems: true },
  { wallet: true, problems: false },
  { wallet: false, problems: true },
  { wallet: false, problems: false },
] as const

for (const config of CONFIGS) {
  const name = `wallet ${config.wallet ? "on" : "off"}, problems ${config.problems ? "on" : "off"}`

  test(`${name}: every paint, wheel set and sticker is earned by play alone`, async () => {
    const { seam } = await ready({ ...config, balance: 0 })
    const all = () => {
      const shop = seam.shop()
      return [...shop.paints, ...shop.wheels, ...shop.stickers]
    }
    const wild = PAINTS.filter((p) => p.wilds !== undefined).length
    assert.equal(all().length, PAINTS.length - wild + 1 + WHEELS.length + DECALS.length, "of the wild canyons' paints, the next one")
    for (const item of all()) {
      assert.ok(item.have || item.earn !== null, `${item.id} shows what play earns it`)
    }
    // Everything a child can earn: three stars everywhere, plenty of stunts and wild canyons.
    starred(seam, 3)
    seam.save.stunts = 500
    seam.save.wild = 5000
    seam.save.wildStars = 5000
    assert.equal(all().length, PAINTS.length + WHEELS.length + DECALS.length)
    for (const item of all()) assert.ok(item.have, `${item.id} is earned by play`)
    for (const item of all()) assert.equal(item.action, "choose", `${item.id} can be chosen`)
  })

  test(`${name}: nothing is greyed forever; what is not yet earned is in reach`, async () => {
    const { seam } = await ready({ ...config, balance: 0 })
    const maxStars = LEVELS.length * 3
    for (const item of [...seam.shop().paints, ...seam.shop().wheels, ...seam.shop().stickers]) {
      if (item.have) continue
      const earn = item.earn
      assert.ok(earn, `${item.id} has a way to earn it`)
      if ("stars" in earn) assert.ok(earn.stars <= maxStars, `${item.id}: ${earn.stars} stars can be earned`)
      if ("levels" in earn) assert.ok(earn.levels <= LEVELS.length, `${item.id}: ${earn.levels} levels exist`)
      if ("stunts" in earn) assert.ok(earn.stunts > 0)
    }
  })
}

test("with no wallet there are no prices and no purchases", async () => {
  const { seam } = await ready({ wallet: false })
  for (const item of [...seam.shop().paints, ...seam.shop().wheels]) {
    assert.equal(item.price, null, item.id)
    assert.notEqual(item.action, "buy", item.id)
  }
})

test("points buy an item sooner: an unearned paint with the host's price can be bought", async () => {
  const { seam, of } = await ready({ balance: 500 })
  const grape = seam.shop().paints.find((p) => p.id === "grape")
  assert.equal(grape?.have, false)
  assert.equal(grape?.price, 100)
  assert.equal(grape?.action, "buy")
  assert.equal(await seam.buy("paint", "grape"), "bought")
  assert.deepEqual(
    of("wallet.spend").map((c) => c.input),
    ["paint-grape"],
  )
  assert.equal(seam.currentPaint().id, "grape", "and it is chosen")
  assert.equal(seam.shop().paints.find((p) => p.id === "grape")?.have, true)
})

test("stickers are never sold; a chest gives one sooner", async () => {
  const { seam } = await ready()
  for (const sticker of seam.shop().stickers) assert.equal(sticker.price, null)
})

// ─── 2. A purchase is never lost ─────────────────────────────────────────────

test("after a spend the save is stored until it is kept", async () => {
  const { seam, answers, of, waits } = await ready()
  answers.store.push({ ok: false, code: "unavailable" }, { ok: false, code: "unavailable" })
  assert.equal(await seam.buy("paint", "lime"), "bought")
  await seam.settled()
  const stores = of("save.store")
  assert.equal(stores.length, 3, "two failures, then kept")
  for (const store of stores) assert.ok(((store.input as { data: { own: string[] } }).data.own).includes("paint-lime"))
  assert.equal(waits.waited.length, 2, "it waited between tries")
  assert.ok((waits.waited[1] as number) >= (waits.waited[0] as number), "longer each time")
})

test("while a purchase is not yet kept, no other spend is offered", async () => {
  const fake = fakeArcade()
  let release: () => void = () => {}
  const seam = new Seam(fake.arcade, { wait: () => new Promise<void>((resolve) => (release = resolve)) })
  await seam.load()
  fake.answers.store.push({ ok: false, code: "unavailable" })
  assert.equal(await seam.buy("paint", "lime"), "bought")
  await flush()
  assert.ok(seam.shop().paints.every((p) => p.action !== "buy"), "no spend while it is unkept")
  release()
  await seam.settled()
  assert.ok(seam.shop().paints.some((p) => p.action === "buy"), "spends return once it is kept")
})

test("with saves unavailable no spend is offered", async () => {
  const { seam } = await ready({ saves: false })
  for (const item of [...seam.shop().paints, ...seam.shop().wheels]) assert.notEqual(item.action, "buy", item.id)
  assert.equal(await seam.buy("paint", "lime"), null)
})

test("ownership is the save's when the host cannot say", async () => {
  const { seam } = await ready()
  seam.save.own.push("wheels-gold")
  assert.ok(seam.owned().has("wheels-gold"))
  assert.equal(seam.shop().wheels.find((w) => w.id === "gold")?.have, true)
})

test("ownership is the host's when it can say: the garage shows what the host has on record", async () => {
  const { seam, state } = await ready()
  state.owned = ["paint-galaxy"]
  seam.save.own.push("wheels-gold")
  assert.deepEqual([...seam.owned()], ["paint-galaxy"], "the host's list, not a local guess")
  assert.equal(seam.shop().paints.find((p) => p.id === "galaxy")?.have, true)
  assert.equal(seam.shop().wheels.find((w) => w.id === "gold")?.have, false)
})

test("with the host's record, a purchase is kept by the host: the next spend is offered at once", async () => {
  const fake = fakeArcade()
  fake.state.owned = []
  const seam = new Seam(fake.arcade, { wait: () => new Promise<void>(() => {}) })
  await seam.load()
  fake.answers.store.push({ ok: false, code: "unavailable" })
  assert.equal(await seam.buy("paint", "lime"), "bought")
  assert.ok(seam.owned().has("paint-lime"))
  assert.ok(seam.shop().paints.some((p) => p.action === "buy"), "no wait on the save")
})

test("a wild canyon counts once, reports itself, touches no level, and names what it won", async () => {
  const { seam, of } = await ready()
  const run = (n: number) => seam.finish(wildLevel(n), { ticks: 6000, tape: [6000, 1], attempts: 1, flips: 0, perfects: 0, bestAir: 1, startBoost: 0 }, { car: "scout", paint: "tomato", wheels: "classic", decal: "none" })
  assert.deepEqual(run(1).won, [])
  assert.deepEqual(run(2).won, ["Sunset paint"])
  seam.told(["Sunset paint"])
  assert.deepEqual(run(2).won, [], "the same stars do not count twice")
  assert.equal(seam.save.wild, 2)
  assert.equal(seam.save.wildStars, 2)
  assert.deepEqual(seam.save.lv, {})
  assert.equal(of("report").length, 3)
})

test("an offer nobody can show now does not stay on the card", async () => {
  const { seam, state, answers } = await ready()
  seam.warning(60)
  assert.equal(seam.offerAfterFinish(), "extend-time")
  answers.ask.push({ outcome: "unavailable", secondsAdded: 0 })
  state.problems = false
  const taken = seam.takeOffer()
  await taken
  assert.equal(seam.pending, null)
})

test("play waits for the save, and what the child had chosen comes through a load and a store whole", async () => {
  const fake = fakeArcade()
  let loaded: (r: LoadResult) => void = () => {}
  fake.answers.load.push(new Promise<LoadResult>((resolve) => (loaded = resolve)))
  const seam = new Seam(fake.arcade, { wait: () => new Promise<void>(() => {}) })
  const load = seam.load()
  let go = false
  const waiting = seam.whenLoaded().then(() => {
    go = true
  })
  await flush()
  assert.equal(go, false)
  const kept = { v: 1, lv: { "0": { s: 3, t: 1950, tv: 4 }, "1": { s: 2, t: 3000, tv: 4 } }, car: "hopper", paint: "sky", wheels: "star", decal: "bolt", own: ["wheels-star"], decals: ["none", "bolt"], hint: 7, boost: 1.5, stunts: 31, wild: 3, wildStars: 7, wildLast: 2, miss: 2, news: ["Mint paint"], mid: null }
  loaded({ ok: true, save: { data: kept, revision: 5 } })
  await load
  await waiting
  assert.equal(go, true)
  assert.deepEqual(JSON.parse(JSON.stringify(seam.save)), kept)
  await seam.store()
  assert.deepEqual(JSON.parse(JSON.stringify(seam.save)), kept)
})

// ─── 3. A finish is never lost at time-up ────────────────────────────────────

test("a finish at time-up is saved, reported and ends its round with its stars", async () => {
  const { seam, of, state } = await ready()
  seam.beginRound()
  state.over = true
  const result = seam.finish(level(1), finishIn(15), look)
  seam.timeUp()
  await seam.settled()
  assert.equal(result.stars, 3)
  assert.deepEqual(
    of("round.end").map((c) => c.input),
    [3],
    "one end, with the stars",
  )
  assert.equal(of("report").filter((c) => (c.input as { name: string }).name === "level-finished").length, 1)
  assert.ok(of("save.store").length >= 1)
  assert.equal(seam.save.lv["0"]?.s, 3)
})

test("time-up ends an open round with nothing when there was no finish", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.timeUp()
  seam.timeUp()
  assert.deepEqual(
    of("round.end").map((c) => c.input),
    [0],
  )
})

test("no round begins after time is up", async () => {
  const { seam, of, state } = await ready()
  state.over = true
  seam.beginRound()
  assert.equal(of("round.begin").length, 0)
})

// ─── 6. Offers ───────────────────────────────────────────────────────────────

/** Finish levels until an offer comes, and return it. */
function finishUntilOffer(seam: Seam) {
  for (let i = 0; i < 6; i++) {
    seam.beginRound()
    seam.finish(level(1), finishIn(25), look)
    const offer = seam.offerAfterFinish()
    if (offer) return offer
  }
  return null
}

test("a chest is offered every few levels, and a problems event does not take the offer away", async () => {
  const { seam, state } = await ready()
  assert.equal(finishUntilOffer(seam), "chest")
  state.problems = false
  assert.equal(seam.pending, "chest", "the pending offer stands; the card renders from it")
})

test("an offer not answered is dropped silently", async () => {
  const { seam, of } = await ready()
  finishUntilOffer(seam)
  seam.dropOffer()
  assert.equal(seam.pending, null)
  assert.equal(of("report").filter((c) => (c.input as { name: string }).name === "offer").length, 0)
})

test("a correct chest gives a sticker sooner, and is reported", async () => {
  const { seam, of } = await ready()
  finishUntilOffer(seam)
  const answer = await seam.takeOffer()
  assert.equal(answer?.outcome, "correct")
  assert.equal(answer?.reward?.kind, "sticker")
  assert.deepEqual(
    of("report")
      .map((c) => c.input as Record<string, unknown>)
      .filter((r) => r["name"] === "offer"),
    [{ name: "offer", reason: "chest", outcome: "correct" }],
  )
})

test("nothing is reported after time-up", async () => {
  const { seam, of, state, answers } = await ready()
  finishUntilOffer(seam)
  let answer: (r: ProblemResult) => void = () => {}
  answers.ask.push(new Promise<ProblemResult>((resolve) => (answer = resolve)))
  const taking = seam.takeOffer()
  state.over = true
  seam.timeUp()
  answer({ outcome: "correct", secondsAdded: 0 })
  await taking
  assert.equal(of("report").filter((c) => (c.input as { name: string }).name === "offer").length, 0)
})

test("an unavailable answer restores the offer and does not use up more time", async () => {
  const { seam, answers, fire } = await ready()
  fire("warning", 60)
  seam.warning(60)
  seam.beginRound()
  seam.finish(level(1), finishIn(25), look)
  assert.equal(seam.offerAfterFinish(), "extend-time")
  answers.ask.push({ outcome: "unavailable", secondsAdded: 0 })
  const answer = await seam.takeOffer()
  assert.equal(answer?.outcome, "unavailable")
  assert.equal(seam.pending, "extend-time", "the offer is back")
  seam.dropOffer()
  seam.beginRound()
  seam.finish(level(1), finishIn(25), look)
  assert.equal(seam.offerAfterFinish(), "extend-time", "still the one more-time offer to make")
  answers.ask.push({ outcome: "incorrect", secondsAdded: 0 })
  await seam.takeOffer()
  seam.beginRound()
  seam.finish(level(1), finishIn(25), look)
  assert.notEqual(seam.offerAfterFinish(), "extend-time", "answered once: used")
})

test("a declined offer stays on the card, reported once; a wrong answer takes it off", async () => {
  const { seam, of, answers } = await ready()
  finishUntilOffer(seam)
  answers.ask.push({ outcome: "declined", secondsAdded: 0 })
  const declined = await seam.takeOffer()
  assert.equal(declined?.outcome, "declined")
  assert.equal(seam.pending, "chest", "the chest is still there to open")
  answers.ask.push({ outcome: "incorrect", secondsAdded: 0 })
  const wrong = await seam.takeOffer()
  assert.equal(wrong?.outcome, "incorrect")
  assert.equal(seam.pending, null)
  assert.deepEqual(
    of("report")
      .map((c) => c.input as Record<string, unknown>)
      .filter((r) => r["name"] === "offer"),
    [
      { name: "offer", reason: "chest", outcome: "declined" },
      { name: "offer", reason: "chest", outcome: "incorrect" },
    ],
  )
})

test("an answer carries the seconds the host added, for the card to show", async () => {
  const { seam, answers } = await ready()
  finishUntilOffer(seam)
  answers.ask.push({ outcome: "correct", secondsAdded: 60 })
  assert.equal((await seam.takeOffer())?.secondsAdded, 60)
})

test("no offer without problems, in grace, or after time-up", async () => {
  const off = await ready({ problems: false })
  assert.equal(finishUntilOffer(off.seam), null)
  const grace = await ready()
  grace.state.grace = true
  assert.equal(finishUntilOffer(grace.seam), null)
})

// ─── 7. The shop's manners ───────────────────────────────────────────────────

test("an item the child cannot afford shows its price and no action", async () => {
  const { seam } = await ready({ balance: 50 })
  const lime = seam.shop().paints.find((p) => p.id === "lime")
  assert.equal(lime?.price, 100)
  assert.equal(lime?.action, null)
  assert.equal(await seam.buy("paint", "lime"), null, "and buying it does nothing")
})

test("buy cannot re-enter", async () => {
  const { seam, answers, of } = await ready()
  let answer: (r: SpendResult) => void = () => {}
  answers.spend.push(new Promise<SpendResult>((resolve) => (answer = resolve)))
  const first = seam.buy("paint", "lime")
  assert.equal(await seam.buy("paint", "grape"), null)
  assert.equal(await seam.buy("paint", "lime"), null)
  answer({ ok: true, balance: 900 })
  assert.equal(await first, "bought")
  assert.equal(of("wallet.spend").length, 1)
})

test("buy and choose do nothing once the visit is over", async () => {
  const { seam, state, of } = await ready()
  starred(seam, 1)
  state.over = true
  assert.equal(await seam.buy("paint", "chrome"), null)
  assert.equal(seam.choose("paint", "lime"), false)
  assert.equal(seam.save.paint, "tomato")
  assert.equal(of("wallet.spend").length, 0)
})

test("a declined or refused spend changes nothing", async () => {
  const { seam, answers } = await ready()
  answers.spend.push({ ok: false, code: "declined" })
  assert.equal(await seam.buy("paint", "lime"), "declined")
  assert.equal(seam.owned().has("paint-lime"), false)
})

test("choose takes only what the child has", async () => {
  const { seam } = await ready()
  assert.equal(seam.choose("paint", "galaxy"), false)
  assert.equal(seam.choose("paint", "sky"), true)
  assert.equal(seam.currentPaint().id, "sky")
  assert.equal(seam.choose("car", "comet"), false, "locked buggies too")
})

// ─── 9. No store before the load resolves; the revision never goes down ─────

test("no store goes out before the load resolves", async () => {
  const fake = fakeArcade()
  let loaded: (r: LoadResult) => void = () => {}
  fake.answers.load.push(new Promise<LoadResult>((resolve) => (loaded = resolve)))
  const seam = new Seam(fake.arcade, instantWaits())
  const loading = seam.load()
  seam.beginRound()
  seam.finish(level(1), finishIn(20), look)
  await flush()
  assert.equal(fake.of("save.store").length, 0)
  const saved = emptySave()
  saved.lv["5"] = { s: 2, t: 4000, tv: PHYSICS_VERSION }
  loaded({ ok: true, save: { data: saved as unknown as Json, revision: 7 } })
  await loading
  await seam.settled()
  const stores = fake.of("save.store")
  assert.equal(stores.length, 1)
  const stored = stores[0]?.input as { data: unknown; base: number }
  assert.equal(stored.base, 7, "over the loaded revision")
  const data = readSave(stored.data)
  assert.ok(data.lv["0"] && data.lv["5"], "both the finish and the loaded level")
})

test("no spend is offered before the load resolves", async () => {
  const fake = fakeArcade()
  fake.answers.load.push(new Promise<LoadResult>(() => {}))
  const seam = new Seam(fake.arcade, instantWaits())
  void seam.load()
  assert.ok(seam.shop().paints.every((p) => p.action !== "buy"))
})

test("the revision never goes down", async () => {
  const { seam, answers, of } = await ready()
  answers.store.push({ ok: true, revision: 9 })
  await seam.store()
  answers.store.push({ ok: true, revision: 4 })
  await seam.store()
  await seam.store()
  const bases = of("save.store").map((c) => (c.input as { base: number }).base)
  assert.deepEqual(bases, [0, 9, 9])
})

test("a stale store merges the newer save and stores over it", async () => {
  const { seam, answers, of } = await ready()
  const theirs = emptySave()
  theirs.own.push("wheels-star")
  answers.store.push({ ok: false, code: "stale", save: { data: theirs as unknown as Json, revision: 5 } })
  seam.save.own.push("paint-lime")
  await seam.store()
  const last = of("save.store").at(-1)?.input as { data: unknown; base: number }
  assert.equal(last.base, 5)
  assert.deepEqual(readSave(last.data).own.sort(), ["paint-lime", "wheels-star"])
})

// ─── 8 (through the seam). A best time from other physics ───────────────────

test("a finish over a best from other physics is a new best, not a slower time", async () => {
  const { seam } = await ready()
  seam.save.lv["0"] = { s: 3, t: 100, tv: PHYSICS_VERSION - 1 }
  const result = seam.finish(level(1), finishIn(25), look)
  assert.equal(result.best, true)
  assert.equal(result.previous, null, "no comparison with other physics")
  assert.equal(seam.save.lv["0"]?.s, 3)
})

// ─── 12. Rooms ───────────────────────────────────────────────────────────────

test("a room is the narrowest scope that is not solo", () => {
  assert.equal(roomScope(["solo", "class", "school", "everyone"]), "class")
  assert.equal(roomScope(["school", "everyone"]), "school")
  assert.equal(roomScope(["everyone"]), "everyone")
  assert.equal(roomScope(["solo"]), null)
  assert.equal(roomScope([]), null)
})

test("a peer's level and position are clamped to valid values", () => {
  assert.equal(readPeer([99, 0, 0, 1, 0]), null, "no such level")
  assert.equal(readPeer([-1, 0, 0, 1, 0]), null)
  assert.equal(readPeer([1.4, 0, 0, 1, 0])?.level, 1)
  assert.equal(readPeer([0, 1, 2]), null, "too short")
  const far = readPeer([0, 1e9, -1e9, 5, -5])
  assert.ok(far)
  assert.ok(far.x <= 2000 && far.x >= -50)
  assert.ok(far.y >= -500 && far.y <= 500)
  assert.ok(Math.abs(far.c) <= 1 && Math.abs(far.s) <= 1)
})

test("room messages stay well under the host's limit, however the frames fall", () => {
  const pacer = new RoomPacer()
  const sent: number[] = []
  // Uneven frames, a burst of level starts, and a stall that bunches them up.
  let now = 0
  for (let i = 0; i < 2000; i++) {
    now += i % 50 === 0 ? 400 : 5 + (i % 7) * 4
    if (pacer.take(now)) sent.push(now)
    if (i % 97 === 0 && pacer.take(now, true)) sent.push(now)
  }
  for (let i = 0; i < sent.length; i++) {
    const inWindow = sent.filter((t) => t > (sent[i] as number) - 1000 && t <= (sent[i] as number)).length
    assert.ok(inWindow <= 8, `at most 8 in any second, found ${inWindow}`)
  }
  assert.ok(sent.length > 50, "and it still sends")
})

// ─── The visit ───────────────────────────────────────────────────────────────

test("stunts landed count toward stickers", async () => {
  const { seam } = await ready()
  const star = () => seam.shop().stickers.find((s) => s.id === "star")
  assert.equal(star()?.have, false)
  for (let i = 0; i < 10; i++) seam.stunt({ flips: 1, back: true, perfect: false, air: 1.2 })
  assert.equal(star()?.have, true)
  assert.equal(seam.visit.flips, 10)
})

/** The last save the host was given. */
const kept = (of: (method: string) => Call[]) => readSave((of("save.store").at(-1) as { input: { data: unknown } }).input.data)

test("a sticker won in the air is named on the next card, and once", async () => {
  const { seam, of } = await ready()
  seam.save.stunts = 9
  assert.deepEqual(seam.finish(level(1), finishIn(25), look).won, [])
  seam.stunt({ flips: 1, back: true, perfect: false, air: 1.2 })
  await seam.settled()
  assert.deepEqual(kept(of).news, ["Star sticker"], "kept at once: time may run out first")
  const { won } = seam.finish(level(1), finishIn(25), look)
  assert.deepEqual(won, ["Star sticker"])
  seam.told(won)
  assert.deepEqual(seam.finish(level(1), finishIn(25), look).won, [])
})

test("what one card has no room for is news on the next", async () => {
  const { seam } = await ready()
  starred(seam, 3, 7)
  const { won } = seam.finish(level(8), finishIn(20), look)
  seam.save.news = ["a", "b", "c", "d", "e", ...won]
  seam.told(["a", "b", "c", "d"])
  assert.equal(seam.save.news[0], "e")
})

test("how often a gate has turned a child back is kept for tomorrow, and an old save without news is told nothing old", async () => {
  const { seam, of } = await ready()
  seam.misses(3)
  await seam.settled()
  assert.equal(kept(of).miss, 3)
  const old = await ready()
  starred(old.seam, 2)
  assert.deepEqual(old.seam.finish(level(1), finishIn(25), look).won, [])
})
