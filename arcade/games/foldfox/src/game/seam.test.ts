// The seam with the kit, against a fake Arcade: the store, rounds, offers and
// the shop, in every configuration an adult can choose.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Arcade, ArcadeEvents, Json, LoadResult, ProblemResult, SpendResult, StoreResult } from "../../../../kit/src/index.ts"
import { saveFaults } from "../../../../parts/save/index.ts"
import { twoVisits } from "../../../../parts/seam/fake.ts"
import { fullSave } from "../full.ts"
import { emptySave, SAVE } from "../save.ts"
import { readSave } from "../save.ts"
import { World } from "../sim/world.ts"
import { ALL_PIECES, PAPERS, prizesAt, SKUS } from "../wardrobe.ts"
import { CARD_ROOM, END_ROOM, GIFT_EVERY, Seam } from "./seam.ts"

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
  for (const sku of SKUS) prices[sku] = 100
  const answers = {
    load: [] as (LoadResult | Promise<LoadResult>)[],
    store: [] as StoreResult[],
    spend: [] as (SpendResult | Promise<SpendResult>)[],
    ask: [] as (ProblemResult | Promise<ProblemResult>)[],
  }
  let revision = 0
  const arcade: Arcade = {
    game: "foldfox",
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

/** A finished run: a world that ran a while and crashed, or not. */
function ranWorld(seconds = 4, seed = 3): World {
  const world = new World({ seed, learned: ["jump", "slide", "lane"] })
  for (let i = 0; i < seconds * 60 && world.status === "running"; i++) world.update(1 / 60)
  return world
}

const CONFIGS = [
  { wallet: true, problems: true },
  { wallet: true, problems: false },
  { wallet: false, problems: true },
  { wallet: false, problems: false },
] as const

for (const config of CONFIGS) {
  const name = `wallet ${config.wallet ? "on" : "off"}, problems ${config.problems ? "on" : "off"}`

  test(`${name}: every piece is earned by play alone`, async () => {
    const { seam } = await ready({ ...config, balance: 0 })
    const all = () => [...seam.shop("animals"), ...seam.shop("papers"), ...seam.shop("trails"), ...seam.shop("pals")]
    assert.equal(all().length, ALL_PIECES.length)
    for (const item of all()) assert.ok(item.have || item.earn !== null, `${item.id} shows what play earns it`)
    for (const item of seam.shop("pals")) assert.equal(item.price, null, `${item.id}: a pal is found, never sold`)
    seam.save.runs = 240
    seam.save.rank = 30
    seam.save.stars = 64_000
    seam.save.folds = 620
    seam.save.pals = 500
    for (let i = 0; i < 60; i++) {
      // The surprises come one by one, each when nothing else is new.
      seam.save.quiet = 40
      seam.told(ran(seam, 100, 0).result.prizes)
    }
    for (const item of all()) {
      assert.ok(item.have, `${item.id} is earned`)
      assert.equal(item.action, "choose")
    }
  })

  test(`${name}: a run is one round, begun and ended with its score`, async () => {
    const { seam, of } = await ready(config)
    const start = seam.startRun()
    assert.ok(start)
    assert.equal(of("round.begin").length, 1)
    const world = ranWorld()
    const result = seam.finishRun(world, "crash")
    assert.deepEqual(of("round.end").map((c) => c.input), [world.score])
    assert.equal(result.score, world.score)
    assert.equal(seam.roundIsOpen, false)
    const report = of("report").find((c) => (c.input as { name: string }).name === "run-ended")
    assert.ok(report)
  })

  test(`${name}: offers only where problems are on`, async () => {
    const { seam } = await ready(config)
    seam.startRun()
    seam.finishRun(ranWorld(), "crash")
    assert.equal(seam.canRevive(), config.problems)
    assert.equal(seam.offerAfterRun() !== null, config.problems)
  })
}

test("carrying on: once a run, never in the grace, and only an answered problem uses it", async () => {
  const { seam, answers, state, of } = await ready()
  seam.startRun()
  answers.ask.push({ outcome: "declined", secondsAdded: 0 })
  assert.equal((await seam.askRevive()).outcome, "declined")
  assert.ok(seam.canRevive(), "a declined problem leaves the chance")
  answers.ask.push({ outcome: "unavailable", secondsAdded: 0 })
  await seam.askRevive()
  assert.ok(seam.canRevive(), "so does one the host could not show")
  answers.ask.push({ outcome: "incorrect", secondsAdded: 0 })
  const wrong = await seam.askRevive()
  assert.equal(wrong.outcome, "incorrect")
  assert.equal(seam.canRevive(), false, "used")
  seam.finishRun(ranWorld(), "crash")
  seam.startRun()
  assert.ok(seam.canRevive(), "a new run, a new chance")
  state.grace = true
  assert.equal(seam.canRevive(), false, "not in the grace")
  // Reported: the answered ones, never the unavailable.
  const offers = of("report").filter((c) => (c.input as { name: string }).name === "offer")
  assert.deepEqual(
    offers.map((c) => (c.input as { outcome: string }).outcome),
    ["declined", "incorrect"],
  )
})

test("time added is the host's amount, and none is none", async () => {
  const { seam, answers } = await ready()
  seam.startRun()
  answers.ask.push({ outcome: "correct", secondsAdded: 45 })
  assert.equal((await seam.askRevive()).seconds, 45)
  seam.finishRun(ranWorld(), "crash")
  seam.startRun()
  answers.ask.push({ outcome: "correct", secondsAdded: 0 })
  assert.equal((await seam.askRevive()).seconds, 0)
})

test("the gift: after the first run of a visit, then every few runs; a right answer is a paper-plane start", async () => {
  const { seam } = await ready()
  const runs: boolean[] = []
  for (let i = 0; i < 7; i++) {
    seam.startRun()
    seam.finishRun(ranWorld(), "crash")
    runs.push(seam.offerAfterRun() === "chest")
    seam.dropOffer()
  }
  assert.deepEqual(runs, [true, false, false, true, false, false, true])
  assert.equal(GIFT_EVERY, 3)
  // Take one.
  const fresh = await ready()
  fresh.seam.startRun()
  fresh.seam.finishRun(ranWorld(), "crash")
  fresh.seam.offerAfterRun()
  fresh.answers.ask.push({ outcome: "correct", secondsAdded: 30 })
  const answer = await fresh.seam.takeGift()
  assert.ok(answer?.gift)
  assert.equal(fresh.seam.save.heads, 1)
  const next = fresh.seam.startRun()
  assert.ok(next?.headStart, "the next run starts on a paper plane")
  assert.equal(fresh.seam.save.heads, 0)
})

test("a gift declined or not shown stays on the card while problems can be shown; a wrong answer gives nothing", async () => {
  const { seam, answers, state } = await ready()
  seam.startRun()
  seam.finishRun(ranWorld(), "crash")
  seam.offerAfterRun()
  answers.ask.push({ outcome: "unavailable", secondsAdded: 0 })
  assert.equal((await seam.takeGift())?.outcome, "unavailable")
  assert.equal(seam.pending, "chest")
  answers.ask.push({ outcome: "declined", secondsAdded: 0 })
  assert.equal((await seam.takeGift())?.outcome, "declined")
  assert.equal(seam.pending, "chest", "declined: back where the child chose")
  state.problems = false
  answers.ask.push({ outcome: "declined", secondsAdded: 0 })
  await seam.takeGift()
  assert.equal(seam.pending, null, "no offer once problems cannot be shown")
  state.problems = true
  seam.pending = "chest"
  answers.ask.push({ outcome: "incorrect", secondsAdded: 0 })
  const wrong = await seam.takeGift()
  assert.equal(wrong?.gift, false)
  assert.equal(seam.pending, null)
  assert.equal(seam.save.heads, 0)
})

test("after time-up: the run still ends its round, and no problem is asked", async () => {
  const { seam, state, of } = await ready()
  seam.startRun()
  state.over = true
  seam.finishRun(ranWorld(), "time-up")
  assert.equal(of("round.end").length, 1)
  assert.equal(seam.canRevive(), false)
  assert.equal(seam.offerAfterRun(), null)
  assert.equal(seam.startRun(), null, "no new run")
})

test("records, missions and rank are kept after a run", async () => {
  const { seam, of } = await ready()
  seam.save.missions = [
    { k: "distance", t: 10, p: 0, d: false },
    { k: "runs", t: 1, p: 0, d: false },
    { k: "stars", t: 1, p: 0, d: false },
  ]
  seam.startRun()
  const world = ranWorld(5)
  const result = seam.finishRun(world, "crash")
  assert.equal(result.completed.length, 3)
  assert.equal(seam.save.rank, 1)
  assert.equal(result.rankUp, 1)
  assert.equal(seam.multiplier, 2)
  assert.ok(seam.save.missions.every((m) => !m.d), "three new missions")
  assert.equal(seam.save.best, world.score)
  assert.equal(result.furthest, false, "the first run is not called the furthest yet")
  await seam.settled()
  const stored = of("save.store").at(-1)?.input as { data: { best: number } }
  assert.equal(stored.data.best, world.score)
})

test("nothing is stored before the load; another device's newer save is merged, not lost", async () => {
  const fake = fakeArcade()
  const seam = new Seam(fake.arcade, { wait: instantWaits().wait })
  let release: (v: LoadResult) => void = () => {}
  fake.answers.load.push(new Promise<LoadResult>((r) => (release = r)))
  const loading = seam.load()
  seam.learned("jump")
  await flush()
  assert.equal(fake.of("save.store").length, 0)
  const other = emptySave()
  other.best = 999
  release({ ok: true, save: { data: other as unknown as Json, revision: 4 } })
  await loading
  await seam.settled()
  assert.equal(seam.save.best, 999)
  assert.equal(seam.save.learned & 1, 1, "the move learned meanwhile is kept")
  // A stale store merges the newer save and stores over it.
  const newer = emptySave()
  newer.stars = 5000
  fake.answers.store.push({ ok: false, code: "stale", save: { data: newer as unknown as Json, revision: 9 } } as StoreResult)
  seam.learned("slide")
  await seam.settled()
  assert.equal(seam.save.stars, 5000)
  const last = fake.of("save.store").at(-1)?.input as { base: number }
  assert.equal(last.base, 9)
})

test("buying: the host's record of what was bought is what the child owns", async () => {
  const { seam, state, of } = await ready({ balance: 1000 })
  state.owned = []
  const frog = seam.shop("animals").find((i) => i.id === "frog")
  assert.equal(frog?.action, "buy")
  assert.equal(frog?.price, 100)
  assert.equal(await seam.buy("animals", "frog"), "bought")
  assert.deepEqual(of("wallet.spend").map((c) => c.input), ["animal-frog"])
  assert.equal(seam.look().animal, "frog", "worn at once")
  // Another device's purchase shows up from the host's record.
  state.owned.push("trail-ribbon")
  assert.ok(seam.shop("trails").find((i) => i.id === "ribbon")?.have)
  // And a save that claims a purchase the host does not know is not believed.
  seam.save.own.push("paper-gold")
  assert.equal(seam.shop("papers").find((i) => i.id === "gold")?.have, false)
})

test("buying without the host's record: stored until kept, no second spend meanwhile", async () => {
  const { seam, answers, of } = await ready({ balance: 1000 })
  answers.store.push({ ok: false, code: "unavailable" } as StoreResult, { ok: false, code: "unavailable" } as StoreResult)
  assert.equal(await seam.buy("papers", "sky"), "bought")
  assert.equal(seam.shop("papers").find((i) => i.id === "mint")?.action, null, "no spend while one is unkept")
  await seam.settled()
  assert.ok(of("save.store").length >= 3, "tried until kept")
  assert.equal(seam.shop("papers").find((i) => i.id === "mint")?.action, "buy")
  assert.ok(seam.save.own.includes("paper-sky"))
})

test("nothing is for sale where saves are off or the wallet is", async () => {
  const off = await ready({ saves: false })
  assert.ok(off.seam.shop("animals").every((i) => i.price === null))
  const none = await ready({ wallet: false })
  assert.ok(none.seam.shop("animals").every((i) => i.price === null && i.action !== "buy"))
  assert.equal(await none.seam.buy("animals", "frog"), null)
})

test("a declined or short spend changes nothing", async () => {
  const { seam, answers } = await ready({ balance: 1000 })
  answers.spend.push({ ok: false, code: "declined" } as SpendResult)
  assert.equal(await seam.buy("animals", "bunny"), "declined")
  assert.equal(seam.look().animal, "fox")
  assert.equal(seam.save.own.length, 0)
})

test("choosing needs the piece; the look falls back to what is owned", async () => {
  const { seam } = await ready()
  assert.equal(seam.choose("animals", "dragon"), false)
  seam.save.look.a = "dragon"
  assert.equal(seam.look().animal, "fox")
  seam.save.rank = 30
  seam.save.chose = 1
  assert.equal(seam.look().animal, "dragon")
  assert.equal(seam.choose("trails", "none"), true)
})

test("pal pieces found in a run are kept, and a pal is folded when enough are found", async () => {
  const { seam } = await ready({ wallet: false, problems: false })
  seam.save.pals = 2
  seam.startRun()
  const world = ranWorld()
  world.counts.pals = 1
  const result = seam.finishRun(world, "crash")
  assert.equal(seam.save.pals, 3)
  assert.ok(result.prizes.some((p) => p.key === "pals:butterfly"), "the butterfly is folded")
  assert.equal(seam.choose("pals", "butterfly"), true)
  assert.equal(seam.look().pal, "butterfly")
  assert.equal(seam.choose("pals", "bird"), false, "not found yet")
})

test("a run left without an ending loses nothing: what it gathered is banked once", async () => {
  const { seam, of } = await ready()
  seam.startRun()
  const world = ranWorld(4)
  const { stars } = world.counts
  assert.ok(stars > 0)
  seam.keep(world)
  seam.keep(world)
  await seam.settled()
  const stored = of("save.store").at(-1)?.input as { data: { stars: number } } | undefined
  assert.equal(stored?.data.stars, stars)
  const result = seam.finishRun(world, "crash")
  assert.equal(seam.save.stars, stars, "not twice")
  assert.equal(result.stars, stars)
  assert.equal(seam.save.total, Math.floor(world.distance))
})

test("a mission finished in a run that never ended counts when the child comes back", async () => {
  const fake = fakeArcade()
  const save = emptySave()
  save.runs = 1
  save.missions[0] = { k: "hops", t: 3, p: 0, d: true }
  fake.answers.load.push({ ok: true, save: { data: save as unknown as Json, revision: 1 } })
  const seam = new Seam(fake.arcade, { wait: instantWaits().wait })
  await seam.load()
  assert.equal(seam.save.done, 1)
  assert.ok(seam.save.missions.every((m) => !m.d))
})

test("each run begins in the next land the child has reached, and a land just opened comes first", async () => {
  const { seam } = await ready()
  const starts = () => {
    const start = seam.startRun()
    seam.endRound(0)
    return start?.startLand
  }
  assert.equal(starts(), 0)
  assert.equal(starts(), 0, "only one is known")
  seam.save.seen = 0b111
  assert.deepEqual([starts(), starts(), starts(), starts()], [1, 2, 0, 1])
  seam.save.total = 15_000
  assert.equal(starts(), 5)
})

test("short runs bring help, long ones take it away", async () => {
  const { seam } = await ready()
  seam.save.ease = 0.5
  const run = (metres: number) => {
    seam.startRun()
    const world = ranWorld(1)
    world.runner.z = metres
    seam.finishRun(world, "crash")
    return seam.save.ease
  }
  assert.ok(run(120) > 0.5)
  for (let i = 0; i < 9; i++) run(100)
  assert.equal(seam.save.ease, 1)
  for (let i = 0; i < 9; i++) run(1200)
  assert.equal(seam.save.ease, 0)
})

test("a mission can be changed for another, free, and not for the same one", async () => {
  const { seam } = await ready({ wallet: false, problems: false })
  const before = seam.save.missions[1]?.k
  assert.equal(seam.swapMission(1), true)
  assert.notEqual(seam.save.missions[1]?.k, before)
  assert.equal(new Set(seam.save.missions.map((m) => m.k)).size, 3)
})

test("a pal piece found after a gate is counted once", async () => {
  const { seam } = await ready()
  seam.startRun()
  const world = ranWorld(1)
  world.counts.pals = 1
  assert.equal(seam.palsWith(world), 1)
  seam.keep(world)
  assert.equal(seam.palsWith(world), 1)
  world.counts.pals = 2
  assert.equal(seam.palsWith(world), 2)
})

test("the run's card shows the three missions of that run, as they stood", async () => {
  const { seam } = await ready()
  seam.save.missions = [
    { k: "runs", t: 1, p: 0, d: false },
    { k: "hops", t: 10, p: 0, d: false, r: 4 },
    { k: "starsTotal", t: 500, p: 0, d: false },
  ]
  seam.startRun()
  const world = ranWorld(3)
  world.counts.hops = 8
  const { missions } = seam.finishRun(world, "crash")
  assert.deepEqual(
    missions.map((m) => [m.mission.k, m.mission.d, m.fresh]),
    [
      ["runs", true, true],
      ["hops", false, false],
      ["starsTotal", false, false],
    ],
  )
  assert.equal(missions[1]?.mission.t, 10, "the target is the one it ran at")
  assert.equal(missions[1]?.value, 8, "and is not full")
  assert.ok((seam.save.missions[1]?.t ?? 10) < 10, "it asks less from the next run")
})

test("missions counted over many runs keep what a run left without an ending gave them, once", async () => {
  const { seam, of } = await ready()
  seam.save.missions[1] = { k: "starsTotal", t: 500, p: 10, d: false }
  seam.startRun()
  const world = ranWorld(4)
  const { stars } = world.counts
  seam.keep(world)
  seam.keep(world)
  await seam.settled()
  const stored = of("save.store").at(-1)?.input as { data: { missions: { p: number; b?: number }[] } } | undefined
  assert.equal(stored?.data.missions[1]?.p, 10 + stars)
  assert.equal(stored?.data.missions[1]?.b, undefined)
  seam.finishRun(world, "crash")
  assert.equal(seam.save.missions[1]?.p, 10 + stars)
})

test("coming back changes nothing: every field of a save survives a load, a run begun and another load", async () => {
  const save = emptySave()
  Object.assign(save, { best: 4321, far: 987, stars: 3210, runs: 33, rank: 4, done: 14, ms: 40, heads: 2, learned: 7, planes: 12, biome: 3, pals: 21, total: 20_500, quiet: 3, folds: 44, typ: 512, ease: 0.35, seen: 0b111011, from: 3, got: ["animals:frog", "papers:sky"], tell: ["papers:sky"], fresh: ["papers:sky"], chose: 5, own: ["trail-comet"] })
  save.missions = [
    { k: "hops", t: 7, p: 0, d: false, r: 3, h: 5 },
    { k: "starsTotal", t: 210, p: 120, d: false },
    { k: "folds", t: 4, p: 1, d: false },
  ]
  save.look = { a: "frog", p: "sky", t: "comet", l: "butterfly" }
  const fake = fakeArcade()
  fake.answers.load.push({ ok: true, save: { data: save as unknown as Json, revision: 9 } })
  const seam = new Seam(fake.arcade, { wait: instantWaits().wait })
  assert.equal(seam.ready, false, "no run begins on a save that is not the child's")
  await seam.load()
  assert.equal(seam.ready, true)
  await seam.store()
  const stored = fake.of("save.store").at(-1)?.input as { data: Record<string, unknown> } | undefined
  assert.deepEqual(stored?.data, JSON.parse(JSON.stringify(save)))
})

/** A child of long standing, as the host keeps them. */
function veteran() {
  const save = emptySave()
  Object.assign(save, { best: 5000, far: 900, stars: 3000, runs: 30, rank: 4, done: 13, total: 20_000, quiet: 2, folds: 40, pals: 23, learned: 7, seen: 0b11111, ease: 0, typ: 600, chose: 15 })
  save.got = prizesAt(save)
  save.look = { a: "frog", p: "sky", t: "confetti", l: "bird" }
  save.missions = [
    { k: "hops", t: 30, p: 0, d: false },
    { k: "starsTotal", t: 900, p: 500, d: false },
    { k: "folds", t: 20, p: 4, d: false },
  ]
  return save
}

test("a save that comes in the middle of the first run: nothing old is called new, and the run is added to it whole", async () => {
  const fake = fakeArcade()
  let release: (v: LoadResult) => void = () => {}
  fake.answers.load.push(new Promise<LoadResult>((r) => (release = r)))
  const seam = new Seam(fake.arcade, { wait: instantWaits().wait })
  const loading = seam.load()
  seam.giveUp()
  seam.startRun()
  const world = ranWorld(4)
  seam.keep(world)
  release({ ok: true, save: { data: veteran() as unknown as Json, revision: 6 } })
  await loading
  const { stars } = world.counts
  const result = seam.finishRun(world, "crash")
  assert.equal(result.furthest, false)
  assert.deepEqual([result.prizes, result.rankUp], [[], null])
  assert.equal(seam.save.stars, 3000 + stars)
  assert.equal(seam.save.total, 20_000 + Math.floor(world.distance))
  assert.equal(seam.save.runs, 31)
  assert.equal(seam.save.missions[1]?.p, 500 + stars)
  assert.equal(seam.look().animal, "frog")
})

test("while the child's save is not known, nothing is called new or best", async () => {
  const fake = fakeArcade()
  fake.answers.load.push({ ok: false, code: "unavailable" } as LoadResult)
  for (let i = 0; i < 40; i++) fake.answers.store.push({ ok: false, code: "unavailable" } as StoreResult)
  const seam = new Seam(fake.arcade, { wait: instantWaits().wait })
  await seam.load()
  for (let i = 0; i < 3; i++) {
    seam.startRun()
    const world = ranWorld(4)
    world.counts.stars = 400
    world.counts.folds = 6
    const result = seam.finishRun(world, "crash")
    assert.deepEqual([result.furthest, result.prizes, result.rankUp], [false, [], null])
  }
})

test("a load that failed, then a stale store: the child's look, missions and help are as they were", async () => {
  const fake = fakeArcade()
  fake.answers.load.push({ ok: false, code: "unavailable" } as LoadResult)
  const seam = new Seam(fake.arcade, { wait: instantWaits().wait })
  await seam.load()
  const kept = veteran()
  fake.answers.store.push({ ok: false, code: "stale", save: { data: kept as unknown as Json, revision: 8 } } as StoreResult)
  seam.learned("jump")
  await seam.settled()
  const stored = fake.of("save.store").at(-1)?.input as { data: ReturnType<typeof veteran>; base: number } | undefined
  assert.equal(stored?.base, 8)
  assert.deepEqual(stored?.data.look, kept.look)
  assert.deepEqual(stored?.data.missions, kept.missions)
  assert.deepEqual([stored?.data.ease, stored?.data.typ, stored?.data.stars, stored?.data.best], [0, 600, 3000, 5000])
})

test("a store that fails is tried again, a few times, and then waits for the next change", async () => {
  const { seam, answers, of } = await ready()
  const before = of("save.store").length
  answers.store.push({ ok: false, code: "unavailable" } as StoreResult, { ok: false, code: "unavailable" } as StoreResult)
  seam.learned("jump")
  await seam.settled()
  assert.equal(of("save.store").length - before, 3)
  const stored = of("save.store").at(-1)?.input as { data: { learned: number } } | undefined
  assert.equal(stored?.data.learned, 1)
  for (let i = 0; i < 30; i++) answers.store.push({ ok: false, code: "unavailable" } as StoreResult)
  seam.learned("slide")
  await seam.settled()
  assert.ok(of("save.store").length - before < 12, "not for ever")
})

/** A run of so many metres and stars, ended. */
function ran(seam: Seam, metres: number, stars: number, ending: "crash" | "time-up" = "crash") {
  seam.startRun()
  const world = new World({ seed: 3, learned: ["jump", "slide", "lane"], multiplier: seam.multiplier })
  world.runner.z = metres
  world.counts.stars = stars
  world.moved = true
  return { world, result: seam.finishRun(world, ending) }
}

test("a shorter run is never the furthest, whatever the rank makes of its score", async () => {
  const { seam } = await ready()
  ran(seam, 588, 97)
  ran(seam, 200, 10)
  const before = ran(seam, 588, 97)
  seam.save.rank = 1
  const after = ran(seam, 548, 85)
  assert.ok(after.result.score > before.result.score, "more points, by the rank alone")
  assert.equal(after.result.furthest, false)
  assert.equal(ran(seam, 588, 97).result.furthest, false, "as far as before is not further")
  assert.equal(ran(seam, 589, 0).result.furthest, true)
})

test("whoever only taps Run wears what they win, and a choice is kept", async () => {
  const { seam } = await ready({ wallet: false, problems: false })
  ran(seam, 100, 0)
  assert.equal(seam.look().paper, "own")
  const { result } = ran(seam, 300, 130)
  assert.ok(result.prizes.some((p) => p.key === "papers:sky"))
  assert.equal(seam.look().paper, "own", "not before its card")
  seam.told(result.prizes)
  assert.equal(seam.look().paper, "sky", "the newest paper is on")
  seam.choose("papers", "own")
  ran(seam, 300, 400)
  assert.equal(seam.look().paper, "own", "chosen, so kept, though the mint came")
  assert.ok(seam.has(ALL_PIECES.find((p) => p.id === "mint") as (typeof ALL_PIECES)[number]))
})

test("a pal joins the run it is finished in, and nothing else changes on the way", async () => {
  const { seam } = await ready({ wallet: false, problems: false })
  seam.save.pals = 2
  seam.save.stars = 119
  seam.startRun()
  const world = ranWorld(4)
  world.counts.pals = 1
  assert.equal(seam.look().pal, "none")
  seam.keep(world)
  assert.equal(seam.look().pal, "butterfly", "in the run")
  assert.equal(seam.look().paper, "own", "the coat waits for the end")
  seam.told(seam.finishRun(world, "crash").prizes)
  assert.equal(seam.look().paper, "sky")
  seam.choose("pals", "none")
  assert.equal(seam.look().pal, "none", "sent home, and it stays there")
})

test("time ending the run hides no prize: it waits until a card has drawn it, at the next visit too", async () => {
  const { seam, of } = await ready({ wallet: false, problems: false })
  seam.save.stars = 100
  const { result } = ran(seam, 300, 60, "time-up")
  assert.ok(result.prizes.some((p) => p.key === "papers:sky"))
  assert.deepEqual(seam.prizes(END_ROOM), result.prizes, "the end card asks for them")
  await seam.settled()
  // The page closed before a card was drawn.
  const kept = of("save.store").at(-1)?.input as { data: Json } | undefined
  const next = fakeArcade()
  next.answers.load.push({ ok: true, save: { data: kept?.data ?? null, revision: 2 } } as LoadResult)
  const again = new Seam(next.arcade, { wait: instantWaits().wait })
  await again.load()
  const shown = ran(again, 100, 0).result.prizes
  assert.ok(shown.some((p) => p.key === "papers:sky"))
  again.told(shown)
  assert.deepEqual(ran(again, 100, 0).result.prizes, [], "once")
})

test("a new piece is marked until its shelf has been looked at", async () => {
  const { seam } = await ready({ wallet: false, problems: false })
  ran(seam, 300, 130)
  const sky = ALL_PIECES.find((p) => p.id === "sky") as (typeof ALL_PIECES)[number]
  assert.equal(seam.isFresh(sky), true)
  seam.lookedAt([sky])
  assert.equal(seam.isFresh(sky), false)
})

test("nothing in a full save is lost over two visits, however the host answers", async () => {
  const full = fullSave()
  assert.deepEqual(saveFaults(SAVE, full), [])
  assert.deepEqual(await twoVisits(full, (arcade) => new Seam(arcade, { wait: instantWaits().wait })), full)
})

test("a new animal is first worn in its own colours, and the next paper goes over them", async () => {
  const { seam } = await ready({ wallet: false, problems: false })
  seam.save.got = ["papers:sky", "animals:frog"]
  assert.deepEqual([seam.look().animal, seam.look().paper], ["frog", "own"])
  seam.save.got.push("papers:mint")
  assert.deepEqual([seam.look().animal, seam.look().paper], ["frog", "mint"])
})

test("a land is new once", async () => {
  const { seam } = await ready()
  const through = (lands: number) => {
    seam.startRun()
    const world = ranWorld(1)
    world.counts.seen = lands
    return seam.finishRun(world, "crash").newLands
  }
  assert.equal(through(0b11), 1)
  assert.equal(through(0b11), 0, "known now, though a gate was run through")
  assert.equal(through(0b1111), 2)
})

test("prizes a card had no room for wait for the next one", async () => {
  const { seam } = await ready({ wallet: false, problems: false })
  Object.assign(seam.save, { stars: 3000, folds: 130, rank: 10, done: 30 })
  const drawn: string[] = []
  const waiting = () => seam.save.tell.length
  let left = Number.POSITIVE_INFINITY
  for (let i = 0; i < 40 && left > 0; i++) {
    const { result } = ran(seam, 100, i === 0 ? 10 : 0)
    if (i === 0) assert.ok(waiting() > 6, `${waiting()}`)
    assert.ok(result.prizes.length + (result.rankUp === null ? 0 : 1) <= CARD_ROOM)
    seam.told(result.prizes)
    drawn.push(...result.prizes.map((p) => p.key))
    left = waiting()
    // What is still to be shown is not worn yet.
    assert.ok(!seam.save.tell.includes(`papers:${seam.look().paper}`))
  }
  assert.equal(left, 0)
  assert.equal(new Set(drawn).size, drawn.length, "each once")
  for (const key of ["papers:sky", "papers:mint", "trails:bubbles"]) assert.ok(drawn.includes(key), key)
})

test("what this run won is on this run's card, before what waits", async () => {
  const { seam } = await ready({ wallet: false, problems: false })
  Object.assign(seam.save, { folds: 130, rank: 10, done: 30 })
  const first = ran(seam, 100, 0).result.prizes
  seam.told(first)
  assert.ok(seam.save.tell.length > 5)
  const { result } = ran(seam, 100, 130)
  assert.equal(result.prizes[0]?.key, "papers:sky")
  assert.equal(result.prizes.length, CARD_ROOM - (result.rankUp === null ? 0 : 1))
})

test("a save from the live game, one run short of a paper, gets it after one run, and no goal moves away", async () => {
  for (const goal of [13, 18, 23, 28, 33, 38, 43, 48, 104, 140, 195, 240]) {
    const have = (runs: number) => PAPERS.filter((p) => p.earn && "runs" in p.earn && runs >= p.earn.runs).map((p) => `papers:${p.id}`)
    const live: Record<string, unknown> = { ...emptySave(), runs: goal - 1, got: have(goal - 1) }
    delete live.quiet
    const fake = fakeArcade()
    fake.answers.load.push({ ok: true, save: { data: live as Json, revision: 9 } })
    const seam = new Seam(fake.arcade, { wait: instantWaits().wait })
    await seam.load()
    const next = PAPERS.find((p) => p.earn && "runs" in p.earn && p.earn.runs === goal) as (typeof PAPERS)[number]
    assert.equal(seam.has(next), false)
    const { result } = ran(seam, 60, 0)
    assert.ok(seam.has(next), `${next.id} at ${goal} runs`)
    assert.ok(result.prizes.some((p) => p.key === `papers:${next.id}`), "and it is on that run's card")
  }
})

test("a surprise comes when five runs have brought nothing new, however short, and what was new starts the wait again", async () => {
  const { seam } = await ready({ wallet: false, problems: false })
  Object.assign(seam.save, { folds: 10, runs: 300, seen: 0b11111, missions: seam.save.missions.map((m) => ({ ...m, t: 9999 })) })
  const surprises = () => seam.save.got.filter((k) => ["papers:picnic", "papers:waves"].includes(k))
  /** A run that finds nothing, ended at once; `moved`: with a move in it. */
  const quiet = (moved = true) => {
    seam.startRun()
    const world = ranWorld(1)
    if (moved) world.input("left")
    const { prizes } = seam.finishRun(world, "crash")
    seam.told(prizes)
    return prizes.map((p) => p.key)
  }
  // What this save had already earned is told first.
  while (quiet().length > 0);
  assert.equal(seam.save.quiet, 1)
  for (let i = 0; i < 3; i++) assert.deepEqual(quiet(), [])
  seam.save.stars = 120
  assert.deepEqual(quiet(), ["papers:sky"], "something new: the wait begins again")
  for (let i = 0; i < 4; i++) assert.deepEqual(quiet(), [])
  assert.deepEqual(surprises(), [])
  // A run nobody made a move in is no run for this.
  for (let i = 0; i < 20; i++) assert.deepEqual(quiet(false), [])
  assert.deepEqual(quiet(), ["papers:picnic"], "on the card of the fifth")
  // The next takes longer.
  for (let i = 0; i < 9; i++) assert.deepEqual(quiet(), [], `${i}`)
  assert.deepEqual(quiet(), ["papers:waves"])
  // Long runs count by their time: a few of them are as long a wait.
  assert.equal(seam.save.still, 0)
  seam.save.still = 599
  assert.deepEqual(quiet(), ["papers:aurora"])
  assert.deepEqual([seam.save.quiet, seam.save.still], [0, 0])
})

test("an animal from a newer game does not change the paper on the runner", async () => {
  const { seam } = await ready({ wallet: false, problems: false })
  Object.assign(seam.save, { chose: 0, tell: [], got: ["papers:sky", "animals:from-tomorrow"] })
  assert.equal(seam.look().paper, "sky")
})

test("a run kept again and again as it goes counts once: its stars, its metres and what its missions have", async () => {
  const totals = async (every: number) => {
    const { seam } = await ready({ wallet: false, problems: false })
    const start = seam.startRun()
    assert.ok(start)
    const world = new World({ ...start })
    for (let i = 0; i < 20 * 60 && world.status === "running"; i++) {
      world.update(1 / 60)
      if (every > 0 && i % every === 0) seam.keep(world)
    }
    const kept = { stars: seam.save.stars, total: seam.save.total }
    const { distance } = seam.finishRun(world, "crash")
    return { kept, distance, stars: seam.save.stars, total: seam.save.total, far: seam.save.far, runs: seam.save.runs, missions: JSON.stringify(seam.save.missions), best: seam.save.best }
  }
  const [once, often] = [await totals(0), await totals(30)]
  assert.deepEqual({ ...often, kept: null }, { ...once, kept: null })
  assert.ok(often.kept.total > 20 && often.kept.stars > 0, JSON.stringify(often.kept))
})

test("a run's stars count once toward a mission, and none are dropped, when another device's save comes in the middle of it", async () => {
  // Stars in hand when our save was last kept, when the other device's came, and at the end.
  for (const [kept, met, end] of [[12, 12, 12], [12, 12, 20], [12, 20, 20], [12, 20, 31]] as const) {
    const { seam } = await ready({ wallet: false, problems: false })
    Object.assign(seam.save, { missions: [{ k: "starsTotal", t: 90, p: 10, d: false }, { k: "folds", t: 9, p: 0, d: false }, { k: "hops", t: 40, p: 0, d: false }], runs: 4 })
    seam.startRun()
    const world = ranWorld(1)
    const progress = () => seam.save.missions.find((m) => m.k === "starsTotal")?.p
    world.counts.stars = kept
    seam.keep(world)
    await seam.settled()
    assert.equal(progress(), 10 + kept)
    // The other device opened that save, gathered 5 more toward the same mission, and finished others.
    const theirs = readSave(JSON.parse(JSON.stringify({ ...seam.save, done: seam.save.done + 2 })))
    ;(theirs.missions[0] as { p: number }).p += 5
    world.counts.stars = met
    ;(seam as unknown as { bank(world: World): void }).bank(world)
    ;(seam as unknown as { meet(save: typeof theirs): void }).meet(theirs)
    world.counts.stars = end
    seam.keep(world)
    assert.equal(progress(), 10 + end + 5, `${kept}, ${met}, ${end}`)
  }
})
