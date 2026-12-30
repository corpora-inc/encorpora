// The seam with the kit, against a fake Arcade: the save, rounds and their
// reports, offers in each outcome, a second chance once a round, and the
// wardrobe's shop, with points and problems on or off.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Arcade, ArcadeEvents, Json, LoadResult, ProblemResult, SpendResult, StoreResult } from "../../../../kit/src/index.ts"
import type { RoundSummary } from "../career.ts"
import { RoundLog } from "../goals.ts"
import { emptySave } from "../save.ts"
import { createRound, type RoundConfig, step } from "../sim/sim.ts"
import { GIFT_ORDER, ITEMS, itemKey, SHELVES, SKUS } from "../wardrobe.ts"
import { CRATE_EVERY, CRATE_STARS, Seam } from "./seam.ts"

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
    game: "wobblejam",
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

/** A finished scramble on the green: the child ends with `mine`, two rivals with 5 and 6. */
function summary(mine: number, mode: RoundSummary["mode"] = "scramble"): RoundSummary {
  const cfg: RoundConfig = {
    arena: "green",
    mode: mode === "first" ? "first" : "scramble",
    seconds: 60,
    critters: [
      { cast: "you", team: 0, perk: null, start: mine },
      { cast: "gobbo", team: 1, perk: null, start: 5 },
      { cast: "fizz", team: 2, perk: null, start: 6 },
    ],
    modifiers: [],
  }
  const state = createRound(cfg, 1)
  state.ps = []
  state.spawnIn = 1e9
  const log = new RoundLog(state, 0)
  state.phase = "play"
  state.left = 1
  log.add(state, step(state, []))
  return { mode, arena: "green", state, log, goals: [], child: 0 }
}

/** Play `n` rounds through the seam. */
function rounds(seam: Seam, n: number, mine = 9): void {
  for (let i = 0; i < n; i++) {
    seam.beginRound()
    seam.finishRound(summary(mine))
  }
}

// ─── The save ────────────────────────────────────────────────────────────────

test("a save from the host is read and merged in; the next store builds on its revision", async () => {
  const fake = fakeArcade()
  const old = emptySave()
  old.rounds = 7
  old.coat = "mint"
  fake.answers.load.push({ ok: true, save: { data: old as unknown as Json, revision: 4 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  assert.equal(await seam.load(), true)
  assert.equal(seam.save.rounds, 7)
  rounds(seam, 1)
  await seam.settled()
  const stored = fake.of("save.store").at(-1)?.input as { base: number; data: { rounds: number } }
  assert.equal(stored.base, 4)
  assert.equal(stored.data.rounds, 8)
})

/** A save where every field differs from a new child's. */
function lived() {
  const s = emptySave()
  Object.assign(s, {
    rounds: 47, wins: 19, stars: 66, skill: 612, streak: 2, bestStreak: 5,
    rivals: { gobbo: { beats: 9, lost: 4, met: 13 } }, book: { gobbo: 0x101 }, trophies: 0b10110,
    arenas: { pond: { r: 9, w: 4, best: 28 } }, modes: { cup: { r: 6, w: 4 } },
    totals: { bonks: 88, pins: 9, golds: 17, steals: 140, splashed: 3, best: 37 },
    daily: { day: "2027-01-04", best: 21, days: ["2027-01-02", "2027-01-04"] },
    mode: "splash", arena: "pond", perk: "magnet", own: ["coat-gold"], gifts: ["topper:candle"],
    coat: "gold", tray: "leaf", topper: "candle", crates: 3, sinceCrate: 2, nemesis: "bonko", seen: 3,
    friends: 0b101, duels: { fizz: { t: 2, at: 44 } }, cup: 4, cupTry: 1, held: { v: 1, round: "left" },
  })
  const fresh = emptySave() as unknown as Record<string, unknown>
  for (const [k, v] of Object.entries(s)) if (k !== "v") assert.notDeepEqual(v, fresh[k], `${k} is a real value here`)
  return s
}

test("a child comes back to everything it chose and earned: save, load, save again, and nothing is changed", async () => {
  const s = lived()
  const fake = fakeArcade()
  fake.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(s)) as Json, revision: 4 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  assert.deepEqual(seam.save, s)
  await seam.store()
  await seam.settled()
  assert.deepEqual((fake.of("save.store").at(-1) as { input: { data: unknown } }).input.data, s)
  assert.deepEqual([seam.wearing("coat"), seam.wearing("tray"), seam.wearing("topper")], ["gold", "leaf", "candle"])
})

test("a load that failed never costs the child its save: when the host hands it back, it is what counts", async () => {
  const s = lived()
  const fake = fakeArcade()
  fake.answers.load.push({ ok: false, code: "unavailable" } as LoadResult)
  fake.answers.store.push({ ok: false, code: "stale", save: { data: JSON.parse(JSON.stringify(s)) as Json, revision: 9 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  const error = console.error
  console.error = () => {}
  try {
    await seam.load()
  } finally {
    console.error = error
  }
  seam.choose("zoomies")
  await seam.settled()
  const stored = fake.of("save.store").at(-1) as { input: { data: unknown; base: number } }
  assert.equal(stored.input.base, 9)
  assert.deepEqual(stored.input.data, { ...s, perk: "zoomies" })
})

test("a win the host could not keep at once is tried again, without waiting for the next round", async () => {
  const { seam, of, answers } = await ready()
  answers.store.push({ ok: false, code: "unavailable" }, { ok: false, code: "unavailable" })
  const error = console.error
  console.error = () => {}
  try {
    rounds(seam, 1)
    await seam.settled()
  } finally {
    console.error = error
  }
  assert.equal(of("save.store").length, 3)
  assert.equal((of("save.store").at(-1) as { input: { data: { wins: number } } }).input.data.wins, 1)
})

test("a save too large to keep lets the round left part-way go, never the career", async () => {
  const { seam, of, answers } = await ready()
  answers.store.push({ ok: false, code: "too-large" })
  const error = console.error
  console.error = () => {}
  try {
    seam.save.stars = 12
    seam.hold({ v: 1, big: true })
    await seam.settled()
  } finally {
    console.error = error
  }
  const last = (of("save.store").at(-1) as { input: { data: { stars: number; held: unknown } } }).input.data
  assert.deepEqual([last.stars, last.held], [12, null])
})

test("every reward is on its way to the host before the child is shown it: the friend, the rematch, the daily, the crate", async () => {
  const { seam, of, answers } = await ready()
  const last = () => (of("save.store").at(-1) as { input: { data: { friends: number; nemesis: string; daily: { best: number; day: string }; gifts: string[]; stars: number } } }).input.data
  // Each returns what a card is drawn from: by then the store has been asked for, with the reward in it.
  seam.beginRound()
  const duel = summary(9, "duel")
  duel.state.cs.pop()
  const news = seam.finishRound(duel, true)
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(news.friend, "gobbo")
  assert.equal(last().friends, 1)
  seam.endRound(9)
  await seam.settled()
  seam.beginRound()
  seam.finishRound({ ...summary(2, "daily"), day: "2027-01-05" }, true)
  await seam.settled()
  assert.deepEqual([last().nemesis, last().daily.day, last().daily.best], ["fizz", "2027-01-05", 2])
  seam.endRound(2)
  rounds(seam, CRATE_EVERY)
  await seam.settled()
  seam.offerAfterRound()
  answers.ask.push({ outcome: "correct", secondsAdded: 0 })
  const crate = await seam.ask("chest")
  assert.ok(crate?.gift)
  assert.ok(last().gifts.includes(itemKey(crate.gift)), "stored by the time the card is drawn")
})

test("what a child changed before the load came is kept, and only that", async () => {
  const s = lived()
  const fake = fakeArcade()
  fake.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(s)) as Json, revision: 4 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  seam.choose("zoomies")
  await seam.load()
  assert.deepEqual(seam.save, { ...s, perk: "zoomies" })
})

test("nothing is stored before the load resolves", async () => {
  const fake = fakeArcade()
  let release: (r: LoadResult) => void = () => {}
  fake.arcade.saves.load = () =>
    new Promise<LoadResult>((resolve) => {
      release = resolve
    })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  const loading = seam.load()
  assert.equal(seam.ready, false, "the title holds Play until the save is in")
  rounds(seam, 1)
  await Promise.resolve()
  assert.equal(fake.of("save.store").length, 0)
  release({ ok: true, save: null })
  await loading
  assert.equal(seam.ready, true)
  await seam.settled()
  assert.equal(fake.of("save.store").length, 1)
})

test("a stale store merges the other device's save and tries again", async () => {
  const { seam, answers, of } = await ready()
  const theirs = emptySave()
  theirs.stars = 90
  answers.store.push({ ok: false, code: "stale", save: { data: theirs as unknown as Json, revision: 9 } })
  seam.save.stars = 10
  await seam.store()
  await seam.settled()
  assert.equal(seam.save.stars, 90)
  const last = of("save.store").at(-1)?.input as { base: number }
  assert.equal(last.base, 9)
})

test("with saves off nothing is stored and play goes on", async () => {
  const { seam, of } = await ready({ saves: false })
  rounds(seam, 2)
  await seam.settled()
  assert.equal(of("save.store").length, 0)
  assert.equal(seam.save.rounds, 2)
})

// ─── Rounds and reports ──────────────────────────────────────────────────────

test("a round is begun once, ended with the child's tower, and reported", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.beginRound()
  assert.equal(of("round.begin").length, 1)
  const news = seam.finishRound(summary(9))
  assert.equal(news.won, true)
  assert.deepEqual(
    of("round.end").map((c) => c.input),
    [9],
  )
  assert.deepEqual(of("report")[0]?.input, { name: "round-finished", mode: "scramble", arena: "green", place: 1, score: 9, bonks: 0 })
  assert.equal(seam.visit.rounds, 1)
  assert.equal(seam.visit.wins, 1)
  seam.beginRound()
  seam.finishRound(summary(2))
  assert.deepEqual(
    of("round.end").map((c) => c.input),
    [9, 2],
  )
  assert.equal((of("report")[1]?.input as { place: number } | undefined)?.place, 3)
})

test("after time is up no round begins and nothing is reported", async () => {
  const { seam, of, state } = await ready()
  state.over = true
  seam.beginRound()
  seam.finishRound(summary(9))
  assert.equal(of("round.begin").length, 0)
  assert.equal(of("round.end").length, 0)
  assert.equal(of("report").length, 0)
  assert.equal(seam.save.rounds, 1, "the round still counts in the career")
})

test("at the bell the round is kept and stored at once, even while its end is still being shown", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  const news = seam.finishRound(summary(9), true)
  await seam.settled()
  assert.equal((of("save.store").at(-1) as { input: { data: { wins: number } } }).input.data.wins, 1)
  assert.equal(of("round.end").length, 0)
  seam.endRound(news.score)
  assert.deepEqual(of("round.end").map((c) => c.input), [9])
})

test("a round open when time runs out ends once, in grace", async () => {
  const { seam, of, state } = await ready()
  seam.beginRound()
  state.grace = true
  seam.finishRound(summary(9))
  seam.endRound(9)
  assert.equal(of("round.end").length, 1)
})

// ─── Offers ──────────────────────────────────────────────────────────────────

test(`a crate is offered every ${CRATE_EVERY} rounds, and only then`, async () => {
  const { seam } = await ready()
  for (let i = 1; i < CRATE_EVERY; i++) {
    rounds(seam, 1)
    assert.equal(seam.offerAfterRound(), null)
  }
  rounds(seam, 1)
  assert.equal(seam.offerAfterRound(), "chest")
  assert.equal(seam.crateOpen, true)
})

test("no offer with problems off, in grace, or after time is up", async () => {
  for (const setup of [{ problems: false }, { grace: true }, { over: true }]) {
    const { seam, state } = await ready({ problems: setup.problems ?? true })
    rounds(seam, CRATE_EVERY)
    seam.beginRound()
    if (setup.grace) state.grace = true
    if (setup.over) state.over = true
    assert.equal(seam.offerAfterRound(), null)
    assert.equal(seam.canRevive(), false)
  }
})

async function crateReady(answer: ProblemResult) {
  const r = await ready()
  rounds(r.seam, CRATE_EVERY, 2)
  r.seam.offerAfterRound()
  r.answers.ask.push(answer)
  return r
}

test("a crate solved gives the next wardrobe gift and says time was added", async () => {
  const { seam, of } = await crateReady({ outcome: "correct", secondsAdded: 30 })
  const answer = await seam.ask("chest")
  assert.ok(answer)
  assert.equal(answer.outcome, "correct")
  assert.equal(answer.moreTime, true)
  assert.equal(answer.gift && itemKey(answer.gift), GIFT_ORDER[0])
  assert.ok(seam.save.gifts.includes(GIFT_ORDER[0] as string))
  assert.deepEqual(
    of("problem.ask").map((c) => c.input),
    ["chest"],
  )
  assert.deepEqual(of("report").at(-1)?.input, { name: "offer", reason: "chest", outcome: "correct" })
  assert.equal(seam.crateOpen, false)
  assert.equal(await seam.ask("chest"), null, "a crate opens once")
  assert.equal(seam.save.sinceCrate, 0)
})

test("a crate with every gift given gives stars", async () => {
  const { seam } = await crateReady({ outcome: "correct", secondsAdded: 0 })
  for (const key of GIFT_ORDER) seam.save.gifts.push(key)
  const before = seam.save.stars
  const answer = await seam.ask("chest")
  assert.equal(answer?.gift, null)
  assert.equal(answer?.stars, CRATE_STARS)
  assert.equal(answer?.moreTime, false)
  assert.equal(seam.save.stars, before + CRATE_STARS)
})

test("the game is told before a problem is asked, while it can still quieten: the host stops it once the problem is up", async () => {
  const { seam, calls } = await crateReady({ outcome: "correct", secondsAdded: 0 })
  let askedBefore = -1
  let busy = false
  seam.beforeAsk = () => {
    askedBefore = calls.filter((c) => c.method === "problem.ask").length
    busy = seam.busy
  }
  await seam.ask("chest")
  assert.equal(askedBefore, 0)
  assert.equal(busy, true)
  assert.equal(seam.busy, false)
})

test("a crate missed: no gift, no scolding, the crate is gone until the next one", async () => {
  const { seam, of } = await crateReady({ outcome: "incorrect", secondsAdded: 10 })
  const answer = await seam.ask("chest")
  assert.equal(answer?.outcome, "incorrect")
  assert.equal(answer?.gift, null)
  assert.equal(answer?.moreTime, true)
  assert.equal(seam.save.gifts.length, 0)
  assert.equal(seam.crateOpen, false)
  assert.equal(of("report").filter((c) => (c.input as { name: string }).name === "offer").length, 1)
})

for (const outcome of ["declined", "unavailable"] as const) {
  test(`a crate ${outcome}: nothing changes, and the crate stays on offer`, async () => {
    const { seam, of, answers } = await crateReady({ outcome, secondsAdded: 0 })
    const answer = await seam.ask("chest")
    assert.equal(answer?.outcome, outcome)
    assert.equal(answer?.gift, null)
    assert.equal(seam.save.gifts.length, 0)
    assert.equal(seam.crateOpen, true)
    assert.equal(of("report").filter((c) => (c.input as { name: string }).name === "offer").length, outcome === "unavailable" ? 0 : 1)
    answers.ask.push({ outcome: "correct", secondsAdded: 0 })
    assert.equal((await seam.ask("chest"))?.outcome, "correct", "and can still be opened")
  })
}

test("a second chance: once a round, only in a round, back again next round", async () => {
  const { seam, answers } = await ready()
  assert.equal(seam.canRevive(), false, "not between rounds")
  seam.beginRound()
  assert.equal(seam.canRevive(), true)
  answers.ask.push({ outcome: "declined", secondsAdded: 0 })
  assert.equal((await seam.ask("revive"))?.outcome, "declined")
  assert.equal(seam.canRevive(), true, "a declined offer stays on offer")
  answers.ask.push({ outcome: "incorrect", secondsAdded: 0 })
  assert.equal((await seam.ask("revive"))?.outcome, "incorrect")
  assert.equal(seam.canRevive(), false)
  assert.equal(await seam.ask("revive"), null)
  seam.finishRound(summary(4))
  seam.beginRound()
  assert.equal(seam.canRevive(), true)
})

test("a problem that throws is logged and read as unavailable", async () => {
  const { seam, arcade } = await ready()
  seam.beginRound()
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
  assert.equal(seam.canRevive(), true)
})

// ─── The wardrobe's shop ─────────────────────────────────────────────────────

for (const config of [
  { wallet: true, problems: true },
  { wallet: true, problems: false },
  { wallet: false, problems: true },
  { wallet: false, problems: false },
] as const) {
  test(`wallet ${config.wallet ? "on" : "off"}, problems ${config.problems ? "on" : "off"}: the game plays, and everything can be had by play alone`, async () => {
    const { seam, of } = await ready({ ...config, balance: 0 })
    rounds(seam, CRATE_EVERY)
    assert.equal(seam.offerAfterRound(), config.problems ? "chest" : null)
    seam.save.stars = 10_000
    seam.save.wins = 100
    seam.save.trophies = 0xffff
    seam.save.friends = 0xff
    seam.save.cup = 30
    for (const shelf of SHELVES) {
      for (const s of seam.shop(shelf)) {
        assert.ok(s.have, `${itemKey(s.item)} earned`)
        assert.equal(s.action, "wear")
        assert.equal(s.price, null)
      }
    }
    assert.equal(of("wallet.spend").length, 0)
  })
}

test("a price shows only where it can be paid; a buy spends through the host and wears it", async () => {
  const { seam, of, state } = await ready({ balance: 150 })
  const mint = seam.shop("coat").find((s) => s.item.id === "mint")
  assert.equal(mint?.price, 100)
  assert.equal(mint?.action, "buy")
  state.owned = []
  assert.equal(await seam.buy("coat", "mint"), "bought")
  assert.deepEqual(
    of("wallet.spend").map((c) => c.input),
    ["coat-mint"],
  )
  assert.equal(seam.wearing("coat"), "mint")
  const gold = seam.shop("coat").find((s) => s.item.id === "gold")
  assert.equal(gold?.action, null, "not enough points: no buy button")
  assert.equal(gold?.price, 100)
})

test("the host's record of what was bought wins over the save", async () => {
  const { seam, state } = await ready()
  seam.save.own = ["top-crown"]
  state.owned = []
  const crown = ITEMS.find((i) => i.sku === "top-crown")
  assert.ok(crown)
  assert.equal(seam.has(crown), false)
  state.owned = ["top-crown"]
  assert.equal(seam.has(crown), true)
})

test("without the host's record, a purchase is stored until kept and no spend is offered meanwhile", async () => {
  const { seam, answers, of } = await ready()
  answers.store.push({ ok: false, code: "unavailable" }, { ok: false, code: "unavailable" })
  assert.equal(await seam.buy("coat", "mint"), "bought")
  assert.ok(seam.save.own.includes("coat-mint"))
  assert.ok(seam.shop("tray").every((s) => s.price === null), "no spend until the purchase is kept")
  await seam.settled()
  assert.ok(of("save.store").length >= 3, "tried until kept")
  assert.ok(seam.shop("tray").some((s) => s.price !== null), "kept: the shop is open again")
})

test("with the wallet off, or saves off, there are no prices and no buying", async () => {
  for (const setup of [{ wallet: false }, { saves: false }]) {
    const { seam } = await ready(setup)
    for (const s of seam.shop("topper")) {
      assert.equal(s.price, null)
      assert.notEqual(s.action, "buy")
    }
    assert.equal(await seam.buy("topper", "crown"), null)
  }
})

test("a declined spend changes nothing", async () => {
  const { seam, answers } = await ready()
  answers.spend.push({ ok: false, code: "declined" })
  assert.equal(await seam.buy("tray", "golden"), "declined")
  assert.equal(seam.wearing("tray"), "plate")
  assert.deepEqual(seam.save.own, [])
})

test("wearing something not had is refused", async () => {
  const { seam } = await ready()
  assert.equal(seam.wear("topper", "crown"), false)
  assert.equal(seam.wear("topper", "none"), true)
  assert.equal(seam.wearing("topper"), "none")
  assert.ok(SKUS.length > 0)
})

test("a round left part-way is kept in the save, stored, and let go when a round finishes", async () => {
  const { seam, of } = await ready()
  const kept = () => (of("save.store").at(-1) as { input: { data: { held: unknown } } }).input.data.held
  seam.hold({ v: 1, any: 1 })
  await seam.settled()
  assert.deepEqual(kept(), { v: 1, any: 1 })
  const n = of("save.store").length
  seam.beginRound()
  seam.finishRound(summary(9))
  await seam.settled()
  assert.equal(of("save.store").length, n + 1)
  assert.equal(kept(), null)
  seam.hold(null)
  await seam.settled()
  assert.equal(of("save.store").length, n + 1, "nothing to let go: nothing stored")
})
