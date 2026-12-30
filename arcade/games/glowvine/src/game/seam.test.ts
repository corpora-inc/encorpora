// The seam with the kit, against a fake Arcade: the save, rounds, offers in
// each outcome, and the wardrobe's shop, with points and problems on or off.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Arcade, ArcadeEvents, Json, LoadResult, ProblemResult, SpendResult, StoreResult } from "../../../../kit/src/index.ts"
import { LEVELS, type LevelRef } from "../levels.ts"
import { fullSave } from "../full.ts"
import { emptySave, mergeSaves, nextLevelIndex, readSave, recordFinish } from "../save.ts"
import { GIFT_ORDER, has, ITEMS, itemKey, SKUS } from "../wardrobe.ts"
import { CHEST_BERRIES, CHEST_EVERY, REVIVES_PER_RUN, Seam } from "./seam.ts"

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
  const answers = {
    load: [] as LoadResult[],
    store: [] as StoreResult[],
    spend: [] as SpendResult[],
    ask: [] as ProblemResult[],
  }
  let revision = 0
  const arcade: Arcade = {
    game: "glowvine",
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
  const fire = <K extends keyof ArcadeEvents>(event: K, data: ArcadeEvents[K]) => {
    for (const listener of listeners.get(event) ?? []) listener(data)
  }
  const of = (method: string) => calls.filter((c) => c.method === method)
  return { arcade, calls, of, state, answers, fire }
}

async function ready(options: Parameters<typeof fakeArcade>[0] = {}) {
  const fake = fakeArcade(options)
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  return { ...fake, seam }
}

const level = (n: number) => LEVELS[n - 1] as LevelRef

// ─── The save ────────────────────────────────────────────────────────────────

test("a save from the host is read and merged in", async () => {
  const fake = fakeArcade()
  const old = emptySave()
  recordFinish(old, 0, 0b011, 9, 700)
  old.fur = "mint"
  old.hat = "none"
  old.glow = "rose"
  old.trail = "stars"
  old.at = { 1: { level: 1, perch: 1, drops: 0, berries: 3, ticks: 500, falls: 0 } }
  fake.answers.load.push({ ok: true, save: { data: old as unknown as Json, revision: 4 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  assert.equal(await seam.load(), true)
  assert.deepEqual(seam.save.lv["0"], { d: 0b011, b: 9, t: 700, g: 0 })
  for (const [shelf, id] of [["fur", "mint"], ["hat", "none"], ["glow", "rose"], ["trail", "stars"]] as const) assert.equal(seam.save[shelf], id, `${shelf} is as it was left`)
  assert.equal(seam.placeIn(1)?.perch, 1)
  seam.bank(5)
  await seam.settled()
  const stored = fake.of("save.store").at(-1)?.input as { base: number; data: { berries: number } }
  assert.equal(stored.base, 4)
  assert.equal(stored.data.berries, 5)
})

test("a stale store merges the other device's save and tries again", async () => {
  const { seam, answers, of } = await ready()
  const theirs = emptySave()
  theirs.best = 900
  answers.store.push({ ok: false, code: "stale", save: { data: theirs as unknown as Json, revision: 9 } })
  seam.save.best = 100
  await seam.store()
  await seam.settled()
  assert.equal(seam.save.best, 900)
  const last = of("save.store").at(-1)?.input as { base: number }
  assert.equal(last.base, 9)
})

test("with saves off nothing is stored and play goes on", async () => {
  const { seam, of } = await ready({ saves: false })
  seam.beginRound()
  seam.finishLevel(level(1), 0b001, 4, 900)
  await seam.settled()
  assert.equal(of("save.store").length, 0)
  assert.ok((seam.save.lv["0"]?.t ?? 0) > 0)
})

// ─── Rounds and reports ──────────────────────────────────────────────────────

test("a level is one round: begun once, ended with its moon drops, reported", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.beginRound()
  assert.equal(of("round.begin").length, 1)
  const result = seam.finishLevel(level(2), 0b101, 12, 1440)
  assert.deepEqual(of("round.end").map((c) => c.input), [3], "two drops and the lantern")
  assert.deepEqual(of("report")[0]?.input, { name: "level-finished", level: 2, drops: 2, seconds: 12 })
  assert.equal(result.newDrops, 2)
  assert.equal(result.firstFinish, true)
  assert.equal(seam.save.berries, 12)
})

test("an endless run is one round, ended with its metres; a new best is kept", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  assert.equal(seam.finishRun(212.7, 30, 1), false, "a first flight passes nothing")
  assert.deepEqual(of("round.end").map((c) => c.input), [212])
  assert.deepEqual(of("report")[0]?.input, { name: "endless-run", metres: 212, revives: 1 })
  seam.beginRound()
  assert.equal(seam.finishRun(100, 0, 0), false)
  assert.equal(seam.save.best, 212)
  assert.equal(seam.finishRun(213, 0, 0), true)
  assert.equal(seam.save.runs, 3)
})

test("after time is up no round begins and nothing is reported", async () => {
  const { seam, of, state } = await ready()
  state.over = true
  seam.beginRound()
  seam.finishLevel(level(1), 0, 0, 600)
  assert.equal(of("round.begin").length, 0)
  assert.equal(of("report").length, 0)
})

// ─── Offers ──────────────────────────────────────────────────────────────────

test(`a chest is offered after every ${CHEST_EVERY} levels, and only then`, async () => {
  const { seam } = await ready()
  for (let i = 1; i < CHEST_EVERY; i++) {
    seam.finishLevel(level(i), 0, 0, 600)
    assert.equal(seam.offerAfterFinish(), null)
  }
  seam.finishLevel(level(CHEST_EVERY), 0, 0, 600)
  assert.equal(seam.offerAfterFinish(), "chest")
  assert.equal(seam.pending, "chest")
})

test("no offer with problems off, in grace, or after time is up", async () => {
  for (const setup of [{ problems: false }, { grace: true }, { over: true }]) {
    const { seam, state } = await ready({ problems: setup.problems ?? true })
    if (setup.grace) state.grace = true
    if (setup.over) state.over = true
    for (let i = 1; i <= CHEST_EVERY; i++) seam.finishLevel(level(i), 0, 0, 600)
    assert.equal(seam.offerAfterFinish(), null)
    assert.equal(seam.canRevive(0), false)
  }
})

async function chestReady(answer: ProblemResult) {
  const r = await ready()
  for (let i = 1; i <= CHEST_EVERY; i++) r.seam.finishLevel(level(i), 0, 0, 600)
  r.seam.offerAfterFinish()
  r.answers.ask.push(answer)
  return r
}

test("a chest solved gives the next wardrobe gift and says time was added", async () => {
  const { seam, of } = await chestReady({ outcome: "correct", secondsAdded: 30 })
  const answer = await seam.ask("chest")
  assert.ok(answer)
  assert.equal(answer.outcome, "correct")
  assert.equal(answer.moreTime, true)
  assert.equal(answer.gift && itemKey(answer.gift), GIFT_ORDER[0])
  assert.ok(seam.save.gifts.includes(GIFT_ORDER[0] as string))
  assert.deepEqual(of("problem.ask").map((c) => c.input), ["chest"])
  assert.deepEqual(of("report").at(-1)?.input, { name: "offer", reason: "chest", outcome: "correct" })
  assert.equal(seam.pending, null)
  assert.equal(await seam.ask("chest"), null, "a chest opens once")
})

test("a chest with every gift given gives berries", async () => {
  const { seam } = await chestReady({ outcome: "correct", secondsAdded: 0 })
  for (const key of GIFT_ORDER) seam.save.gifts.push(key)
  const before = seam.save.berries
  const answer = await seam.ask("chest")
  assert.equal(answer?.gift, null)
  assert.equal(answer?.berries, CHEST_BERRIES)
  assert.equal(answer?.moreTime, false)
  assert.equal(seam.save.berries, before + CHEST_BERRIES)
})

for (const outcome of ["incorrect", "declined", "unavailable"] as const) {
  test(`a chest ${outcome}: no gift, no scolding, and the game goes on`, async () => {
    const { seam, of } = await chestReady({ outcome, secondsAdded: outcome === "incorrect" ? 10 : 0 })
    const answer = await seam.ask("chest")
    assert.ok(answer)
    assert.equal(answer.outcome, outcome)
    assert.equal(answer.gift, null)
    assert.equal(answer.moreTime, outcome === "incorrect")
    assert.equal(seam.save.gifts.length, 0)
    assert.equal(of("report").filter((c) => (c.input as { name: string }).name === "offer").length, outcome === "unavailable" ? 0 : 1)
  })
}

test(`a run may be revived ${REVIVES_PER_RUN} times`, async () => {
  const { seam, answers } = await ready()
  assert.equal(seam.canRevive(0), true)
  assert.equal(seam.canRevive(REVIVES_PER_RUN), false)
  answers.ask.push({ outcome: "correct", secondsAdded: 0 })
  const answer = await seam.ask("revive")
  assert.equal(answer?.outcome, "correct")
  assert.equal(answer?.gift, null)
})

test("a problem that throws is logged and read as unavailable", async () => {
  const { seam, arcade } = await ready()
  arcade.problems.ask = async () => {
    throw new Error("host went away")
  }
  const errors: unknown[] = []
  const original = console.error
  console.error = (...args: unknown[]) => errors.push(args)
  try {
    const answer = await seam.ask("revive")
    assert.equal(answer?.outcome, "unavailable")
  } finally {
    console.error = original
  }
  assert.equal(errors.length, 1)
})

// ─── The wardrobe's shop ─────────────────────────────────────────────────────

for (const config of [
  { wallet: true, problems: true },
  { wallet: true, problems: false },
  { wallet: false, problems: true },
  { wallet: false, problems: false },
] as const) {
  test(`wallet ${config.wallet ? "on" : "off"}, problems ${config.problems ? "on" : "off"}: everything can be had by play alone`, async () => {
    const { seam } = await ready({ ...config, balance: 0 })
    for (let i = 0; i < LEVELS.length; i++) recordFinish(seam.save, i, 0b111, 0, 600, 0)
    seam.save.nights = 100
    seam.save.berries = 10_000
    seam.save.best = 10_000
    for (const shelf of ["fur", "hat", "glow", "trail", "friend"] as const) {
      for (const s of seam.shop(shelf)) {
        assert.ok(s.have, `${itemKey(s.item)} earned`)
        assert.equal(s.action, "wear")
      }
    }
  })
}

test("a price shows only where it can be paid; a buy spends through the host and wears it", async () => {
  const { seam, of, state } = await ready({ balance: 150 })
  const fur = seam.shop("fur")
  const mint = fur.find((s) => s.item.id === "mint")
  assert.equal(mint?.price, 100)
  assert.equal(mint?.action, "buy")
  state.owned = []
  assert.equal(await seam.buy("fur", "mint"), "bought")
  assert.deepEqual(of("wallet.spend").map((c) => c.input), ["fur-mint"])
  assert.equal(seam.wearing("fur"), "mint")
  const gold = seam.shop("fur").find((s) => s.item.id === "gold")
  assert.equal(gold?.action, null, "not enough points: no buy button")
  assert.equal(gold?.price, null, "and no price on what cannot be bought")
})

test("the host's record of what was bought wins over the save", async () => {
  const { seam, state } = await ready()
  seam.save.own = ["hat-crown"]
  state.owned = []
  const crown = ITEMS.find((i) => i.sku === "hat-crown")
  assert.ok(crown)
  assert.equal(seam.has(crown), false)
  state.owned = ["hat-crown"]
  assert.equal(seam.has(crown), true)
})

test("with the wallet off there are no prices and no buying", async () => {
  const { seam } = await ready({ wallet: false })
  for (const s of seam.shop("hat")) {
    assert.equal(s.price, null)
    assert.notEqual(s.action, "buy")
  }
  assert.equal(await seam.buy("hat", "crown"), null)
})

test("a declined spend changes nothing", async () => {
  const { seam, answers } = await ready()
  answers.spend.push({ ok: false, code: "declined" })
  assert.equal(await seam.buy("glow", "rainbow"), "declined")
  assert.equal(seam.wearing("glow"), "honey")
  assert.deepEqual(seam.save.own, [])
})

test("wearing something not had is refused", async () => {
  const { seam } = await ready()
  assert.equal(seam.wear("hat", "crown"), false)
  assert.equal(seam.wear("hat", "none"), true)
  assert.equal(seam.wearing("hat"), "none")
})

test("a drop taken in a level that is never finished is the child's, and so is the place", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  assert.equal(seam.drop(level(4), 2), true)
  assert.equal(seam.drop(level(4), 2), false)
  seam.place({ level: 3, perch: 1, drops: 0b100, berries: 12, ticks: 800, falls: 1 })
  seam.endRound(0)
  await seam.settled()
  const last = of("save.store").at(-1)
  assert.ok(last)
  const stored = (last.input as { data: { lv: Record<string, { d: number }>; at: Record<string, { perch: number }> } }).data
  assert.equal(stored.lv["3"]?.d, 0b100)
  assert.equal(stored.at["3"]?.perch, 1)
  assert.equal(seam.visit.drops, 1)
  seam.finishLevel(level(4), 0b101, 3, 900)
  assert.equal(seam.visit.drops, 2, "the one new at the end is counted, the one kept already is not")
  assert.equal(seam.placeIn(3), null, "the place goes with the finish")
})

test("what play earns is news once, until it is shown", async () => {
  const { seam } = await ready()
  assert.deepEqual(seam.news(), [])
  seam.bank(80)
  assert.deepEqual(seam.news().map(itemKey), ["glow:rose"])
  seam.know(seam.news())
  assert.deepEqual(seam.news(), [])
})

test("a night's garden counts once a night, and keeps its drops", async () => {
  const { seam } = await ready()
  seam.nightDrop("2030-05-01", 1)
  assert.equal(seam.finishNight("2030-05-01", 0b001, 5, 3000), true)
  assert.equal(seam.finishNight("2030-05-01", 0b100, 5, 3000), false)
  assert.equal(seam.save.nights, 1)
  assert.deepEqual(seam.save.night, { day: "2030-05-01", d: 0b111, done: true })
  assert.equal(seam.finishNight("2030-05-02", 0, 5, 3000), true)
  assert.equal(seam.save.nights, 2)
})

test("what is put on before the save has come stays on; the rest is as it was left", async () => {
  const fake = fakeArcade()
  const old = emptySave()
  old.fur = "mint"
  fake.answers.load.push({ ok: true, save: { data: old as unknown as Json, revision: 2 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  seam.wear("hat", "none")
  await seam.load()
  assert.equal(seam.save.hat, "none")
  assert.equal(seam.save.fur, "mint")
})

test("each level keeps its own place: a replay takes none and loses none", async () => {
  const { seam } = await ready()
  seam.finishLevel(level(1), 0, 0, 900)
  seam.place({ level: 1, perch: 2, drops: 0, berries: 0, ticks: 900, falls: 0 })
  seam.place({ level: 0, perch: 1, drops: 0, berries: 0, ticks: 300, falls: 0 })
  assert.equal(seam.placeIn(1)?.perch, 2)
  assert.equal(seam.placeIn(0)?.perch, 1, "a replay's place is kept as well")
  seam.finishLevel(level(1), 0, 0, 800)
  assert.equal(seam.placeIn(0), null)
  assert.equal(seam.placeIn(1)?.perch, 2)
})

test("play asked for before the save has come waits for it: the child's own level, dress and berries", async () => {
  for (const kept of [true, false]) {
    const fake = fakeArcade()
    const old = fullSave()
    if (!kept) old.at = {}
    let answer: (r: LoadResult) => void = () => {}
    fake.arcade.saves.load = () => new Promise((resolve) => (answer = resolve))
    const seam = new Seam(fake.arcade, { wait: () => new Promise(() => {}) })
    const loading = seam.load()
    const played: string[] = []
    seam.whenLoaded(() => played.push("the first tap"))
    seam.whenLoaded(() => played.push(`level ${nextLevelIndex(seam.save) + 1} in ${seam.wearing("fur")}, pad ${seam.placeIn(12)?.perch ?? "none"}`))
    seam.bank(9)
    await Promise.resolve()
    assert.equal(played.length, 0, "nothing yet")
    answer({ ok: true, save: { data: old as unknown as Json, revision: 3 } })
    await loading
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.deepEqual(played, [`level 13 in mint, pad ${kept ? 1 : "none"}`])
    assert.equal(seam.save.berries, old.berries + 9)
    seam.whenLoaded(() => played.push("now"))
    assert.ok(played.includes("now"), "and at once from then on")
  }
})

test("a host that never answers does not keep a child from playing", async () => {
  const fake = fakeArcade()
  fake.arcade.saves.load = () => new Promise(() => {})
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  void seam.load()
  let played = 0
  seam.whenLoaded(() => played++)
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(played, 1)
})

for (const outcome of ["declined", "incorrect", "unavailable"] as const) {
  test(`a seed pod's problem ${outcome}: the pod still waits`, async () => {
    const { seam } = await chestReady({ outcome, secondsAdded: 0 })
    await seam.ask("chest")
    assert.equal(seam.save.pod, CHEST_EVERY)
  })
}

test("the seed pod's count is kept from visit to visit, and the pod waits until it is opened", async () => {
  const { seam } = await ready()
  seam.finishLevel(level(1), 0, 0, 900)
  seam.finishLevel(level(2), 0, 0, 900)
  assert.equal(readSave(JSON.parse(JSON.stringify(seam.save))).pod, 2)
  seam.finishLevel(level(3), 0, 0, 900)
  assert.equal(seam.offerAfterFinish(), "chest")
  seam.dropOffer()
  seam.finishLevel(level(4), 0, 0, 900)
  assert.equal(seam.offerAfterFinish(), "chest", "passed by, it is still there")
  await seam.ask("chest")
  assert.equal(seam.save.pod, 0)
})

test("the full save is away from a new child's in every field, and comes back as it was", () => {
  const full = fullSave()
  const blank = emptySave()
  for (const key of Object.keys(blank) as (keyof typeof blank)[]) if (key !== "v") assert.notDeepEqual(full[key], blank[key], key)
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(full))), full)
  const owned = new Set(full.own)
  for (const shelf of ["fur", "hat", "glow", "trail", "friend"] as const) {
    const item = ITEMS.find((i) => i.shelf === shelf && i.id === full[shelf])
    assert.ok(item && has(full, item, owned), `${shelf} is the child's`)
  }
})

test("tonight's garden keeps its place for the night, and only for the night", async () => {
  const { seam } = await ready()
  seam.nightDrop("2030-05-01", 0)
  seam.keepGarden("2030-05-01", { level: -1, perch: 1, drops: 1, berries: 6, ticks: 800, falls: 1 })
  assert.equal(readSave(JSON.parse(JSON.stringify(seam.save))).night.at?.perch, 1)
  assert.equal(seam.placeInGarden("2030-05-01")?.perch, 1)
  assert.equal(seam.save.night.d, 1)
  assert.equal(seam.placeInGarden("2030-05-02"), null)
  seam.finishNight("2030-05-01", 0b011, 0, 900)
  assert.equal(seam.placeInGarden("2030-05-01"), null, "and goes with the finish")
})

test("a flight in Endless is kept as it goes: closed in the middle, it is there on the next visit with its best to pass, and Play goes on with it", async () => {
  const { arcade } = fakeArcade()
  const seam = new Seam(arcade)
  await seam.load()
  seam.save.best = 100
  for (let i = 0; i < 5; i++) seam.save.lv[String(i)] = { d: 7, b: 9, t: 4000, g: 1 }
  const tour = seam.save.tour
  seam.bank(2)
  seam.keepFlight({ seed: 77, places: ["meadow"], ways: [], m: 125, berries: 2, ticks: 900, revives: 0, best: 100 })
  await seam.settled()
  // The page is closed here: no fall, no end.
  const back = readSave(JSON.parse(JSON.stringify(seam.save)))
  assert.deepEqual([back.best, back.berries, back.flight?.m], [125, 2, 125])
  assert.deepEqual(seam.goOn("2030-01-01"), { play: "endless" })
  assert.equal(seam.save.tour, tour, "going on is no turn of its own")
  assert.equal(seam.finishRun(125, 0, 0, back.flight?.best), true, "further than the best from before it")
  assert.equal(seam.save.flight, null)
})

test("a fall ends the flight, and how far it was is kept", async () => {
  const { arcade } = fakeArcade()
  const seam = new Seam(arcade)
  await seam.load()
  seam.keepFlight({ seed: 77, places: ["meadow"], ways: [], m: 40, berries: 0, ticks: 300, revives: 0, best: 0 })
  seam.endFlight(43)
  await seam.settled()
  const back = readSave(JSON.parse(JSON.stringify(seam.save)))
  assert.deepEqual([back.best, back.flight], [43, null])
})

test("a flight that has ended is not brought back by another device's older save, and one floated back up goes on", async () => {
  const { arcade } = fakeArcade()
  const seam = new Seam(arcade)
  await seam.load()
  const flight = { seed: 77, places: ["meadow"], ways: [], m: 125, berries: 2, ticks: 900, revives: 0, best: 0 }
  seam.keepFlight(flight)
  const older = readSave(JSON.parse(JSON.stringify(seam.save)))
  seam.endFlight(125)
  assert.equal(mergeSaves(older, readSave(JSON.parse(JSON.stringify(seam.save)))).flight, null, "the other device lets go of it")
  assert.equal(mergeSaves(seam.save, older).flight, null)
  seam.keepFlight({ ...flight, m: 130, revives: 1 })
  assert.equal(readSave(JSON.parse(JSON.stringify(seam.save))).flight?.m, 130)
  seam.finishRun(130, 0, 1, 0)
  assert.deepEqual([seam.save.flight, seam.save.ended], [null, [77]])
})
