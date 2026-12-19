// The seam with the kit, against a fake Arcade: the save, rounds, offers in
// each outcome, pearls and the cove, and the wardrobe's shop, in each of the
// four ways an adult can set points and problems.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Arcade, ArcadeEvents, Json, LoadResult, ProblemResult, SpendResult, StoreResult } from "../../../../kit/src/index.ts"
import { LEVELS, type LevelRef } from "../core/levels.ts"
import { emptySave, recordWin, type SaveData } from "../save.ts"
import { GIFT_ORDER, SKUS } from "../wardrobe.ts"
import { CHEST_EVERY, CHEST_PEARLS, POINTS_PER_PEARL, Seam } from "./seam.ts"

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
    game: "tidebloom",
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

const level = (n: number) => LEVELS[n - 1] as LevelRef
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

test("a save from the host is read and merged in", async () => {
  const fake = fakeArcade()
  const old = emptySave()
  recordWin(old, 0, 3, 1)
  old.pieces = "candy"
  old.cove[2] = 5
  fake.answers.load.push({ ok: true, save: { data: old as unknown as Json, revision: 4 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  assert.equal(await seam.load(), true)
  assert.deepEqual(seam.save.lv["0"], { s: 3, m: 1 })
  assert.equal(seam.save.cove[2], 5)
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
  recordWin(theirs, 1, 2, 8)
  answers.store.push({ ok: false, code: "stale", save: { data: theirs as unknown as Json, revision: 7 } })
  recordWin(seam.save, 0, 3, 1)
  await seam.store()
  const stored = of("save.store")
  assert.equal(stored.length, 2)
  assert.deepEqual(lastStored(of)?.lv, { 0: { s: 3, m: 1 }, 1: { s: 2, m: 8 } })
  assert.equal((stored[1]?.input as { base: number } | undefined)?.base, 7)
})

test("with saves off nothing is stored and play goes on", async () => {
  const { seam, of } = await ready({ saves: false })
  seam.beginRound()
  seam.winLevel(level(1), 3, 1)
  await seam.settled()
  assert.equal(of("save.store").length, 0)
  assert.equal(of("save.load").length, 0)
  assert.deepEqual(of("round.end").map((c) => c.input), [3])
})

test("a puzzle in progress is kept in the save, and a finished one is cleared", async () => {
  const { seam, of } = await ready()
  seam.keepResume({ mode: "endless", seed: 9, game: { v: 1 } as never })
  await seam.settled()
  assert.equal(lastStored(of)?.resume?.mode, "endless")
  seam.beginRound()
  seam.finishRun(120)
  await seam.settled()
  assert.equal(lastStored(of)?.resume, null)
})

// ─── Rounds ──────────────────────────────────────────────────────────────────

test("a level is one round: begun once, ended with its shells, reported", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.beginRound()
  const r = seam.winLevel(level(5), 2, 9)
  assert.equal(of("round.begin").length, 1)
  assert.deepEqual(of("round.end").map((c) => c.input), [2])
  assert.deepEqual(of("report").map((c) => c.input), [{ name: "level-finished", level: 5, shells: 2, moves: 9 }])
  assert.deepEqual(r, { newShells: 2, pearls: 2 })
  assert.equal(seam.visit.won, 1)
})

test("a level lost ends its round with nothing", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  seam.loseLevel()
  assert.deepEqual(of("round.end").map((c) => c.input), [0])
  assert.equal(of("report").length, 0)
})

test("an endless run is one round, ended with its points; a new best is kept and pearls paid", async () => {
  const { seam, of } = await ready()
  const pearls = seam.save.pearls
  seam.beginRound()
  assert.deepEqual(seam.finishRun(POINTS_PER_PEARL * 2 + 10), { best: true, pearls: 2 })
  seam.beginRound()
  assert.deepEqual(seam.finishRun(50), { best: false, pearls: 0 })
  assert.equal(seam.save.best, POINTS_PER_PEARL * 2 + 10)
  assert.equal(seam.save.pearls, pearls + 2)
  assert.deepEqual(of("round.end").map((c) => c.input), [POINTS_PER_PEARL * 2 + 10, 50])
  assert.deepEqual(
    of("report").map((c) => (c.input as { name: string }).name),
    ["endless-run", "endless-run"],
  )
})

test("today's pool pays pearls the first win of the day only", async () => {
  const { seam, of } = await ready()
  seam.beginRound()
  assert.deepEqual(seam.winDaily("2027-04-01", 3, 12), { first: true, pearls: 3 })
  seam.beginRound()
  assert.deepEqual(seam.winDaily("2027-04-01", 2, 15), { first: false, pearls: 0 })
  assert.equal(seam.save.daily.days, 1)
  assert.deepEqual(of("report").map((c) => c.input), [
    { name: "daily", shells: 3, moves: 12 },
    { name: "daily", shells: 2, moves: 15 },
  ])
})

test("friends freed join the cove and pearls picked up are kept at once", async () => {
  const { seam, of } = await ready()
  seam.bank([0, 0, 13], 2)
  await seam.settled()
  assert.equal(seam.save.cove[0], 2)
  assert.equal(seam.save.cove[13], 1)
  assert.equal(seam.visit.friends, 3)
  assert.equal(lastStored(of)?.cove[13], 1)
  const pearls = seam.save.pearls
  assert.equal(seam.spendPearl(), true)
  assert.equal(seam.save.pearls, pearls - 1)
  seam.save.pearls = 0
  assert.equal(seam.spendPearl(), false)
})

test("after time is up no round begins and nothing is reported", async () => {
  const { seam, of, state } = await ready()
  state.over = true
  seam.beginRound()
  seam.winLevel(level(1), 3, 1)
  assert.equal(of("round.begin").length, 0)
  assert.equal(of("report").length, 0)
  assert.equal(seam.offerAfterWin(), null)
})

// ─── Offers ──────────────────────────────────────────────────────────────────

const win = (seam: Seam, n = 1) => {
  seam.beginRound()
  seam.winLevel(level(n), 3, 1)
  return seam.offerAfterWin()
}

test(`a treasure clam is offered after every ${CHEST_EVERY} wins, and only then`, async () => {
  const { seam } = await ready()
  const offers: (string | null)[] = []
  for (let i = 0; i < CHEST_EVERY * 2; i++) offers.push(win(seam, i + 1))
  assert.deepEqual(offers, [null, null, "chest", null, null, "chest"])
})

test("no offer with problems off, in grace, or after time is up", async () => {
  for (const setup of ["off", "grace", "over"] as const) {
    const { seam, state } = await ready({ problems: setup !== "off" })
    if (setup === "grace") state.grace = true
    for (let i = 0; i < CHEST_EVERY - 1; i++) win(seam, i + 1)
    if (setup === "over") state.over = true
    assert.equal(win(seam, CHEST_EVERY), null, setup)
    assert.equal(seam.canRevive(false), false, setup)
    assert.equal(await seam.ask("revive"), null, setup)
  }
})

test("a clam solved gives the next wardrobe gift and says time was added", async () => {
  const { seam, of } = await ready()
  for (let i = 0; i < CHEST_EVERY; i++) win(seam, i + 1)
  assert.equal(seam.pending, "chest")
  const answer = await seam.ask("chest")
  assert.equal(answer?.outcome, "correct")
  assert.equal(answer?.secondsAdded, 30)
  assert.ok(answer?.gift)
  assert.equal(seam.pending, null)
  assert.ok(seam.save.gifts.includes(`${answer.gift.shelf}:${answer.gift.id}`))
  assert.equal(seam.wearing(answer.gift.shelf), answer.gift.id, "a gift is worn at once")
  assert.deepEqual(of("report").at(-1)?.input, { name: "offer", reason: "chest", outcome: "correct" })
})

test("a clam with every gift given gives pearls", async () => {
  const { seam } = await ready()
  seam.save.gifts.push(...GIFT_ORDER)
  for (let i = 0; i < CHEST_EVERY; i++) win(seam, i + 1)
  const pearls = seam.save.pearls
  const answer = await seam.ask("chest")
  assert.equal(answer?.gift, null)
  assert.equal(answer?.pearls, CHEST_PEARLS)
  assert.equal(seam.save.pearls, pearls + CHEST_PEARLS)
})

test("a clam missed is spent with no gift; declined or unavailable it stays on offer", async () => {
  const { seam, answers, of } = await ready()
  for (let i = 0; i < CHEST_EVERY; i++) win(seam, i + 1)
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
  assert.equal(await seam.ask("chest"), null, "a spent clam is not asked again")
  assert.deepEqual(
    of("report").filter((c) => (c.input as { name: string }).name === "offer").map((c) => (c.input as { outcome: string }).outcome),
    ["declined", "incorrect"],
    "unavailable is not reported",
  )
})

test("a wave is offered once a puzzle, and every outcome comes back", async () => {
  const { seam, answers } = await ready()
  assert.equal(seam.canRevive(false), true)
  assert.equal(seam.canRevive(true), false)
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

test("a price shows only where it can be paid; a buy spends through the host and wears it", async () => {
  const { seam, of, state } = await ready({ balance: 150 })
  state.owned = []
  const shelf = seam.shop("pieces")
  const candy = shelf.find((e) => e.item.id === "candy")
  assert.equal(shelf.find((e) => e.item.id === "seaglass")?.action, "wear")
  assert.equal(candy?.price, 100)
  assert.equal(candy?.action, "buy")
  assert.equal(await seam.buy("pieces", "candy"), "bought")
  assert.deepEqual(of("wallet.spend").map((c) => c.input), ["pieces-candy"])
  assert.equal(seam.wearing("pieces"), "candy")
  assert.equal(seam.shop("pieces").find((e) => e.item.id === "gold")?.action, null, "50 points left: gold shows its price, not a buy")
})

test("the host's record of what was bought wins over the save", async () => {
  const { seam, state } = await ready()
  seam.save.own.push("pieces-gold")
  state.owned = []
  assert.equal(seam.shop("pieces").find((e) => e.item.id === "gold")?.have, false)
  state.owned = ["pieces-gold"]
  assert.equal(seam.shop("pieces").find((e) => e.item.id === "gold")?.have, true)
})

test("where the host keeps no record, a buy is stored until kept, and no spend is offered meanwhile", async () => {
  const { seam, answers, of } = await ready()
  answers.store.push({ ok: false, code: "unavailable" }, { ok: false, code: "unavailable" })
  const { value } = await quietly(async () => {
    const bought = await seam.buy("pool", "frost")
    assert.equal(seam.shop("pool").every((e) => e.action !== "buy"), true, "no spend while a purchase is unkept")
    await seam.settled()
    return bought
  })
  assert.equal(value, "bought")
  assert.ok(of("save.store").length >= 3)
  assert.ok(lastStored(of)?.own.includes("pool-frost"))
  assert.equal(seam.shop("pool").some((e) => e.action === "buy"), true)
})

test("with the wallet off there are no prices and no buying; play still earns everything", async () => {
  const { seam, of } = await ready({ wallet: false })
  for (const shelf of ["pieces", "pool", "splash"] as const) assert.ok(seam.shop(shelf).every((e) => e.price === null && e.action !== "buy"))
  assert.equal(await seam.buy("pieces", "candy"), null)
  assert.equal(of("wallet.spend").length, 0)
  for (let i = 0; i < 4; i++) recordWin(seam.save, i, 3, 1)
  assert.equal(seam.wear("pieces", "candy"), true)
})

test("a declined spend changes nothing", async () => {
  const { seam, answers } = await ready()
  answers.spend.push({ ok: false, code: "declined" })
  assert.equal(await seam.buy("splash", "rainbow"), "declined")
  assert.equal(seam.wearing("splash"), "bubbles")
  assert.deepEqual(seam.save.own, [])
})

test("wearing something not had is refused", async () => {
  const { seam } = await ready()
  assert.equal(seam.wear("pieces", "gold"), false)
  assert.equal(seam.wear("pieces", "nothing"), false)
  seam.save.pieces = "gold"
  assert.equal(seam.wearing("pieces"), "seaglass", "a worn item no longer had falls back")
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
      assert.equal(seam.canRevive(false), problems)
      seam.beginRound()
      seam.finishRun(900)
      const prices = seam.shop("splash").filter((e) => e.price !== null)
      assert.equal(prices.length > 0, wallet)
      if (wallet) assert.equal(await seam.buy("splash", "rainbow"), "bought")
      await seam.settled()
      assert.equal(of("round.begin").length, of("round.end").length)
      assert.equal(of("problem.ask").length, problems ? 1 : 0)
      assert.equal(of("wallet.spend").length, wallet ? 1 : 0)
      assert.ok(seam.save.lv["5"]?.s === 3, "play is kept either way")
    })
  }
}
